package desktop

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.Call
import okhttp3.Callback
import okhttp3.Response
import org.json.JSONObject
import org.koitharu.kotatsu.parsers.exception.AuthRequiredException
import org.koitharu.kotatsu.parsers.exception.ContentUnavailableException
import org.koitharu.kotatsu.parsers.exception.NotFoundException
import org.koitharu.kotatsu.parsers.exception.TooManyRequestExceptions
import java.io.File
import java.io.FileOutputStream
import java.io.FileDescriptor
import java.io.IOException
import java.io.PrintStream
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.util.Locale
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.system.exitProcess

suspend fun Call.await(): Response = suspendCancellableCoroutine { continuation ->
    continuation.invokeOnCancellation { cancel() }
    enqueue(
        object : Callback {
            override fun onResponse(call: Call, response: Response) {
                continuation.resume(response) { _, value, _ -> value.close() }
            }

            override fun onFailure(call: Call, e: IOException) {
                if (continuation.isActive) continuation.resumeWithException(e)
            }
        },
    )
}

/** Traduit une exception en un type que l'interface sait présenter. */
fun classify(error: Throwable): JSONObject {
    val chain = generateSequence(error) { it.cause }.take(10).toList()
    val json = JSONObject().put("message", error.message ?: error.javaClass.simpleName)
    for (e in chain) {
        when (e) {
            is CloudFlareException -> return json
                .put("type", if (e.blocked) "blocked" else "cloudflare")
                .put("message", e.message)
                .put("url", e.url)
                .put("source", e.source ?: JSONObject.NULL)
                .put("userAgent", e.userAgent ?: JSONObject.NULL)
            is BrowserActionException -> return json
                .put("type", "browser").put("url", e.url).put("source", e.source).put("message", e.message)
            is AuthRequiredException -> return json
                .put("type", "auth").put("source", e.source.name).put("message", "Connexion requise")
            is TooManyRequestExceptions -> return json
                .put("type", "rate_limit").put("message", "Trop de requêtes, réessayez dans un moment")
            is NotFoundException -> return json.put("type", "not_found").put("message", "Contenu introuvable")
            is ContentUnavailableException -> return json.put("type", "unavailable")
            is UnknownHostException -> return json.put("type", "network").put("message", "Hôte introuvable : ${e.message}")
            is SocketTimeoutException -> return json.put("type", "network").put("message", "Le serveur ne répond pas")
        }
    }
    return json.put("type", "error")
}

fun main() {
    // stdout est réservé au protocole : tout le reste (logs des parsers compris) part sur stderr
    val protocol = PrintStream(FileOutputStream(FileDescriptor.out), false, "UTF-8")
    System.setOut(System.err)

    val rpc = Rpc(protocol)
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    val input = System.`in`.bufferedReader(Charsets.UTF_8)
    var api: Api? = null

    while (true) {
        val line = input.readLine() ?: break
        if (line.isBlank()) continue
        val message = runCatching { JSONObject(line) }.getOrNull() ?: continue
        if (message.has("reply")) {
            rpc.onReply(message)
            continue
        }
        val id = message.getLong("id")
        val method = message.getString("method")
        val params = message.optJSONObject("params") ?: JSONObject()
        if (method == "init") {
            val result = runCatching {
                val context = LoaderContext(
                    dataDir = File(params.getString("dataDir")),
                    rpc = rpc,
                    userAgent = params.getString("userAgent"),
                    locales = params.strings("locales").map(Locale::forLanguageTag).ifEmpty { listOf(Locale.getDefault()) },
                    network = NetworkSettings(),
                )
                api = Api(context, File(params.getString("cacheDir")))
                JSONObject().put("revision", context.parsers.revision).put("version", context.parsers.version)
            }
            rpc.send(reply(id, result))
            continue
        }
        scope.launch {
            val result = try {
                Result.success(checkNotNull(api) { "Moteur non initialisé" }.call(method, params))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                e.printStackTrace()
                Result.failure(e)
            }
            rpc.send(reply(id, result))
        }
    }
    scope.cancel()
    exitProcess(0)
}

private fun reply(id: Long, result: Result<Any>): JSONObject {
    val json = JSONObject().put("id", id)
    result.fold(
        onSuccess = { json.put("result", it) },
        onFailure = { json.put("error", classify(it)) },
    )
    return json
}

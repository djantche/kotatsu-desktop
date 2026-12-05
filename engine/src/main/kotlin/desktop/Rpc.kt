package desktop

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeout
import org.json.JSONObject
import java.io.PrintStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong

/**
 * Protocole avec Electron : une ligne JSON par message sur stdin/stdout.
 *
 * Electron -> moteur : `{id, method, params}`, réponse `{id, result}` ou `{id, error}`.
 * Moteur -> Electron : `{call, method, params}`, réponse `{reply, result}` ou `{reply, error}`.
 */
class Rpc(private val out: PrintStream) {

    private val counter = AtomicLong()
    private val pending = ConcurrentHashMap<String, CompletableDeferred<JSONObject>>()

    fun send(message: JSONObject) {
        val line = message.toString()
        synchronized(out) {
            out.println(line)
            out.flush()
        }
    }

    suspend fun callHost(method: String, params: JSONObject, timeoutMs: Long): JSONObject {
        val callId = "c" + counter.incrementAndGet()
        val deferred = CompletableDeferred<JSONObject>()
        pending[callId] = deferred
        try {
            send(JSONObject().put("call", callId).put("method", method).put("params", params))
            return withTimeout(timeoutMs) { deferred.await() }
        } finally {
            pending.remove(callId)
        }
    }

    fun onReply(message: JSONObject) {
        val deferred = pending[message.getString("reply")] ?: return
        val error = message.optString("error")
        if (error.isNotEmpty()) {
            deferred.completeExceptionally(java.io.IOException(error))
        } else {
            deferred.complete(message.optJSONObject("result") ?: JSONObject())
        }
    }
}

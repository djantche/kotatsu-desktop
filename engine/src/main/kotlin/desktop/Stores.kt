package desktop

import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.json.JSONArray
import org.json.JSONObject
import org.koitharu.kotatsu.parsers.config.ConfigKey
import org.koitharu.kotatsu.parsers.config.MangaSourceConfig
import java.io.File
import java.net.IDN
import java.nio.file.Files
import java.nio.file.StandardCopyOption

fun File.writeAtomic(text: String) {
    parentFile?.mkdirs()
    val tmp = File(parentFile, "$name.tmp")
    tmp.writeText(text)
    Files.move(tmp.toPath(), toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
}

class PersistentCookieJar(private val file: File) : CookieJar {

    private val cookies = LinkedHashMap<String, Cookie>()

    init {
        if (file.exists()) {
            runCatching {
                val array = JSONArray(file.readText())
                for (i in 0 until array.length()) {
                    cookieOf(array.getJSONObject(i))?.let { cookies[keyOf(it)] = it }
                }
            }.onFailure { it.printStackTrace() }
        }
    }

    @Synchronized
    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val now = System.currentTimeMillis()
        return cookies.values.filter { it.expiresAt >= now && it.matches(url) }
    }

    @Synchronized
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        if (cookies.isEmpty()) return
        cookies.forEach { this.cookies[keyOf(it)] = it }
        persist()
    }

    @Synchronized
    fun importAll(array: JSONArray) {
        for (i in 0 until array.length()) {
            cookieOf(array.getJSONObject(i))?.let { cookies[keyOf(it)] = it }
        }
        persist()
    }

    fun exportFor(url: String): JSONArray {
        val httpUrl = runCatching { url.toHttpUrl() }.getOrNull() ?: return JSONArray()
        return JSONArray(loadForRequest(httpUrl).map(::jsonOf))
    }

    /** Supprime tous les cookies, ou seulement ceux qui concernent [host]. */
    @Synchronized
    fun clear(host: String?) {
        if (host == null) {
            cookies.clear()
        } else {
            cookies.values.removeAll { host == it.domain || host.endsWith("." + it.domain) }
        }
        persist()
    }

    private fun persist() {
        runCatching { file.writeAtomic(JSONArray(cookies.values.map(::jsonOf)).toString()) }
            .onFailure { it.printStackTrace() }
    }

    private fun keyOf(c: Cookie) = "${c.domain}|${c.path}|${c.name}"

    private fun jsonOf(c: Cookie): JSONObject = JSONObject()
        .put("name", c.name)
        .put("value", c.value)
        .put("domain", c.domain)
        .put("path", c.path)
        .put("secure", c.secure)
        .put("httpOnly", c.httpOnly)
        .put("hostOnly", c.hostOnly)
        .put("expires", c.expiresAt / 1000)

    private fun cookieOf(json: JSONObject): Cookie? = runCatching {
        val domain = json.getString("domain").trimStart('.')
        val builder = Cookie.Builder()
            .name(json.getString("name"))
            .value(json.getString("value"))
            .path(json.optString("path", "/").ifEmpty { "/" })
        if (json.optBoolean("hostOnly")) builder.hostOnlyDomain(domain) else builder.domain(domain)
        if (json.optBoolean("secure")) builder.secure()
        if (json.optBoolean("httpOnly")) builder.httpOnly()
        val expires = json.optLong("expires")
        // Les cookies de session sont conservés : cf_clearance et les connexions doivent survivre au redémarrage
        builder.expiresAt(if (expires > 0) expires * 1000 else System.currentTimeMillis() + 30L * 86_400_000L)
        builder.build()
    }.getOrNull()
}

/** Réglages par source, dans un seul fichier JSON. */
class SourceConfigStore(private val file: File) {

    private val root: JSONObject = runCatching { JSONObject(file.readText()) }.getOrElse { JSONObject() }

    @Synchronized
    fun get(source: String, key: String): Any? = root.optJSONObject(source)?.opt(key)?.takeIf { it != JSONObject.NULL }

    @Synchronized
    fun set(source: String, key: String, value: Any?) {
        val obj = root.optJSONObject(source) ?: JSONObject().also { root.put(source, it) }
        if (value == null || value == JSONObject.NULL || value == "") obj.remove(key) else obj.put(key, value)
        file.writeAtomic(root.toString())
    }

    fun configFor(source: String): MangaSourceConfig = object : MangaSourceConfig {

        @Suppress("UNCHECKED_CAST")
        override fun <T> get(key: ConfigKey<T>): T {
            val stored = this@SourceConfigStore.get(source, key.key)
            return when (key) {
                is ConfigKey.Domain -> (stored as? String)?.trim()
                    ?.let { runCatching { IDN.toASCII(it) }.getOrNull() }
                    ?.takeIf { it.isNotEmpty() }
                    ?: key.defaultValue
                is ConfigKey.UserAgent -> (stored as? String)?.takeIf { it.isNotBlank() } ?: key.defaultValue
                is ConfigKey.ShowSuspiciousContent -> stored as? Boolean ?: key.defaultValue
                is ConfigKey.SplitByTranslations -> stored as? Boolean ?: key.defaultValue
                is ConfigKey.PreferredImageServer -> (stored as? String)?.takeIf { it.isNotEmpty() } ?: key.defaultValue
                is ConfigKey.DisableUpdateChecking -> key.defaultValue
                is ConfigKey.InterceptCloudflare -> stored as? Boolean ?: key.defaultValue
            } as T
        }
    }
}

@file:OptIn(org.koitharu.kotatsu.parsers.InternalParsersApi::class)

package desktop

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import org.json.JSONArray
import org.json.JSONObject
import org.koitharu.kotatsu.parsers.MangaParser
import org.koitharu.kotatsu.parsers.config.ConfigKey
import org.koitharu.kotatsu.parsers.model.MangaSource
import org.koitharu.kotatsu.parsers.model.SortOrder
import okhttp3.Request
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.Base64
import java.util.concurrent.ConcurrentHashMap

class Api(private val context: LoaderContext, private val cacheDir: File) {

    private val downloads = ConcurrentHashMap<String, CompletableDeferred<JSONObject>>()

    var autoMirror = true

    suspend fun call(method: String, params: JSONObject): Any = when (method) {
        "sources" -> sources()
        "sourceInfo" -> sourceInfo(params.getString("source"))
        "filterOptions" -> filterOptions(params.getString("source"))
        "list" -> list(params)
        "details" -> details(params.getJSONObject("manga"))
        "related" -> related(params.getJSONObject("manga"))
        "pages" -> pages(params)
        "image" -> image(params)
        "favicon" -> favicon(params.getString("source"))
        "resolveLink" -> JSONObject().put("manga", context.resolveLink(params.getString("url"))?.toJson() ?: JSONObject.NULL)
        "auth" -> auth(params.getString("source"))
        "setConfig" -> setConfig(params)
        "setNetwork" -> {
            context.network.apply(params)
            context.httpClient.connectionPool.evictAll()
            autoMirror = params.optBoolean("autoMirror", true)
            JSONObject()
        }
        "cookiesImport" -> {
            context.cookieJar.importAll(params.getJSONArray("cookies"))
            // Le User-Agent utilisé pour résoudre CloudFlare doit être rejoué pour cette source
            val source = params.str("source")
            val userAgent = params.str("userAgent")
            if (source != null && userAgent != null) {
                context.configStore.set(source, CommonHeadersInterceptor.KEY_CF_USER_AGENT, userAgent)
            }
            JSONObject()
        }
        "cookiesClear" -> {
            context.cookieJar.clear(params.str("host"))
            JSONObject()
        }
        else -> error("Méthode inconnue : $method")
    }

    private fun sources(): JSONArray = JSONArray(
        context.parsers.sources.map {
            JSONObject()
                .put("name", it.name)
                .put("title", it.title)
                .put("locale", it.locale)
                .put("contentType", it.contentType.name)
                .put("isBroken", it.isBroken)
        },
    )

    private fun sourceInfo(name: String): JSONObject {
        val parser = context.parserFor(name)
        val capabilities = parser.filterCapabilities
        val keys = ArrayList<ConfigKey<*>>().also(parser::onCreateConfig)
        val config = JSONArray()
        for (key in keys) {
            val item = JSONObject().put("key", key.key)
            when (key) {
                is ConfigKey.Domain -> item.put("type", "domain")
                    .put("options", JSONArray(key.presetValues.toList()))
                    .put("value", parser.config[key])
                is ConfigKey.UserAgent -> item.put("type", "string").put("value", parser.config[key])
                is ConfigKey.ShowSuspiciousContent -> item.put("type", "boolean").put("value", parser.config[key])
                is ConfigKey.SplitByTranslations -> item.put("type", "boolean").put("value", parser.config[key])
                is ConfigKey.PreferredImageServer -> item.put("type", "select")
                    .put(
                        "options",
                        JSONArray(
                            key.presetValues.map { (value, label) ->
                                JSONObject().put("value", value ?: "").put("label", label ?: "Automatique")
                            },
                        ),
                    )
                    .put("value", parser.config[key] ?: "")
                is ConfigKey.DisableUpdateChecking -> continue
                is ConfigKey.InterceptCloudflare -> continue
            }
            config.put(item)
        }
        return JSONObject()
            .put("sortOrders", JSONArray(parser.availableSortOrders.map { it.name }))
            .put(
                "capabilities",
                JSONObject()
                    .put("multipleTags", capabilities.isMultipleTagsSupported)
                    .put("tagsExclusion", capabilities.isTagsExclusionSupported)
                    .put("search", capabilities.isSearchSupported)
                    .put("searchWithFilters", capabilities.isSearchWithFiltersSupported)
                    .put("year", capabilities.isYearSupported)
                    .put("yearRange", capabilities.isYearRangeSupported)
                    .put("originalLocale", capabilities.isOriginalLocaleSupported)
                    .put("author", capabilities.isAuthorSearchSupported),
            )
            .put("domain", parser.domain)
            .put("authUrl", parser.authorizationProvider?.authUrl ?: JSONObject.NULL)
            .put("config", config)
    }

    private suspend fun filterOptions(name: String): JSONObject {
        val options = context.parserFor(name).getFilterOptions()
        return JSONObject()
            .put("tags", JSONArray(options.availableTags.sortedBy { it.title }.map { it.toJson() }))
            .put("states", JSONArray(options.availableStates.map { it.name }))
            .put("contentRating", JSONArray(options.availableContentRating.map { it.name }))
            .put("types", JSONArray(options.availableContentTypes.map { it.name }))
            .put("demographics", JSONArray(options.availableDemographics.map { it.name }))
            .put("locales", JSONArray(options.availableLocales.map { it.toLanguageTag() }.sorted()))
    }

    private suspend fun list(params: JSONObject): JSONArray {
        val name = params.getString("source")
        val source = context.findSource(name)
        val offset = params.optInt("offset")
        val result = withMirrors(name, isValid = { offset > 0 || it.isNotEmpty() }) { parser ->
            val order = params.str("order")?.let { wanted -> SortOrder.entries.firstOrNull { it.name == wanted } }
                ?.takeIf { it in parser.availableSortOrders }
                ?: parser.availableSortOrders.first()
            parser.getList(offset, order, filterOf(params.optJSONObject("filter"), source))
        }
        return JSONArray(result.map { it.toJson() })
    }

    private suspend fun details(manga: JSONObject): JSONObject {
        val name = manga.getString("source")
        val seed = mangaOf(manga, context.findSource(name))
        return withMirrors(name, isValid = { !it.chapters.isNullOrEmpty() }) { it.getDetails(seed) }.toJson()
    }

    private suspend fun related(manga: JSONObject): JSONArray {
        val name = manga.getString("source")
        val seed = mangaOf(manga, context.findSource(name))
        return JSONArray(context.parserFor(name).getRelatedManga(seed).map { it.toJson() })
    }

    private suspend fun pages(params: JSONObject): JSONArray {
        val name = params.getString("source")
        val chapter = chapterOf(params.getJSONObject("chapter"), context.findSource(name))
        val result = withMirrors(name, isValid = { it.isNotEmpty() }) { it.getPages(chapter) }
        return JSONArray(result.map { it.toJson() })
    }

    /** En cas d'échec ou de résultat vide, essaie les autres domaines connus de la source. */
    private suspend fun <T> withMirrors(
        name: String,
        isValid: (T) -> Boolean,
        block: suspend (MangaParser) -> T,
    ): T {
        val first = runCatching { block(context.parserFor(name)) }
        val value = first.getOrNull()
        if (value != null && isValid(value)) return value
        val error = first.exceptionOrNull()
        if (error is CancellationException) throw error
        // Ces erreurs-là demandent une action de l'utilisateur : changer de domaine n'y ferait rien
        if (!autoMirror || error?.let { classify(it).str("type") in NO_MIRROR } == true) {
            return first.getOrThrow()
        }
        val parser = context.parserFor(name)
        val key = parser.configKeyDomain
        val current = parser.domain
        for (domain in key.presetValues.filter { it != current }) {
            context.configStore.set(name, key.key, domain)
            context.resetParser(name)
            val attempt = runCatching { block(context.parserFor(name)) }.getOrNull()
            if (attempt != null && isValid(attempt)) return attempt
        }
        context.configStore.set(name, key.key, current)
        context.resetParser(name)
        return first.getOrThrow()
    }

    private suspend fun image(params: JSONObject): JSONObject {
        val name = params.str("source")
        val url = params.getString("url")
        val pageId = params.str("pageId")
        val key = sha1("$name|$pageId|$url")
        val file = File(File(cacheDir, if (pageId != null) "pages" else "covers"), key)
        if (file.isFile) {
            file.setLastModified(System.currentTimeMillis())
            return imageResult(file)
        }
        // Deux demandes pour la même image ne la téléchargent qu'une fois
        val mine = CompletableDeferred<JSONObject>()
        downloads.putIfAbsent(key, mine)?.let { return it.await() }
        try {
            val source = name?.let { context.findSource(it) }
            val realUrl = if (pageId != null && source != null) {
                val page = pageOf(JSONObject().put("id", pageId).put("url", url), source)
                context.parserFor(source.name).getPageUrl(page)
            } else {
                url
            }
            fetch(realUrl, source, file)
            return imageResult(file).also(mine::complete)
        } catch (e: Throwable) {
            mine.completeExceptionally(e)
            throw e
        } finally {
            downloads.remove(key)
        }
    }

    private suspend fun fetch(url: String, source: MangaSource?, target: File) {
        target.parentFile.mkdirs()
        val tmp = File.createTempFile("img", ".tmp", target.parentFile)
        try {
            if (url.startsWith("data:")) {
                tmp.writeBytes(Base64.getMimeDecoder().decode(url.substringAfter(',')))
            } else {
                val request = Request.Builder().url(url).get()
                if (source != null) request.tag(MangaSource::class.java, source)
                context.httpClient.newCall(request.build()).await().use { response ->
                    check(response.isSuccessful) { "Image : erreur HTTP ${response.code}" }
                    tmp.outputStream().use { out -> response.body.byteStream().copyTo(out) }
                }
            }
            check(tmp.length() > 0) { "Image vide" }
            Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
        } finally {
            tmp.delete()
        }
    }

    private suspend fun favicon(name: String): JSONObject {
        val file = File(File(cacheDir, "favicons"), sha1(name))
        if (file.isFile) return imageResult(file)
        val source = context.findSource(name)
        val favicon = context.parserFor(name).getFavicons().find(64) ?: error("Pas d'icône")
        fetch(favicon.url, source, file)
        return imageResult(file)
    }

    private fun imageResult(file: File): JSONObject {
        val head = ByteArray(16)
        file.inputStream().use { it.read(head) }
        val text = String(head, Charsets.ISO_8859_1)
        val mime = when {
            head[0] == 0xFF.toByte() && head[1] == 0xD8.toByte() -> "image/jpeg"
            text.startsWith("\u0089PNG") -> "image/png"
            text.startsWith("GIF8") -> "image/gif"
            text.startsWith("RIFF") && text.substring(8, 12) == "WEBP" -> "image/webp"
            text.substring(4, 12).startsWith("ftypavi") -> "image/avif"
            text.startsWith("<svg") || text.startsWith("<?xml") -> "image/svg+xml"
            text.startsWith("\u0000\u0000\u0001\u0000") -> "image/x-icon"
            else -> "application/octet-stream"
        }
        return JSONObject().put("file", file.absolutePath).put("mime", mime)
    }

    private suspend fun auth(name: String): JSONObject {
        val provider = context.parserFor(name).authorizationProvider ?: return JSONObject().put("supported", false)
        val authorized = runCatching { provider.isAuthorized() }.getOrDefault(false)
        return JSONObject()
            .put("supported", true)
            .put("authorized", authorized)
            .put("username", if (authorized) runCatching { provider.getUsername() }.getOrNull() else JSONObject.NULL)
            .put("authUrl", provider.authUrl)
    }

    private fun setConfig(params: JSONObject): JSONObject {
        val source = params.getString("source")
        context.configStore.set(source, params.getString("key"), params.opt("value"))
        context.resetParser(source)
        return JSONObject()
    }

    private fun sha1(value: String): String = MessageDigest.getInstance("SHA-1")
        .digest(value.toByteArray())
        .joinToString("") { "%02x".format(it) }

    private companion object {
        val NO_MIRROR = setOf("cloudflare", "browser", "auth", "rate_limit")
    }
}

@file:OptIn(org.koitharu.kotatsu.parsers.DirectParsersAccess::class)

package desktop

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONArray
import org.json.JSONObject
import org.koitharu.kotatsu.parsers.MangaLoaderContext
import org.koitharu.kotatsu.parsers.MangaParser
import org.koitharu.kotatsu.parsers.ParsersBundle
import org.koitharu.kotatsu.parsers.bitmap.Bitmap
import org.koitharu.kotatsu.parsers.bitmap.Rect
import org.koitharu.kotatsu.parsers.config.MangaSourceConfig
import org.koitharu.kotatsu.parsers.core.ParsersBundleImpl
import org.koitharu.kotatsu.parsers.model.MangaSource
import org.koitharu.kotatsu.parsers.model.ParserMangaSource
import org.koitharu.kotatsu.parsers.webview.InterceptedRequest
import org.koitharu.kotatsu.parsers.webview.InterceptionConfig
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import javax.imageio.ImageIO

class BrowserActionException(val url: String, val source: String) :
    IOException("Une action dans le navigateur est requise")

class AwtBitmap(val image: BufferedImage) : Bitmap {

    override val width: Int get() = image.width
    override val height: Int get() = image.height

    override fun drawBitmap(sourceBitmap: Bitmap, src: Rect, dst: Rect) {
        val graphics = image.createGraphics()
        try {
            graphics.drawImage(
                (sourceBitmap as AwtBitmap).image,
                dst.left, dst.top, dst.right, dst.bottom,
                src.left, src.top, src.right, src.bottom,
                null,
            )
        } finally {
            graphics.dispose()
        }
    }
}

class LoaderContext(
    dataDir: File,
    private val rpc: Rpc,
    private val userAgent: String,
    private val locales: List<Locale>,
    val network: NetworkSettings,
) : MangaLoaderContext() {

    override val cookieJar = PersistentCookieJar(File(dataDir, "cookies.json"))

    val configStore = SourceConfigStore(File(dataDir, "source-config.json"))

    private val instances = ConcurrentHashMap<String, MangaParser>()

    override val parsers: ParsersBundle get() = ParsersBundleImpl

    override val httpClient: OkHttpClient = OkHttpClient.Builder()
        .cookieJar(cookieJar)
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .also(network::install)
        .addInterceptor(CloudFlareInterceptor())
        .addInterceptor(RateLimitInterceptor())
        .addInterceptor(CommonHeadersInterceptor { this })
        .build()

    fun findSource(name: String): ParserMangaSource =
        requireNotNull(parsers.findSource(name)) { "Source inconnue : $name" }

    fun parserFor(name: String): MangaParser =
        instances.getOrPut(name) { newParserInstance(findSource(name)) }

    fun resetParser(name: String) {
        instances.remove(name)
    }

    override fun getConfig(source: MangaSource): MangaSourceConfig = configStore.configFor(source.name)

    override fun getDefaultUserAgent(): String = userAgent

    override fun getPreferredLocales(): List<Locale> = locales

    @Deprecated("Provide a base url")
    override suspend fun evaluateJs(script: String): String? = evaluateJs("", script, 10_000L)

    override suspend fun evaluateJs(baseUrl: String, script: String, timeout: Long): String? {
        val params = JSONObject()
            .put("baseUrl", baseUrl)
            .put("script", script)
            .put("timeout", timeout)
            .put("userAgent", userAgent)
            .put("cookies", cookieJar.exportFor(baseUrl))
        val result = rpc.callHost("evaluateJs", params, timeout + 15_000L)
        result.optJSONArray("cookies")?.let(cookieJar::importAll)
        return if (result.isNull("value")) null else result.getString("value")
    }

    override fun requestBrowserAction(parser: MangaParser, url: String): Nothing {
        throw BrowserActionException(url, parser.source.name)
    }

    override fun requestCloudflareVerification(parser: MangaParser, url: String): Nothing {
        throw CloudFlareException(url, parser.source.name, userAgent, blocked = false)
    }

    override fun redrawImageResponse(response: Response, redraw: (image: Bitmap) -> Bitmap): Response {
        val source = response.body.byteStream().use(ImageIO::read)
            ?: throw IOException("Format d'image non pris en charge")
        val argb = BufferedImage(source.width, source.height, BufferedImage.TYPE_INT_ARGB)
        argb.createGraphics().apply {
            drawImage(source, 0, 0, null)
            dispose()
        }
        val result = redraw(AwtBitmap(argb)) as AwtBitmap
        val bytes = ByteArrayOutputStream().also { ImageIO.write(result.image, "png", it) }.toByteArray()
        return response.newBuilder().body(bytes.toResponseBody("image/png".toMediaType())).build()
    }

    override fun createBitmap(width: Int, height: Int): Bitmap =
        AwtBitmap(BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB))

    private suspend fun intercept(
        url: String,
        filterScript: String?,
        pageScript: String?,
        urlPattern: Regex?,
        maxRequests: Int,
        timeout: Long,
    ): List<InterceptedRequest> {
        val params = JSONObject()
            .put("url", url)
            .put("filterScript", filterScript ?: JSONObject.NULL)
            .put("pageScript", pageScript ?: JSONObject.NULL)
            .put("urlPattern", urlPattern?.pattern ?: JSONObject.NULL)
            .put("ignoreCase", urlPattern?.options?.contains(RegexOption.IGNORE_CASE) == true)
            .put("maxRequests", maxRequests)
            .put("timeout", timeout)
            .put("userAgent", userAgent)
            .put("cookies", cookieJar.exportFor(url))
        val result = rpc.callHost("intercept", params, timeout + 15_000L)
        result.optJSONArray("cookies")?.let(cookieJar::importAll)
        val requests = result.optJSONArray("requests") ?: JSONArray()
        return List(requests.length()) { i ->
            val item = requests.getJSONObject(i)
            val headers = item.optJSONObject("headers") ?: JSONObject()
            InterceptedRequest(
                url = item.getString("url"),
                method = item.optString("method", "GET"),
                headers = headers.keySet().associateWith { headers.getString(it) },
                timestamp = System.currentTimeMillis(),
            )
        }
    }

    override suspend fun interceptWebViewRequests(
        url: String,
        interceptorScript: String,
        timeout: Long,
    ): List<InterceptedRequest> = intercept(url, interceptorScript, null, null, 100, timeout)

    override suspend fun interceptWebViewRequests(
        url: String,
        config: InterceptionConfig,
    ): List<InterceptedRequest> = intercept(
        url, config.filterScript, config.pageScript, config.urlPattern, config.maxRequests, config.timeoutMs,
    )

    override suspend fun captureWebViewUrls(pageUrl: String, urlPattern: Regex, timeout: Long): List<String> =
        intercept(pageUrl, null, null, urlPattern, 1, timeout).map { it.url }
}

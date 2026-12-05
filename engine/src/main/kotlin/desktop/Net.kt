package desktop

import okhttp3.Dns
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.dnsoverhttps.DnsOverHttps
import org.json.JSONObject
import org.koitharu.kotatsu.parsers.exception.TooManyRequestExceptions
import org.koitharu.kotatsu.parsers.model.MangaSource
import org.koitharu.kotatsu.parsers.model.ParserMangaSource
import org.koitharu.kotatsu.parsers.network.CloudFlareHelper
import java.io.IOException
import java.net.Authenticator
import java.net.IDN
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.PasswordAuthentication
import java.net.Proxy
import java.net.ProxySelector
import java.net.SocketAddress
import java.net.URI
import java.security.KeyStore
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.concurrent.TimeUnit
import javax.net.ssl.HostnameVerifier
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManagerFactory
import javax.net.ssl.X509TrustManager

class CloudFlareException(
    val url: String,
    val source: String?,
    val userAgent: String?,
    val blocked: Boolean,
) : IOException(if (blocked) "Bloqué par CloudFlare" else "Vérification CloudFlare requise")

/**
 * Réglages réseau (proxy, DNS over HTTPS, SSL), lus à chaque connexion : le client OkHttp peut ainsi
 * rester le même, alors que les parsers en gardent une référence.
 */
class NetworkSettings {

    @Volatile private var proxy: Proxy = Proxy.NO_PROXY
    @Volatile private var doh: Dns? = null
    @Volatile var ignoreSslErrors = false
        private set

    val proxySelector = object : ProxySelector() {
        override fun select(uri: URI?): List<Proxy> = listOf(proxy)
        override fun connectFailed(uri: URI?, sa: SocketAddress?, ioe: IOException?) = Unit
    }

    val dns = Dns { hostname -> (doh ?: Dns.SYSTEM).lookup(hostname) }

    fun apply(json: JSONObject) {
        val p = json.optJSONObject("proxy")
        val type = p?.optString("type")
        proxy = if (p != null && (type == "http" || type == "socks") && p.optString("address").isNotBlank()) {
            Proxy(
                if (type == "http") Proxy.Type.HTTP else Proxy.Type.SOCKS,
                InetSocketAddress.createUnresolved(p.getString("address"), p.optInt("port", 8080)),
            )
        } else {
            Proxy.NO_PROXY
        }
        val user = p?.optString("username").orEmpty()
        Authenticator.setDefault(
            if (user.isEmpty()) {
                null
            } else {
                object : Authenticator() {
                    override fun getPasswordAuthentication() =
                        PasswordAuthentication(user, p!!.optString("password").toCharArray())
                }
            },
        )
        ignoreSslErrors = json.optBoolean("ignoreSslErrors")
        val provider = DOH_PROVIDERS[json.optString("doh")]
        doh = provider?.let { (url, bootstrap) ->
            DnsOverHttps.Builder()
                .client(OkHttpClient())
                .url(url.toHttpUrl())
                .bootstrapDnsHosts(bootstrap.map { InetAddress.getByName(it) })
                .build()
        }
    }

    fun install(builder: OkHttpClient.Builder) {
        val factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
        factory.init(null as KeyStore?)
        val system = factory.trustManagers.filterIsInstance<X509TrustManager>().first()
        val trust = object : X509TrustManager {
            override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) =
                system.checkClientTrusted(chain, authType)

            override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
                if (!ignoreSslErrors) system.checkServerTrusted(chain, authType)
            }

            override fun getAcceptedIssuers(): Array<X509Certificate> = system.acceptedIssuers
        }
        val ssl = SSLContext.getInstance("TLS")
        ssl.init(null, arrayOf(trust), SecureRandom())
        val defaultVerifier = HttpsURLConnection.getDefaultHostnameVerifier()
        val okVerifier = OkHttpClient().hostnameVerifier
        builder.sslSocketFactory(ssl.socketFactory, trust)
        builder.hostnameVerifier(
            HostnameVerifier { host, session ->
                ignoreSslErrors || okVerifier.verify(host, session) || defaultVerifier.verify(host, session)
            },
        )
        builder.proxySelector(proxySelector)
        builder.dns(dns)
    }

    private companion object {
        val DOH_PROVIDERS = mapOf(
            "google" to ("https://dns.google/dns-query" to listOf("8.8.4.4", "8.8.8.8")),
            "cloudflare" to ("https://cloudflare-dns.com/dns-query" to listOf("1.1.1.1", "1.0.0.1")),
            "adguard" to ("https://dns-unfiltered.adguard.com/dns-query" to listOf("94.140.14.140", "94.140.14.141")),
        )
    }
}

class CloudFlareInterceptor : Interceptor {

    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val response = chain.proceed(request)
        val protection = CloudFlareHelper.checkResponseForProtection(response)
        if (protection == CloudFlareHelper.PROTECTION_NOT_DETECTED) {
            return response
        }
        response.close()
        throw CloudFlareException(
            url = request.url.toString(),
            source = request.tag(MangaSource::class.java)?.name,
            userAgent = response.request.header("User-Agent"),
            blocked = protection == CloudFlareHelper.PROTECTION_BLOCKED,
        )
    }
}

class RateLimitInterceptor : Interceptor {

    override fun intercept(chain: Interceptor.Chain): Response {
        val response = chain.proceed(chain.request())
        if (response.code != 429) {
            return response
        }
        val header = response.header("Retry-After")
        response.close()
        val retryAfter = header?.let {
            it.toLongOrNull()?.let(TimeUnit.SECONDS::toMillis)
                ?: runCatching {
                    ZonedDateTime.parse(it, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant().toEpochMilli() -
                        System.currentTimeMillis()
                }.getOrNull()
        } ?: 0L
        throw TooManyRequestExceptions(url = response.request.url.toString(), retryAfter = retryAfter)
    }
}

/** Équivalent du CommonHeadersInterceptor de l'application Android. */
class CommonHeadersInterceptor(private val context: () -> LoaderContext) : Interceptor {

    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val source = request.tag(MangaSource::class.java) as? ParserMangaSource
        val parser = source?.let { context().parserFor(it.name) }
        val headers = request.headers.newBuilder()
        parser?.getRequestHeaders()?.let { extra ->
            for ((name, value) in extra) {
                if (headers[name] == null) headers.add(name, value)
            }
        }
        // Un cookie cf_clearance n'est valable que pour le User-Agent qui l'a obtenu
        source?.let { context().configStore.get(it.name, KEY_CF_USER_AGENT) as? String }?.let {
            headers["User-Agent"] = it
        }
        if (headers["User-Agent"] == null) {
            headers["User-Agent"] = context().getDefaultUserAgent()
        }
        if (headers["Referer"] == null && parser != null) {
            runCatching { headers["Referer"] = "https://${IDN.toASCII(parser.domain)}/" }
        }
        val newRequest = request.newBuilder().headers(headers.build()).build()
        if (parser == null) {
            return chain.proceed(newRequest)
        }
        return try {
            parser.intercept(ProxyChain(chain, newRequest))
        } catch (e: IOException) {
            throw e
        } catch (e: Exception) {
            // Un intercepteur ne peut lever proprement qu'une IOException
            throw IOException("Erreur dans l'intercepteur : ${e.message}", e)
        }
    }

    private class ProxyChain(
        private val delegate: Interceptor.Chain,
        private val request: Request,
    ) : Interceptor.Chain by delegate {
        override fun request(): Request = request
    }

    companion object {
        const val KEY_CF_USER_AGENT = "cf_user_agent"
    }
}

package desktop

import org.json.JSONArray
import org.json.JSONObject
import org.koitharu.kotatsu.parsers.model.ContentRating
import org.koitharu.kotatsu.parsers.model.ContentType
import org.koitharu.kotatsu.parsers.model.Demographic
import org.koitharu.kotatsu.parsers.model.Manga
import org.koitharu.kotatsu.parsers.model.MangaChapter
import org.koitharu.kotatsu.parsers.model.MangaListFilter
import org.koitharu.kotatsu.parsers.model.MangaPage
import org.koitharu.kotatsu.parsers.model.MangaSource
import org.koitharu.kotatsu.parsers.model.MangaState
import org.koitharu.kotatsu.parsers.model.MangaTag
import org.koitharu.kotatsu.parsers.model.YEAR_UNKNOWN
import java.util.Locale

// Les identifiants sont des Long 64 bits : ils voyagent en chaînes, JavaScript les arrondirait.
// Les valeurs absentes partent en null explicite : JSONObject.putOpt les omettrait.

fun JSONObject.str(key: String): String? = if (isNull(key)) null else optString(key).takeIf { it.isNotEmpty() }

fun JSONObject.objects(key: String): List<JSONObject> {
    val array = optJSONArray(key) ?: return emptyList()
    return List(array.length()) { array.getJSONObject(it) }
}

fun JSONObject.strings(key: String): List<String> {
    val array = optJSONArray(key) ?: return emptyList()
    return List(array.length()) { array.getString(it) }
}

private fun JSONObject.putNullable(key: String, value: String?): JSONObject = put(key, value ?: JSONObject.NULL)

fun MangaTag.toJson(): JSONObject = JSONObject().put("title", title).put("key", key)

fun tagOf(json: JSONObject, source: MangaSource) =
    MangaTag(title = json.optString("title"), key = json.getString("key"), source = source)

fun MangaChapter.toJson(): JSONObject = JSONObject()
    .put("id", id.toString())
    .putNullable("title", title)
    .put("number", number.toDouble())
    .put("volume", volume)
    .put("url", url)
    .putNullable("scanlator", scanlator)
    .put("uploadDate", uploadDate)
    .putNullable("branch", branch)

fun chapterOf(json: JSONObject, source: MangaSource) = MangaChapter(
    id = json.getString("id").toLong(),
    title = json.str("title"),
    number = json.optDouble("number", 0.0).toFloat(),
    volume = json.optInt("volume"),
    url = json.getString("url"),
    scanlator = json.str("scanlator"),
    uploadDate = json.optLong("uploadDate"),
    branch = json.str("branch"),
    source = source,
)

fun Manga.toJson(): JSONObject {
    val json = JSONObject()
        .put("id", id.toString())
        .put("title", title)
        .put("altTitles", JSONArray(altTitles))
        .put("url", url)
        .put("publicUrl", publicUrl)
        .put("rating", if (rating.isFinite()) rating.toDouble() else -1.0)
        .putNullable("contentRating", contentRating?.name)
        .putNullable("coverUrl", coverUrl)
        .putNullable("largeCoverUrl", largeCoverUrl)
        .put("tags", JSONArray(tags.map { it.toJson() }))
        .putNullable("state", state?.name)
        .put("authors", JSONArray(authors))
        .putNullable("description", description)
        .put("source", source.name)
    chapters?.let { list -> json.put("chapters", JSONArray(list.map { it.toJson() })) }
    return json
}

private inline fun <reified E : Enum<E>> enumOf(name: String?): E? =
    name?.let { value -> enumValues<E>().firstOrNull { it.name == value } }

fun mangaOf(json: JSONObject, source: MangaSource) = Manga(
    id = json.getString("id").toLong(),
    title = json.getString("title"),
    altTitles = json.strings("altTitles").toSet(),
    url = json.getString("url"),
    publicUrl = json.optString("publicUrl"),
    rating = json.optDouble("rating", -1.0).toFloat(),
    contentRating = enumOf<ContentRating>(json.str("contentRating")),
    coverUrl = json.str("coverUrl"),
    tags = json.objects("tags").mapTo(LinkedHashSet()) { tagOf(it, source) },
    state = enumOf<MangaState>(json.str("state")),
    authors = json.strings("authors").toSet(),
    largeCoverUrl = json.str("largeCoverUrl"),
    description = json.str("description"),
    chapters = if (json.has("chapters")) json.objects("chapters").map { chapterOf(it, source) } else null,
    source = source,
)

fun MangaPage.toJson(): JSONObject = JSONObject()
    .put("id", id.toString())
    .put("url", url)
    .putNullable("preview", preview)

fun pageOf(json: JSONObject, source: MangaSource) = MangaPage(
    id = json.getString("id").toLong(),
    url = json.getString("url"),
    preview = json.str("preview"),
    source = source,
)

fun filterOf(json: JSONObject?, source: MangaSource): MangaListFilter {
    if (json == null) return MangaListFilter.EMPTY
    return MangaListFilter(
        query = json.str("query"),
        tags = json.objects("tags").mapTo(LinkedHashSet()) { tagOf(it, source) },
        tagsExclude = json.objects("tagsExclude").mapTo(LinkedHashSet()) { tagOf(it, source) },
        locale = json.str("locale")?.let(Locale::forLanguageTag),
        originalLocale = json.str("originalLocale")?.let(Locale::forLanguageTag),
        states = json.strings("states").mapNotNullTo(LinkedHashSet()) { enumOf<MangaState>(it) },
        contentRating = json.strings("contentRating").mapNotNullTo(LinkedHashSet()) { enumOf<ContentRating>(it) },
        types = json.strings("types").mapNotNullTo(LinkedHashSet()) { enumOf<ContentType>(it) },
        demographics = json.strings("demographics").mapNotNullTo(LinkedHashSet()) { enumOf<Demographic>(it) },
        year = json.optInt("year", YEAR_UNKNOWN),
        yearFrom = json.optInt("yearFrom", YEAR_UNKNOWN),
        yearTo = json.optInt("yearTo", YEAR_UNKNOWN),
        author = json.str("author"),
    )
}

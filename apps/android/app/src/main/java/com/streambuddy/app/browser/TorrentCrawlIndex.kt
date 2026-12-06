package com.streambuddy.app.browser

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

/**
 * Lightweight crawler + in-memory index for torrent sites.
 *
 * Crawls a page (and, recursively, linked pages up to [maxDepth]) collecting
 * magnet/torrent links, and keeps them in an in-memory index. Search is a
 * simple case-insensitive substring match over titles/urls.
 */
object TorrentCrawlIndex {
    data class Entry(val sourceUrl: String, val link: ScrapedLink)

    private val index = ConcurrentHashMap<String, MutableList<Entry>>()

    suspend fun crawl(startUrl: String, maxDepth: Int = 1): List<ScrapedLink> = withContext(Dispatchers.IO) {
        val client = OkHttpClient()
        val visited = mutableSetOf<String>()
        val collected = mutableListOf<ScrapedLink>()
        val queue = ArrayDeque<Pair<String, Int>>()
        queue.add(startUrl to 0)
        while (queue.isNotEmpty()) {
            val (url, depth) = queue.removeFirst()
            if (!visited.add(url)) continue
            val links = fetchLinks(client, url)
            val magnets = links.filter { it.kind == ScrapedKind.MAGNET || it.kind == ScrapedKind.TORRENT }
            collected.addAll(magnets)
            val bucket = index.getOrPut(url) { mutableListOf() }
            bucket.clear()
            magnets.forEach { bucket.add(Entry(url, it)) }
            if (depth < maxDepth) {
                links.filter { it.kind != ScrapedKind.MAGNET && it.kind != ScrapedKind.TORRENT }
                // follow same-origin navigation links
                extractNavLinks(client, url).forEach { next ->
                    if (next !in visited) queue.add(next to depth + 1)
                }
            }
        }
        collected
    }

    private suspend fun fetchLinks(client: OkHttpClient, pageUrl: String): List<ScrapedLink> {
        return PageLinkScraper.scrape(pageUrl).getOrElse { emptyList() }
    }

    private fun extractNavLinks(client: OkHttpClient, pageUrl: String): List<String> {
        val req = Request.Builder().url(pageUrl).build()
        val html = client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) "" else resp.body?.string().orEmpty()
        }
        val base = URL(pageUrl)
        val hrefRegex = Regex("""href\s*=\s*["']([^"']+)["']""", RegexOption.IGNORE_CASE)
        return hrefRegex.findAll(html).mapNotNull { m ->
            val raw = m.groupValues[1]
            try {
                val resolved = URL(base, raw).toString()
                if (resolved.startsWith(base.protocol + "://" + base.host)) resolved else null
            } catch (e: Exception) {
                null
            }
        }.distinct().take(20).toList()
    }

    fun search(query: String): List<Entry> {
        val q = query.lowercase()
        return index.values.flatten().filter {
            it.link.label.lowercase().contains(q) || it.link.url.lowercase().contains(q) || it.sourceUrl.lowercase().contains(q)
        }
    }

    fun all(): List<Entry> = index.values.flatten()

    fun clear() = index.clear()
}
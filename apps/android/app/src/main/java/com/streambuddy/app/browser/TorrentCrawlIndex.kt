package com.streambuddy.app.browser

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.ConcurrentHashMap

/**
 * Lightweight crawler + in-memory index for torrent sites.
 *
 * Crawls a single page (no recursive link following) for magnet/torrent links
 * and keeps them in an in-memory index keyed by the source URL. Search is a
 * simple case-insensitive substring match over titles/urls.
 */
object TorrentCrawlIndex {
    data class Entry(val sourceUrl: String, val link: ScrapedLink)

    private val index = ConcurrentHashMap<String, MutableList<Entry>>()

    suspend fun crawl(pageUrl: String): List<ScrapedLink> = withContext(Dispatchers.IO) {
        val req = Request.Builder().url(pageUrl).build()
        val links = PageLinkScraper.scrape(pageUrl).getOrElse { emptyList() }
            .filter { it.kind == ScrapedKind.MAGNET || it.kind == ScrapedKind.TORRENT }
        val bucket = index.getOrPut(pageUrl) { mutableListOf() }
        bucket.clear()
        links.forEach { bucket.add(Entry(pageUrl, it)) }
        links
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
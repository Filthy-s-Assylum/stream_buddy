package com.streambuddy.app.net

import io.ktor.client.*
import io.ktor.client.engine.okhttp.*
import io.ktor.client.plugins.contentnegotiation.*
import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import kotlinx.serialization.json.Json
import okhttp3.Cache
import okhttp3.OkHttpClient
import java.io.File

class StreamBuddyApiClient(baseUrl: String, cacheDir: File) {
    private val json = Json { ignoreUnknownKeys = true }
    private val okHttp = OkHttpClient.Builder()
        .cache(Cache(cacheDir, 10L * 1024 * 1024))
        .build()
    private val client = HttpClient(OkHttp) {
        engine { preconfigured = okHttp }
        install(ContentNegotiation) { json(json) }
    }
    private val base = baseUrl.trimEnd('/')

    suspend fun searchMedia(type: MediaType, query: String): Result<SearchResponse> = runCatching {
        val resp = client.get("$base/v1/search/${type.name.lowercase()}") { parameter("query", query) }
        json.decodeFromString(resp.bodyAsText())
    }

    suspend fun getAvailability(region: String, type: MediaType, mediaId: String): Result<AvailabilityResponse> = runCatching {
        val resp = client.get("$base/v1/availability/$region/${type.name.lowercase()}/$mediaId")
        json.decodeFromString(resp.bodyAsText())
    }
}
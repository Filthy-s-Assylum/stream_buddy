package com.streambuddy.app.net

import kotlinx.serialization.Serializable

@Serializable
enum class MediaType { MOVIE, TV }

@Serializable
data class MediaSearchResult(
    val tmdbId: String,
    val title: String,
    val releaseYear: String? = null,
    val posterUrl: String? = null,
    val overview: String? = null
)

@Serializable
data class SearchResponse(
    val mediaType: MediaType,
    val query: String,
    val results: List<MediaSearchResult>
)

@Serializable
data class StreamingOption(
    val providerName: String,
    val type: String,
    val deepLink: String? = null
)

@Serializable
data class AvailabilityResponse(
    val mediaType: MediaType,
    val mediaId: String,
    val region: String,
    val source: String,
    val fetchedAt: Long,
    val options: List<StreamingOption>
)
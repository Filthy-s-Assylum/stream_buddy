/**
 * FlameTv DubService Tier 3 — Voice cast enrichment & fallback verification.
 * Source: Jikan v4 API.
 * Logic: Filter voice_actors where language === "English".
 * Fallback: if English voice actors returned, upgrade hasEnglishDub to true.
 * Rate limiting: max 3 req/s, 60 req/min, exponential backoff on 429.
 */

import { RateLimiter } from "./rate-limiter";
import { defaultConfig } from "./config";
import type { Tier3VoiceActor, EnglishCastMember } from "./types";

const JIKAN_RATE = new RateLimiter(
  defaultConfig.rateLimitMaxPerSecond,
  defaultConfig.rateLimitMaxPerMinute
);

async function fetchWithRetry(
  url: string,
  attempt = 0,
  maxAttempts = 5
): Promise<Response> {
  await JIKAN_RATE.acquire();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), defaultConfig.requestTimeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (res.status === 429 && attempt < maxAttempts) {
      const delay = RateLimiter.backoffMs(attempt);
      await new Promise((r) => setTimeout(r, delay));
      return fetchWithRetry(url, attempt + 1, maxAttempts);
    }
    return res;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchEnglishVoiceActors(
  malId: number
): Promise<EnglishCastMember[]> {
  try {
    const res = await fetchWithRetry(
      `${defaultConfig.tier3BaseUrl}/anime/${malId}/characters`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: Tier3VoiceActor[] };
    const actors = (data.data ?? [])
      .filter((va) => va.language === "English")
      .map((va): EnglishCastMember => ({
        characterName: va.character?.name ?? "Unknown",
        actorName: va.person?.name ?? "Unknown",
        actorImageUrl: va.person?.images?.jpg?.image_url ?? "",
      }));
    return actors;
  } catch {
    return [];
  }
}

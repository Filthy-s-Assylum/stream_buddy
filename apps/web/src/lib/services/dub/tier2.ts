/**
 * FlameTv DubService Tier 2 — Simuldub & airing schedule integration.
 * Source: AnimeSchedule.net REST API.
 * Auth: Authorization: Bearer <ANIMESCHEDULE_API_KEY>.
 * Endpoints: /timetables?air-types=dub, /anime?mal-ids={mal_id}.
 * Cache: 1-6 hours.
 */

import { TtlCache } from "./cache";
import { defaultConfig } from "./config";
import type { Tier2Anime, NextDubEpisode } from "./types";

export class Tier2Service {
  private cache: TtlCache<NextDubEpisode>;
  private baseUrl: string;
  private apiKey?: string;
  private ttlMs: number;

  constructor(config = defaultConfig) {
    this.baseUrl = config.tier2BaseUrl;
    this.apiKey = config.tier2ApiKey;
    this.ttlMs = config.tier2CacheTtlMs;
    this.cache = new TtlCache<NextDubEpisode>(config.tier2CacheTtlMs);
  }

  private headers(): HeadersInit {
    const h: HeadersInit = { Accept: "application/json" };
    if (this.apiKey) {
      (h as Record<string, string>)["Authorization"] = `Bearer ${this.apiKey}`;
    }
    return h;
  }

  async getTimetableDub(): Promise<{ airTypes: string[]; items: unknown[] } | null> {
    try {
      const res = await fetch(`${this.baseUrl}/timetables?air-types=dub`, {
        headers: this.headers(),
      });
      if (!res.ok) return null;
      return (await res.json()) as { airTypes: string[]; items: unknown[] };
    } catch {
      return null;
    }
  }

  async getAnimeByMalId(malId: number): Promise<Tier2Anime | null> {
    const cacheKey = `tier2:anime:${malId}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return {
        mal_id: malId,
        next_episode: cached,
      } as unknown as Tier2Anime;
    }
    try {
      const res = await fetch(`${this.baseUrl}/anime?mal-ids=${malId}`, {
        headers: this.headers(),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { data?: Tier2Anime[]; results?: Tier2Anime[] };
      const list = data.data ?? data.results ?? [];
      const anime = list.find((a) => a.mal_id === malId);
      if (!anime) return null;
      if (anime.next_episode) {
        this.cache.set(cacheKey, {
          episodeNumber: anime.next_episode.episode ?? 1,
          airDateISO: anime.next_episode.air_date ?? "",
        });
      }
      return anime;
    } catch {
      return null;
    }
  }

  async getNextDubEpisode(malId: number): Promise<NextDubEpisode | null> {
    const anime = await this.getAnimeByMalId(malId);
    if (!anime?.next_episode) return null;
    return {
      episodeNumber: anime.next_episode.episode ?? 1,
      airDateISO: anime.next_episode.air_date ?? "",
    };
  }
}

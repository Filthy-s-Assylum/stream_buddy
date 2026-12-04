/**
 * FlameTv DubService — main orchestrator.
 * Multi-tier resolution:
 *   Tier 1: cached GitHub JSON (primary boolean check)
 *   Tier 2: AnimeSchedule.net schedule (next dub episode)
 *   Tier 3: Jikan v4 voice cast (fallback verification & enrichment)
 * Failures in any tier are isolated; service still returns Tier 1 result.
 */

import { Tier1Service } from "./tier1";
import { Tier2Service } from "./tier2";
import { fetchEnglishVoiceActors } from "./tier3";
import { defaultConfig } from "./config";
import type {
  DubMetadata,
  ConfidenceLevel,
} from "./types";

const TIER2_PROMOTION_CONFIDENCES: ConfidenceLevel[] = ["unconfirmed", "none"];

export class DubService {
  private tier1: Tier1Service;
  private tier2: Tier2Service;

  constructor(tier1?: Tier1Service, tier2?: Tier2Service) {
    this.tier1 = tier1 ?? new Tier1Service(defaultConfig);
    this.tier2 = tier2 ?? new Tier2Service(defaultConfig);
  }

  /**
   * Resolve English dub metadata for an anime.
   * @param malId MyAnimeList ID (primary canonical identifier)
   * @param anilistId optional AniList ID
   */
  async resolve(malId: number, anilistId?: number | null): Promise<DubMetadata> {
    const now = new Date().toISOString();

    // Tier 1: primary boolean check (cached dataset)
    let tier1Result: { hasEnglishDub: boolean; confidence: ConfidenceLevel } | null;
    try {
      tier1Result = await this.tier1.lookup(malId, anilistId ?? undefined);
    } catch {
      tier1Result = null;
    }

    let hasEnglishDub = false;
    let confidence: ConfidenceLevel = "none";

    if (tier1Result) {
      hasEnglishDub = tier1Result.hasEnglishDub;
      confidence = tier1Result.confidence;
    }

    // Tier 2: next dub episode schedule
    let nextDubEpisode: { episodeNumber: number; airDateISO: string } | null = null;
    try {
      nextDubEpisode = await this.tier2.getNextDubEpisode(malId);
      if (nextDubEpisode && !hasEnglishDub) {
        // A scheduled dub implies a dub exists
        hasEnglishDub = true;
        confidence = confidence === "none" ? "high" : confidence;
      }
    } catch {
      // degrade gracefully
    }

    // Tier 3: voice cast fallback verification
    let englishCast: { characterName: string; actorName: string; actorImageUrl: string }[] = [];
    try {
      const needsTier3 =
        !tier1Result ||
        confidence === "unconfirmed" ||
        confidence === "none" ||
        TIER2_PROMOTION_CONFIDENCES.includes(confidence);
      if (needsTier3) {
        const cast = await fetchEnglishVoiceActors(malId);
        if (cast.length > 0) {
          englishCast = cast;
          if (!hasEnglishDub) {
            hasEnglishDub = true;
            confidence = "verified";
          }
        } else if (!hasEnglishDub && confidence === "none") {
          confidence = "unconfirmed";
        }
      }
    } catch {
      // degrade gracefully
    }

    return {
      malId,
      anilistId: anilistId ?? null,
      hasEnglishDub,
      confidence,
      nextDubEpisode,
      englishCast,
      lastUpdatedISO: now,
    };
  }
}

export const dubService = new DubService();

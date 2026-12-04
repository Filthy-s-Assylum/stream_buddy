/**
 * FlameTv DubService — English dub metadata & availability types.
 *
 * Normalized output contract for anime English-dub detection.
 */

export type ConfidenceLevel = "verified" | "high" | "unconfirmed" | "none";

export interface EnglishCastMember {
  characterName: string;
  actorName: string;
  actorImageUrl: string;
}

export interface NextDubEpisode {
  episodeNumber: number;
  airDateISO: string;
}

export interface DubMetadata {
  malId: number;
  anilistId: number | null;
  hasEnglishDub: boolean;
  confidence: ConfidenceLevel;
  nextDubEpisode: NextDubEpisode | null;
  englishCast: EnglishCastMember[];
  lastUpdatedISO: string;
}

export interface Tier1Entry {
  mal_id?: number;
  anilist_id?: number;
  dubs?: {
    en?: {
      available?: boolean;
      confidence?: "high" | "very-high" | "medium" | "low" | "none";
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface Tier2Anime {
  mal_id?: number;
  status?: string;
  next_episode?: {
    episode?: number;
    air_date?: string;
  };
  [key: string]: unknown;
}

export interface Tier3VoiceActor {
  character?: {
    name?: string;
    images?: { jpg?: { image_url?: string } };
  };
  person?: {
    name?: string;
    images?: { jpg?: { image_url?: string } };
  };
  language?: string;
  [key: string]: unknown;
}

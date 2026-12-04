/**
 * FlameTv DubService Tier 1 — Fast local/cached dub lookup.
 * Source: GitHubusercontent JSON dataset.
 * Logic: hasEnglishDub = true only if dubs.en.confidence is "high" or "very-high".
 */

import { TtlCache } from "./cache";
import { defaultConfig } from "./config";
import type {
  DubMetadata,
  Tier1Entry,
  ConfidenceLevel,
} from "./types";

const HIGH_CONFIDENCE = new Set(["high", "very-high"]);

function confidenceFromEntry(entry: Tier1Entry): ConfidenceLevel {
  const conf = entry.dubs?.en?.confidence;
  if (typeof conf === "string" && HIGH_CONFIDENCE.has(conf as any)) {
    return "high";
  }
  if (typeof conf === "string" && conf === "medium") {
    return "unconfirmed";
  }
  if (typeof conf === "string" && (conf === "low" || conf === "none")) {
    return "none";
  }
  return "none";
}

export class Tier1Service {
  private cache: TtlCache<Tier1Entry[]>;
  private baseUrl: string;
  private datasetPath: string;
  private ttlMs: number;
  private fetched: boolean = false;

  constructor(config = defaultConfig) {
    this.baseUrl = config.tier1BaseUrl;
    this.datasetPath = config.tier1DatasetPath;
    this.ttlMs = config.tier1CacheTtlMs;
    this.cache = new TtlCache<Tier1Entry[]>(config.tier1CacheTtlMs, {
      storageKey: "flametv:dub:tier1",
      persist: true,
    });
  }

  private async fetchDataset(): Promise<Tier1Entry[]> {
    if (this.fetched && this.cache.get("dub-dataset")) {
      return this.cache.get("dub-dataset")!;
    }
    const url = `${this.baseUrl}${this.datasetPath}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`Tier 1 dataset fetch failed: ${res.status}`);
    }
    const data = (await res.json()) as Tier1Entry[];
    this.cache.set("dub-dataset", data);
    this.fetched = true;
    return data;
  }

  async lookup(malId: number, anilistId?: number | null): Promise<{
    hasEnglishDub: boolean;
    confidence: ConfidenceLevel;
    source: "tier1";
  } | null> {
    try {
      const dataset = await this.fetchDataset();
      const entry = dataset.find(
        (e) => e.mal_id === malId || (anilistId != null && e.anilist_id === anilistId)
      );
      if (!entry) return null;
      const conf = confidenceFromEntry(entry);
      const hasDub =
        entry.dubs?.en?.available === true && HIGH_CONFIDENCE.has(conf as any);
      return {
        hasEnglishDub: hasDub,
        confidence: conf,
        source: "tier1",
      };
    } catch {
      // Tier 1 unavailable — caller degrades gracefully
      return null;
    }
  }
}

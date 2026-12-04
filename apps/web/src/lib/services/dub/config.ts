/**
 * FlameTv DubService configuration.
 * All base URLs, cache TTLs, and API keys are externalized via environment variables.
 */

export interface DubServiceConfig {
  tier1BaseUrl: string;
  tier1DatasetPath: string;
  tier1CacheTtlMs: number;
  tier2BaseUrl: string;
  tier2ApiKey?: string;
  tier2CacheTtlMs: number;
  tier3BaseUrl: string;
  tier3CacheTtlMs: number;
  rateLimitMaxPerSecond: number;
  rateLimitMaxPerMinute: number;
  requestTimeoutMs: number;
}

function getEnv(key: string, fallback: string): string {
  return typeof process !== "undefined" && process.env && process.env[key]
    ? process.env[key]!
    : fallback;
}

function getEnvNum(key: string, fallback: number): number {
  const v = getEnv(key, String(fallback));
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export const defaultConfig: DubServiceConfig = {
  tier1BaseUrl: getEnv("DUB_TIER1_BASE_URL", "https://raw.githubusercontent.com"),
  tier1DatasetPath: getEnv(
    "DUB_TIER1_DATASET_PATH",
    "/flametv/dub-data/main/dubs.json"
  ),
  tier1CacheTtlMs: getEnvNum("DUB_TIER1_CACHE_TTL_MS", 24 * 60 * 60 * 1000),
  tier2BaseUrl: getEnv("DUB_TIER2_BASE_URL", "https://animeschedule.net/api"),
  tier2ApiKey: getEnv("ANIMESCHEDULE_API_KEY", ""),
  tier2CacheTtlMs: getEnvNum("DUB_TIER2_CACHE_TTL_MS", 6 * 60 * 60 * 1000),
  tier3BaseUrl: getEnv("DUB_TIER3_BASE_URL", "https://api.jikan.moe/v4"),
  tier3CacheTtlMs: getEnvNum("DUB_TIER3_CACHE_TTL_MS", 24 * 60 * 60 * 1000),
  rateLimitMaxPerSecond: getEnvNum("DUB_RATE_LIMIT_MAX_PER_SECOND", 3),
  rateLimitMaxPerMinute: getEnvNum("DUB_RATE_LIMIT_MAX_PER_MINUTE", 60),
  requestTimeoutMs: getEnvNum("DUB_REQUEST_TIMEOUT_MS", 15000),
};

/**
 * DubService end-to-end tests — tier resolution & graceful degradation.
 * Mocks each tier independently.
 */

import { DubService } from "../index";
import { Tier1Service } from "../tier1";
import { Tier2Service } from "../tier2";
import { fetchEnglishVoiceActors } from "../tier3";
import type { DubMetadata } from "../types";

const originalFetch = global.fetch;
beforeEach(() => { global.fetch = originalFetch; jest.clearAllMocks(); });
afterAll(() => { global.fetch = originalFetch; });

function mockFetchOnce(status: number, body: unknown) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(body),
  } as unknown as Response);
}

function makeSvc(
  tier1: { hasEnglishDub: boolean; confidence: "high" | "unconfirmed" | "none" } | null,
  tier2: { episodeNumber: number; airDateISO: string } | null,
  cast: { characterName: string; actorName: string; actorImageUrl: string }[] = []
): DubService {
  const t1 = new Tier1Service();
  const t2 = new Tier2Service();
  jest.spyOn(t1, "lookup").mockResolvedValue(tier1 as any);
  jest.spyOn(t2, "getNextDubEpisode").mockResolvedValue(tier2 as any);
  jest.spyOn(t2, "getAnimeByMalId").mockResolvedValue(tier2
    ? { mal_id: 1, next_episode: tier2 } as any
    : null);
  jest.mocked(fetchEnglishVoiceActors).mockResolvedValue(cast);
  return new DubService(t1, t2);
}

describe("DubService.resolve", () => {
  it("returns verified dub when Tier1 says high confidence", async () => {
    const svc = makeSvc(
      { hasEnglishDub: true, confidence: "high" },
      null
    );
    const result = await svc.resolve(50915);
    expect(result.hasEnglishDub).toBe(true);
    expect(result.confidence).toBe("high");
    expect(result.malId).toBe(50915);
    expect(result.lastUpdatedISO).toBeTruthy();
  });

  it("promotes to true when Tier2 has a scheduled dub episode", async () => {
    const svc = makeSvc(
      { hasEnglishDub: false, confidence: "none" },
      { episodeNumber: 3, airDateISO: "2024-02-01T00:00:00Z" }
    );
    const result = await svc.resolve(1);
    expect(result.hasEnglishDub).toBe(true);
    expect(result.nextDubEpisode).toEqual({
      episodeNumber: 3,
      airDateISO: "2024-02-01T00:00:00Z",
    });
  });

  it("promotes to verified when Tier3 returns English cast", async () => {
    const svc = makeSvc(
      { hasEnglishDub: false, confidence: "none" },
      null,
      [{ characterName: "A", actorName: "B", actorImageUrl: "" }]
    );
    const result = await svc.resolve(1);
    expect(result.hasEnglishDub).toBe(true);
    expect(result.confidence).toBe("verified");
    expect(result.englishCast).toHaveLength(1);
  });

  it("returns Tier1 result when Tier2 and Tier3 fail", async () => {
    // Tier1 says dub available; Tier2 fetch throws; Tier3 fetch throws
    jest.spyOn(Tier1Service.prototype, "lookup").mockResolvedValue({
      hasEnglishDub: true,
      confidence: "very-high",
    } as any);
    jest.spyOn(Tier2Service.prototype, "getNextDubEpisode").mockRejectedValue(new Error("down"));
    jest.spyOn(Tier2Service.prototype, "getAnimeByMalId").mockRejectedValue(new Error("down"));
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("down"));

    const svc = new DubService();
    const result = await svc.resolve(1);
    expect(result.hasEnglishDub).toBe(true);
    expect(result.confidence).toBe("high");
    expect(result.nextDubEpisode).toBeNull();
    expect(result.englishCast).toEqual([]);
  });

  it("returns all-nulls when every tier fails", async () => {
    jest.spyOn(Tier1Service.prototype, "lookup").mockResolvedValue(null);
    jest.spyOn(Tier2Service.prototype, "getNextDubEpisode").mockResolvedValue(null);
    jest.spyOn(Tier2Service.prototype, "getAnimeByMalId").mockResolvedValue(null);
    jest.spyOn(global, "fetch").mockResolvedValue({
      ok: false,
      status: 500,
      json: jest.fn().mockResolvedValue({}),
    } as any);

    const svc = new DubService();
    const result = await svc.resolve(1);
    expect(result.hasEnglishDub).toBe(false);
    expect(result.confidence).toBe("none");
    expect(result.nextDubEpisode).toBeNull();
    expect(result.englishCast).toEqual([]);
  });

  it("passes anilistId through to normalized output", async () => {
    const svc = makeSvc(
      { hasEnglishDub: true, confidence: "high" },
      null
    );
    const result = await svc.resolve(50915, 99999);
    expect(result.anilistId).toBe(99999);
  });

  it("returns normalized DubMetadata shape", async () => {
    const svc = makeSvc(
      { hasEnglishDub: true, confidence: "verified" as any },
      null
    );
    const result = await svc.resolve(1);
    const keys: (keyof DubMetadata)[] = [
      "malId", "anilistId", "hasEnglishDub", "confidence",
      "nextDubEpisode", "englishCast", "lastUpdatedISO",
    ];
    for (const k of keys) expect(k in result).toBe(true);
    expect(typeof result.malId).toBe("number");
    expect(typeof result.hasEnglishDub).toBe("boolean");
    expect(Array.isArray(result.englishCast)).toBe(true);
  });
});

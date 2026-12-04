/**
 * Tier 1 unit tests — cached GitHub JSON dub lookup.
 * Mocks: successful dataset, missing `en` key, confidence thresholds, fetch failure.
 */

import { Tier1Service } from "../tier1";
import type { Tier1Entry } from "../types";

function makeDataset(entries: Partial<Tier1Entry>[]): Tier1Entry[] {
  return entries as Tier1Entry[];
}

const originalFetch = global.fetch;

beforeEach(() => {
  global.fetch = originalFetch;
  jest.clearAllMocks();
});

afterAll(() => {
  global.fetch = originalFetch;
});

describe("Tier1Service", () => {
  it("returns hasEnglishDub=true when confidence is high", async () => {
    const dataset: Tier1Entry[] = [
      {
        mal_id: 50915,
        dubs: { en: { available: true, confidence: "high" } },
      } as unknown as Tier1Entry,
    ];
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue(dataset),
    } as unknown as Response);

    const svc = new Tier1Service();
    const result = await svc.lookup(50915);
    expect(result?.hasEnglishDub).toBe(true);
    expect(result?.confidence).toBe("high");
  });

  it("returns hasEnglishDub=true when confidence is very-high", async () => {
    const dataset: Tier1Entry[] = [
      {
        mal_id: 1,
        dubs: { en: { available: true, confidence: "very-high" } },
      } as unknown as Tier1Entry,
    ];
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue(dataset),
    } as unknown as Response);

    const svc = new Tier1Service();
    const result = await svc.lookup(1);
    expect(result?.hasEnglishDub).toBe(true);
  });

  it("returns hasEnglishDub=false when confidence is medium", async () => {
    const dataset: Tier1Entry[] = [
      {
        mal_id: 2,
        dubs: { en: { available: true, confidence: "medium" } },
      } as unknown as Tier1Entry,
    ];
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue(dataset),
    } as unknown as Response);

    const svc = new Tier1Service();
    const result = await svc.lookup(2);
    expect(result?.hasEnglishDub).toBe(false);
    expect(result?.confidence).toBe("unconfirmed");
  });

  it("returns null when entry missing from dataset", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue([]),
    } as unknown as Response);

    const svc = new Tier1Service();
    const result = await svc.lookup(99999);
    expect(result).toBeNull();
  });

  it("returns null when fetch fails (graceful degradation)", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("network down"));
    const svc = new Tier1Service();
    const result = await svc.lookup(1);
    expect(result).toBeNull();
  });

  it("looks up by anilist_id when mal_id not present", async () => {
    const dataset: Tier1Entry[] = [
      {
        anilist_id: 12345,
        dubs: { en: { available: true, confidence: "high" } },
      } as unknown as Tier1Entry,
    ];
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue(dataset),
    } as unknown as Response);

    const svc = new Tier1Service();
    const result = await svc.lookup(0, 12345);
    expect(result?.hasEnglishDub).toBe(true);
  });
});

/**
 * Tier 3 unit tests — Jikan v4 voice cast enrichment.
 * Mocks: English voice actors returned, no English actors, 429 with backoff, fetch failure.
 */

import { fetchEnglishVoiceActors } from "../tier3";

const originalFetch = global.fetch;
beforeEach(() => { global.fetch = originalFetch; jest.clearAllMocks(); });
afterAll(() => { global.fetch = originalFetch; });

function mockJson(status: number, body: unknown, headers?: Record<string,string>) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers || {}),
    json: jest.fn().mockResolvedValue(body),
  } as unknown as Response);
}

describe("fetchEnglishVoiceActors", () => {
  it("returns English voice actors filtered by language", async () => {
    mockJson(200, {
      data: [
        {
          language: "English",
          character: { name: "Edward Elric" },
          person: { name: "Vic Mignogna", images: { jpg: { image_url: "http://img/vic.jpg" } } },
        },
        {
          language: "Japanese",
          character: { name: "Edward Elric" },
          person: { name: "Romi Park", images: { jpg: { image_url: "http://img/romi.jpg" } } },
        },
      ],
    });

    const cast = await fetchEnglishVoiceActors(50915);
    expect(cast).toHaveLength(1);
    expect(cast[0]).toEqual({
      characterName: "Edward Elric",
      actorName: "Vic Mignogna",
      actorImageUrl: "http://img/vic.jpg",
    });
  });

  it("returns empty array when no English voice actors", async () => {
    mockJson(200, { data: [{ language: "Japanese", character: { name: "A" }, person: { name: "B" } }] });
    const cast = await fetchEnglishVoiceActors(1);
    expect(cast).toEqual([]);
  });

  it("returns empty array on non-ok response", async () => {
    mockJson(500, {});
    const cast = await fetchEnglishVoiceActors(1);
    expect(cast).toEqual([]);
  });

  it("returns empty array on fetch failure", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("down"));
    const cast = await fetchEnglishVoiceActors(1);
    expect(cast).toEqual([]);
  });

  it("hits Jikan /anime/{mal_id}/characters endpoint", async () => {
    mockJson(200, { data: [] });
    await fetchEnglishVoiceActors(42);
    const url = (global.fetch as jest.Mock).mock.calls[0][0];
    expect(url).toContain("/anime/42/characters");
  });
});

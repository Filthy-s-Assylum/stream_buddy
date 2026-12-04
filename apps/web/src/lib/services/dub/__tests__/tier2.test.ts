/**
 * Tier 2 unit tests — AnimeSchedule.net schedule integration.
 * Mocks: timetables, anime by mal_id, 429 handling, fetch failure.
 */

import { Tier2Service } from "../tier2";
import type { NextDubEpisode } from "../types";

const originalFetch = global.fetch;
beforeEach(() => { global.fetch = originalFetch; jest.clearAllMocks(); });
afterAll(() => { global.fetch = originalFetch; });

function mockJson(status: number, body: unknown) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(body),
  } as unknown as Response);
}

describe("Tier2Service", () => {
  it("returns next dub episode from /anime?mal-ids", async () => {
    mockJson(200, {
      data: [
        {
          mal_id: 50915,
          next_episode: { episode: 4, air_date: "2024-01-15T12:00:00Z" },
        },
      ],
    });

    const svc = new Tier2Service();
    const ep = await svc.getNextDubEpisode(50915);
    expect(ep).toEqual({ episodeNumber: 4, airDateISO: "2024-01-15T12:00:00Z" });
  });

  it("returns null when anime not found", async () => {
    mockJson(200, { data: [] });
    const svc = new Tier2Service();
    const ep = await svc.getNextDubEpisode(99999);
    expect(ep).toBeNull();
  });

  it("returns null on non-ok response", async () => {
    mockJson(500, {});
    const svc = new Tier2Service();
    const ep = await svc.getNextDubEpisode(1);
    expect(ep).toBeNull();
  });

  it("returns null on fetch failure", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("down"));
    const svc = new Tier2Service();
    const ep = await svc.getNextDubEpisode(1);
    expect(ep).toBeNull();
  });

  it("fetches timetable with air-types=dub", async () => {
    mockJson(200, { airTypes: ["dub"], items: [] });
    const svc = new Tier2Service();
    const tt = await svc.getTimetableDub();
    expect(tt?.airTypes).toContain("dub");
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("air-types=dub"),
      expect.anything()
    );
  });

  it("sends Bearer auth header when API key configured", async () => {
    mockJson(200, { data: [] });
    const svc = new Tier2Service({
      ...(require("../config").defaultConfig),
      tier2ApiKey: "test-key-123",
    } as any);
    await svc.getNextDubEpisode(1);
    const call = (global.fetch as jest.Mock).mock.calls[0];
    expect(call[1]?.headers).toMatchObject({ Authorization: "Bearer test-key-123" });
  });
});

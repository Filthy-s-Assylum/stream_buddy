/**
 * FlameTv DubService rate limiter.
 * Token bucket: max N requests per second, max M requests per minute.
 * Exponential backoff on HTTP 429 responses.
 */

export class RateLimiter {
  private tokens: number;
  private lastRefill: number;
  private minuteTokens: number;
  private lastMinuteRefill: number;

  private readonly maxPerSecond: number;
  private readonly maxPerMinute: number;
  private readonly perSecondIntervalMs: number;
  private readonly perMinuteIntervalMs: number;

  constructor(maxPerSecond: number, maxPerMinute: number) {
    this.maxPerSecond = maxPerSecond;
    this.maxPerMinute = maxPerMinute;
    this.perSecondIntervalMs = 1000;
    this.perMinuteIntervalMs = 60 * 1000;
    this.tokens = maxPerSecond;
    this.lastRefill = Date.now();
    this.minuteTokens = maxPerMinute;
    this.lastMinuteRefill = Date.now();
  }

  private refill(): void {
    const now = Date.now();

    // Per-second bucket
    const elapsedSec = (now - this.lastRefill) / this.perSecondIntervalMs;
    if (elapsedSec >= 1) {
      this.tokens = Math.min(this.maxPerSecond, this.tokens + Math.floor(elapsedSec));
      this.lastRefill = now - ((now - this.lastRefill) % this.perSecondIntervalMs);
    }

    // Per-minute bucket
    const elapsedMin = (now - this.lastMinuteRefill) / this.perMinuteIntervalMs;
    if (elapsedMin >= 1) {
      this.minuteTokens = Math.min(
        this.maxPerMinute,
        this.minuteTokens + Math.floor(elapsedMin) * (this.maxPerMinute / 60)
      );
      this.lastMinuteRefill = now;
    }
  }

  /**
   * Wait until a token is available, then consume it.
   * Respects both per-second and per-minute limits.
   */
  async acquire(): Promise<void> {
    while (true) {
      this.refill();
      if (this.tokens >= 1 && this.minuteTokens >= 1) {
        this.tokens -= 1;
        this.minuteTokens -= 1;
        return;
      }
      // Sleep a short interval and retry
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  /**
   * Exponential backoff delay in ms for a given retry attempt (0-indexed).
   * Base 1000ms: 1s, 2s, 4s, 8s, 16s...
   */
  static backoffMs(attempt: number, maxMs: number = 30000): number {
    return Math.min(maxMs, 1000 * 2 ** attempt);
  }
}

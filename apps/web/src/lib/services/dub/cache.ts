/**
 * FlameTv DubService cache.
 * In-memory cache with TTL. Optional localStorage persistence for browser.
 * Server-side uses a plain Map (per instance).
 */

export interface CacheEntry<T> {
  value: T;
  expiry: number;
}

export class TtlCache<T> {
  private store = new Map<string, CacheEntry<T>>();
  private readonly ttlMs: number;
  private readonly storageKey?: string;
  private readonly persist: boolean;

  constructor(ttlMs: number, options?: { storageKey?: string; persist?: boolean }) {
    this.ttlMs = ttlMs;
    this.storageKey = options?.storageKey;
    this.persist = options?.persist ?? false;
    if (this.persist && typeof window !== "undefined" && this.storageKey) {
      this._hydrate();
    }
  }

  private _hydrate(): void {
    try {
      const raw = localStorage.getItem(this.storageKey!);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, CacheEntry<T>>;
      const now = Date.now();
      for (const [key, entry] of Object.entries(parsed)) {
        if (entry.expiry > now) {
          this.store.set(key, entry);
        }
      }
    } catch {
      // ignore hydration errors
    }
  }

  private _persist(): void {
    if (!this.persist || typeof window === "undefined" || !this.storageKey) return;
    try {
      const obj: Record<string, CacheEntry<T>> = {};
      for (const [key, entry] of this.store.entries()) {
        obj[key] = entry;
      }
      localStorage.setItem(this.storageKey!, JSON.stringify(obj));
    } catch {
      // ignore persistence errors
    }
  }

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiry) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs?: number): void {
    const ttl = ttlMs ?? this.ttlMs;
    const entry: CacheEntry<T> = { value, expiry: Date.now() + ttl };
    this.store.set(key, entry);
    this._persist();
  }

  delete(key: string): void {
    this.store.delete(key);
    this._persist();
  }

  clear(): void {
    this.store.clear();
    this._persist();
  }

  size(): number {
    let count = 0;
    const now = Date.now();
    for (const entry of this.store.values()) {
      if (now <= entry.expiry) count++;
    }
    return count;
  }
}

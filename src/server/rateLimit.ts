export interface RateLimitEntry {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
  remaining: number;
  reason?: 'visitor_limit' | 'global_limit' | 'duplicate_in_flight' | 'cooldown';
}

/**
 * Pluggable storage contract so deployments running across multiple serverless
 * or edge instances can swap MemoryRateLimitStore for Redis / Vercel KV.
 */
export interface RateLimitStore {
  get(key: string): RateLimitEntry | undefined | Promise<RateLimitEntry | undefined>;
  set(key: string, entry: RateLimitEntry, ttlMs: number): void | Promise<void>;
  delete(key: string): void | Promise<void>;
  size(): number | Promise<number>;
}

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly entries = new Map<string, { entry: RateLimitEntry; expiresAt: number }>();
  private readonly maxKeys: number;

  constructor(maxKeys = 2_000) {
    this.maxKeys = maxKeys;
  }

  public get(key: string): RateLimitEntry | undefined {
    const record = this.entries.get(key);
    if (!record) return undefined;
    if (record.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return record.entry;
  }

  public set(key: string, entry: RateLimitEntry, ttlMs: number): void {
    if (this.entries.has(key)) {
      this.entries.delete(key);
    }
    this.entries.set(key, { entry, expiresAt: Date.now() + ttlMs });

    // Strict cap: prune expired entries first, then evict oldest inserted keys
    if (this.entries.size > this.maxKeys) {
      const now = Date.now();
      for (const [k, v] of this.entries.entries()) {
        if (v.expiresAt <= now) {
          this.entries.delete(k);
        }
      }
      while (this.entries.size > this.maxKeys) {
        const oldestKey = this.entries.keys().next().value;
        if (oldestKey === undefined) break;
        this.entries.delete(oldestKey);
      }
    }
  }

  public delete(key: string): void {
    this.entries.delete(key);
  }

  public size(): number {
    return this.entries.size;
  }
}

export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly store: MemoryRateLimitStore;

  constructor(maxRequests: number, windowMs: number, maxKeys = 2_000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.store = new MemoryRateLimitStore(maxKeys);
  }

  public check(key: string, now = Date.now()): RateLimitResult {
    const cutoff = now - this.windowMs;
    const existing = this.store.get(key);
    const timestamps = existing ? existing.timestamps.filter((ts) => ts > cutoff) : [];

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.store.set(key, { timestamps }, this.windowMs);
      return { allowed: false, retryAfterSec, remaining: 0, reason: 'visitor_limit' };
    }

    timestamps.push(now);
    this.store.set(key, { timestamps }, this.windowMs);

    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
    };
  }
}

/**
 * Combines per-visitor sliding window, global ceiling, duplicate in-flight lock,
 * and minimum inter-request spacing to prevent rapid-fire quota drain.
 */
export class RequestCostGuard {
  private readonly visitorLimiter: SlidingWindowRateLimiter;
  private readonly globalLimiter: SlidingWindowRateLimiter;
  private readonly minSpacingMs: number;
  private readonly inFlight = new Set<string>();
  private readonly lastSeen = new Map<string, number>();
  private readonly maxLastSeenKeys: number;

  constructor(options: {
    visitorMaxPerWindow: number;
    globalMaxPerWindow: number;
    windowMs: number;
    minSpacingMs: number;
    maxTrackedVisitors?: number;
  }) {
    const maxKeys = options.maxTrackedVisitors ?? 2_000;
    this.visitorLimiter = new SlidingWindowRateLimiter(options.visitorMaxPerWindow, options.windowMs, maxKeys);
    this.globalLimiter = new SlidingWindowRateLimiter(options.globalMaxPerWindow, options.windowMs, 4);
    this.minSpacingMs = options.minSpacingMs;
    this.maxLastSeenKeys = maxKeys;
  }

  public acquire(visitorKey: string, now = Date.now()): RateLimitResult {
    if (this.inFlight.has(visitorKey)) {
      return {
        allowed: false,
        retryAfterSec: 2,
        remaining: 0,
        reason: 'duplicate_in_flight',
      };
    }

    const prev = this.lastSeen.get(visitorKey);
    if (prev !== undefined && now - prev < this.minSpacingMs) {
      const waitSec = Math.max(1, Math.ceil((this.minSpacingMs - (now - prev)) / 1000));
      return {
        allowed: false,
        retryAfterSec: waitSec,
        remaining: 0,
        reason: 'cooldown',
      };
    }

    const visitorCheck = this.visitorLimiter.check(visitorKey, now);
    if (!visitorCheck.allowed) {
      return { ...visitorCheck, reason: 'visitor_limit' };
    }

    const globalCheck = this.globalLimiter.check('global', now);
    if (!globalCheck.allowed) {
      return { ...globalCheck, reason: 'global_limit' };
    }

    this.inFlight.add(visitorKey);
    this.lastSeen.set(visitorKey, now);
    if (this.lastSeen.size > this.maxLastSeenKeys) {
      const oldestKey = this.lastSeen.keys().next().value;
      if (oldestKey !== undefined) {
        this.lastSeen.delete(oldestKey);
      }
    }

    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.min(visitorCheck.remaining, globalCheck.remaining),
    };
  }

  public release(visitorKey: string): void {
    this.inFlight.delete(visitorKey);
  }
}

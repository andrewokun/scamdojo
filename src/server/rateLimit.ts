interface RateLimitEntry {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly entries = new Map<string, RateLimitEntry>();

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  public check(key: string, now = Date.now()): { allowed: boolean; retryAfterSec: number; remaining: number } {
    const cutoff = now - this.windowMs;
    const entry = this.entries.get(key) ?? { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

    if (entry.timestamps.length >= this.maxRequests) {
      const oldest = entry.timestamps[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.entries.set(key, entry);
      return { allowed: false, retryAfterSec, remaining: 0 };
    }

    entry.timestamps.push(now);
    this.entries.set(key, entry);

    // Opportunistic cleanup so memory stays bounded
    if (this.entries.size > 500) {
      for (const [k, v] of this.entries.entries()) {
        if (v.timestamps.every((ts) => ts <= cutoff)) {
          this.entries.delete(k);
        }
      }
    }

    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, this.maxRequests - entry.timestamps.length),
    };
  }
}

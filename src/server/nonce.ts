import crypto from 'node:crypto';

const DEFAULT_NONCE_TTL_MS = 15 * 60 * 1000;

export class SessionTokenManager {
  private readonly secret: Buffer;
  private readonly ttlMs: number;

  constructor(envSecret?: string, ttlMs = DEFAULT_NONCE_TTL_MS) {
    const trimmed = typeof envSecret === 'string' ? envSecret.trim() : '';
    this.secret = trimmed.length >= 16 ? Buffer.from(trimmed, 'utf8') : crypto.randomBytes(32);
    this.ttlMs = ttlMs;
  }

  private sign(payload: string): string {
    return crypto.createHmac('sha256', this.secret).update(payload).digest('base64url');
  }

  /**
   * Produces a short-lived HMAC-signed round nonce ("expMs.random.sig") without
   * storing personal data or exposing raw server secrets.
   */
  public issueNonce(now = Date.now()): { nonce: string; expiresAt: number } {
    const expiresAt = now + this.ttlMs;
    const rand = crypto.randomBytes(12).toString('base64url');
    const payload = `${expiresAt}.${rand}`;
    const sig = this.sign(payload);
    return { nonce: `${payload}.${sig}`, expiresAt };
  }

  /**
   * Constant-time verification of nonce structure, HMAC signature, and expiration.
   */
  public verifyNonce(token: unknown, now = Date.now()): boolean {
    if (typeof token !== 'string' || token.length < 24 || token.length > 160) {
      return false;
    }
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const [expRaw, rand, providedSig] = parts;
    if (!/^\d{10,16}$/.test(expRaw) || !/^[A-Za-z0-9_-]{8,40}$/.test(rand) || !/^[A-Za-z0-9_-]{40,50}$/.test(providedSig)) {
      return false;
    }
    const expMs = Number(expRaw);
    if (!Number.isSafeInteger(expMs) || expMs <= now || expMs > now + this.ttlMs + 60_000) {
      return false;
    }

    const expectedSig = this.sign(`${expRaw}.${rand}`);
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  /**
   * One-way keyed hash so raw client IPs never enter logs or long-lived maps.
   */
  public hashVisitorKey(rawKey: string): string {
    return crypto.createHmac('sha256', this.secret).update(rawKey || 'unknown').digest('hex').slice(0, 24);
  }

  /**
   * Signs round metadata so integrity of generated rounds can be verified server-side.
   */
  public signRoundId(roundId: string, count: number, subtletyLevel: number): string {
    return this.sign(`round:${roundId}:${count}:${subtletyLevel}`);
  }
}

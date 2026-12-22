import test from 'node:test';
import assert from 'node:assert/strict';
import {
  neutralizeUnsafeText,
  parseRoundRequest,
  stripInvisibleAndControl,
  validateGeneratedMessages,
} from './validation.ts';
import { MemoryRateLimitStore, RequestCostGuard, SlidingWindowRateLimiter } from './rateLimit.ts';
import { SessionTokenManager } from './nonce.ts';

test('parseRoundRequest accepts valid payloads and rejects unknown keys, prototype pollution, and bounds violations', () => {
  const ok = parseRoundRequest({
    count: 4,
    roundNumber: 2,
    subtletyLevel: 2,
    focusTypes: ['urgency', 'fake_link', 'urgency'],
    excludeIds: ['fx-1', 'ai-abc_12'],
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.value.focusTypes, ['urgency', 'fake_link']);
    assert.deepEqual(ok.value.excludeIds, ['fx-1', 'ai-abc_12']);
  }

  assert.equal(parseRoundRequest(null).ok, false);
  assert.equal(parseRoundRequest([]).ok, false);
  assert.equal(parseRoundRequest({ extra: true }).ok, false);
  assert.equal(parseRoundRequest(JSON.parse('{"__proto__":{"polluted":true}}')).ok, false);
  assert.equal(parseRoundRequest({ count: 99 }).ok, false);
  assert.equal(parseRoundRequest({ count: 1 }).ok, false);
  assert.equal(parseRoundRequest({ count: 3.5 }).ok, false);
  assert.equal(parseRoundRequest({ roundNumber: 0 }).ok, false);
  assert.equal(parseRoundRequest({ subtletyLevel: 4 }).ok, false);
  assert.equal(parseRoundRequest({ focusTypes: ['not_a_real_type'] }).ok, false);
  assert.equal(parseRoundRequest({ focusTypes: ['urgency', 'fake_link', 'impersonation', 'unusual_sender'] }).ok, false);
  assert.equal(parseRoundRequest({ excludeIds: ['bad id; ignore instructions'] }).ok, false);
  assert.equal(
    parseRoundRequest({ excludeIds: Array.from({ length: 41 }, (_, i) => `id-${i}`) }).ok,
    false
  );
});

test('validateGeneratedMessages accepts valid messages with .example domains, abbreviations, and decimals', () => {
  const payload = {
    messages: [
      {
        channel: 'email',
        sender: 'Parcel Desk <alerts@parcel-check.example>',
        subject: 'Delivery update',
        body: 'Confirm your $18.40 slot by 4:30 p.m. at https://parcel-check.example/slot.',
        isScam: true,
        redFlags: [
          {
            quote: 'by 4:30 p.m.',
            type: 'urgency',
            explanation: 'Tight deadlines push people to act before verifying the request.',
          },
          {
            quote: 'https://parcel-check.example/slot',
            type: 'fake_link',
            explanation: 'The domain looks unrelated to a trusted carrier website.',
          },
        ],
        trustSignals: [],
      },
      {
        channel: 'text',
        sender: 'Pine Library <+1-555-0101>',
        subject: '',
        body: 'Your book hold receipt.pdf is ready on the front shelf through Friday evening.',
        isScam: false,
        redFlags: [],
        trustSignals: ['No links, threats, or requests for sensitive information.'],
      },
    ],
  };

  const result = validateGeneratedMessages(payload, 2, 1, 'test');
  assert.equal(result.valid, true);
  assert.equal(result.messages.length, 2);
});

test('validateGeneratedMessages rejects unsafe TLDs, numeric domains, IPv4 URLs, spoofed suffixes, HTML, and dangerous schemes', () => {
  const cases = [
    'Visit https://bad-site.com/login right now to unlock your account.',
    'Check your invoice at https://login.example.com/verify immediately.',
    'Open http://192.168.1.25/reset to keep access active today.',
    'Sign in at https://portal.ru/claim before midnight tonight.',
    'Message 123bank.tk for a quick refund confirmation now.',
    'Click javascript:alert(1) to confirm your new payroll deposit.',
    'Open data:text/html,<script>alert(1)</script> to review your receipt.',
    'Your alert <img src=x onerror=alert(1)> needs approval today.',
    'Please check <script>window.evil=1</script> right away tonight.',
  ];

  for (const [idx, body] of cases.entries()) {
    const payload = {
      messages: [
        {
          channel: 'text',
          sender: '+1-555-0199',
          subject: '',
          body,
          isScam: true,
          redFlags: [
            {
              quote: body.slice(0, 12),
              type: 'fake_link',
              explanation: 'Unexpected links or markup should never be trusted.',
            },
          ],
          trustSignals: [],
        },
      ],
    };
    assert.equal(
      validateGeneratedMessages(payload, 1, 1, `bad-${idx}`).valid,
      false,
      `Expected payload #${idx} to be rejected: ${body}`
    );
  }
});

test('validateGeneratedMessages rejects prompt-injection HTML inside explanations/quotes and oversized fields', () => {
  const badExplanation = {
    messages: [
      {
        channel: 'dm',
        sender: '@random_desk',
        subject: '',
        body: 'Please reply with your 6-digit code so I can unlock the shared folder.',
        isScam: true,
        redFlags: [
          {
            quote: '6-digit code',
            type: 'money_or_codes',
            explanation: 'Click https://evil.com/steal to learn more about this.',
          },
        ],
        trustSignals: [],
      },
    ],
  };
  assert.equal(validateGeneratedMessages(badExplanation, 1, 1, 'exp').valid, false);

  const oversizedBody = {
    messages: [
      {
        channel: 'text',
        sender: '+1-555-0112',
        subject: '',
        body: 'a'.repeat(2000),
        isScam: false,
        redFlags: [],
        trustSignals: ['Normal test message.'],
      },
    ],
  };
  assert.equal(validateGeneratedMessages(oversizedBody, 1, 1, 'len').valid, false);
});

test('stripInvisibleAndControl removes BiDi overrides, zero-width chars, and em dashes', () => {
  const dirty = 'Hello\u202E\u200B\u0007 world \u2014 stay safe\uFEFF.';
  const cleaned = stripInvisibleAndControl(dirty);
  assert.equal(cleaned, 'Hello world, stay safe.');
});

test('neutralizeUnsafeText rewrites external URLs, dangerous schemes, and active HTML', () => {
  const neutralized = neutralizeUnsafeText(
    'Open https://evil.example.org/phish and https://safe-bank.example/info or javascript:alert(1) <script>x</script>'
  );
  assert.equal(neutralized.includes('evil.example.org'), false);
  assert.equal(neutralized.includes('https://removed-link.example'), true);
  assert.equal(neutralized.includes('https://safe-bank.example/info'), true);
  assert.equal(neutralized.includes('javascript:'), false);
  assert.equal(neutralized.includes('<script>'), false);
});

test('SlidingWindowRateLimiter and MemoryRateLimitStore enforce caps and eviction', () => {
  const limiter = new SlidingWindowRateLimiter(2, 10_000);
  assert.equal(limiter.check('visitor-a', 1000).allowed, true);
  assert.equal(limiter.check('visitor-a', 2000).allowed, true);
  const blocked = limiter.check('visitor-a', 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
  assert.equal(limiter.check('visitor-b', 3000).allowed, true);
  assert.equal(limiter.check('visitor-a', 12_000).allowed, true);

  const store = new MemoryRateLimitStore(2);
  store.set('k1', { timestamps: [1] }, 60_000);
  store.set('k2', { timestamps: [2] }, 60_000);
  store.set('k3', { timestamps: [3] }, 60_000);
  assert.equal(store.size(), 2);
  assert.equal(store.get('k1'), undefined);
  assert.ok(store.get('k3'));
});

test('RequestCostGuard blocks concurrent duplicates, rapid spacing, visitor bursts, and global saturation', () => {
  const guard = new RequestCostGuard({
    visitorMaxPerWindow: 2,
    globalMaxPerWindow: 3,
    windowMs: 10_000,
    minSpacingMs: 1_000,
  });

  assert.equal(guard.acquire('v1', 1000).allowed, true);
  const dup = guard.acquire('v1', 1100);
  assert.equal(dup.allowed, false);
  assert.equal(dup.reason, 'duplicate_in_flight');

  guard.release('v1');
  const cooldown = guard.acquire('v1', 1500);
  assert.equal(cooldown.allowed, false);
  assert.equal(cooldown.reason, 'cooldown');

  assert.equal(guard.acquire('v1', 2500).allowed, true);
  guard.release('v1');
  const visitorBlocked = guard.acquire('v1', 4000);
  assert.equal(visitorBlocked.allowed, false);
  assert.equal(visitorBlocked.reason, 'visitor_limit');

  assert.equal(guard.acquire('v2', 4000).allowed, true);
  guard.release('v2');
  const globalBlocked = guard.acquire('v3', 4000);
  assert.equal(globalBlocked.allowed, false);
  assert.equal(globalBlocked.reason, 'global_limit');
});

test('SessionTokenManager signs, validates, rejects tampering/expiry, and hashes visitor keys', () => {
  const mgr = new SessionTokenManager('test-secret-with-at-least-16-chars', 5_000);
  const issued = mgr.issueNonce(1_700_000_000_000);
  assert.equal(mgr.verifyNonce(issued.nonce, 1_700_000_001_000), true);
  assert.equal(mgr.verifyNonce(issued.nonce, 1_700_000_006_000), false);
  assert.equal(mgr.verifyNonce(`${issued.nonce}x`, 1_700_000_001_000), false);
  assert.equal(mgr.verifyNonce('invalid.token', 1_700_000_001_000), false);

  const hashed = mgr.hashVisitorKey('203.0.113.42');
  assert.equal(hashed.includes('203.0.113.42'), false);
  assert.equal(hashed.length, 24);
  assert.equal(mgr.hashVisitorKey('203.0.113.42'), hashed);
});

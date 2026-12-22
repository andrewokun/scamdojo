import test from 'node:test';
import assert from 'node:assert/strict';
import { validateGeneratedMessages } from './validation.ts';
import { SlidingWindowRateLimiter } from './rateLimit.ts';

test('validateGeneratedMessages accepts valid messages with .example domains and verbatim quotes', () => {
  const payload = {
    messages: [
      {
        channel: 'email',
        sender: 'Parcel Desk <alerts@parcel-check.example>',
        subject: 'Delivery update',
        body: 'Confirm your slot within 2 hours at https://parcel-check.example/slot.',
        isScam: true,
        redFlags: [
          {
            quote: 'within 2 hours',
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
        body: 'Your book hold is ready on the front shelf through Friday evening.',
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

test('validateGeneratedMessages rejects non-.example domains and non-matching quotes', () => {
  const badDomain = {
    messages: [
      {
        channel: 'text',
        sender: '+1-555-0199',
        subject: '',
        body: 'Visit https://bad-site.com/login right now to unlock your account.',
        isScam: true,
        redFlags: [
          {
            quote: 'https://bad-site.com/login',
            type: 'fake_link',
            explanation: 'Lookalike links steal passwords.',
          },
        ],
        trustSignals: [],
      },
    ],
  };

  assert.equal(validateGeneratedMessages(badDomain, 1, 1, 't1').valid, false);

  const badQuote = {
    messages: [
      {
        channel: 'dm',
        sender: '@random_desk',
        subject: '',
        body: 'Please reply with your 6-digit code so I can unlock the shared folder.',
        isScam: true,
        redFlags: [
          {
            quote: 'wire ten thousand dollars',
            type: 'money_or_codes',
            explanation: 'Never send money to strangers.',
          },
        ],
        trustSignals: [],
      },
    ],
  };

  assert.equal(validateGeneratedMessages(badQuote, 1, 1, 't2').valid, false);
});

test('SlidingWindowRateLimiter blocks requests beyond threshold within window', () => {
  const limiter = new SlidingWindowRateLimiter(2, 10_000);
  assert.equal(limiter.check('visitor-a', 1000).allowed, true);
  assert.equal(limiter.check('visitor-a', 2000).allowed, true);
  const blocked = limiter.check('visitor-a', 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
  // Different visitor is independent
  assert.equal(limiter.check('visitor-b', 3000).allowed, true);
  // Allowed again after window expires
  assert.equal(limiter.check('visitor-a', 12_000).allowed, true);
});

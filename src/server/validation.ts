import type { DojoMessage, MessageChannel, RedFlag, RedFlagType } from '../game/types.ts';

const VALID_CHANNELS = new Set<MessageChannel>(['text', 'email', 'dm']);
const VALID_FLAG_TYPES = new Set<RedFlagType>([
  'urgency',
  'fake_link',
  'impersonation',
  'money_or_codes',
  'too_good_to_be_true',
  'unusual_sender',
]);

// Matches domains like foo.com, foo.co.uk, bar.net, etc.
const DOMAIN_LIKE_REGEX = /\b(?:[a-zA-Z0-9-]+\.)+([a-zA-Z]{2,})\b/g;

// Allow safe placeholder domain suffix .example (and single-word abbreviations like Mr. or p.m. won't match >=2 letter TLD easily, except common endings handled carefully)
function hasUnsafeExternalDomain(text: string): boolean {
  const matches = text.matchAll(DOMAIN_LIKE_REGEX);
  for (const match of matches) {
    const full = match[0].toLowerCase();
    const tld = match[1].toLowerCase();
    if (full.endsWith('.example')) continue;
    // Ignore numeric-like or time abbreviations
    if (/^\d/.test(full)) continue;
    // Flag well-known real public TLDs to keep generated scams strictly using .example
    const realTlds = new Set([
      'com', 'net', 'org', 'io', 'co', 'gov', 'edu', 'info', 'biz', 'xyz', 'me', 'us', 'uk', 'ca', 'app', 'dev', 'ai', 'ly',
    ]);
    if (realTlds.has(tld)) {
      return true;
    }
  }
  return false;
}

function sanitizeQuotesInText(raw: string): string {
  // Replace em dashes if the model slips any in
  return raw.replace(/\u2014/g, ', ').replace(/\s+,/g, ',').trim();
}

export interface ValidationResult {
  valid: boolean;
  messages: DojoMessage[];
  errors: string[];
}

export function validateGeneratedMessages(
  rawInput: unknown,
  expectedCount: number,
  difficultyLevel: 1 | 2 | 3,
  idPrefix: string
): ValidationResult {
  const errors: string[] = [];

  if (!rawInput || typeof rawInput !== 'object') {
    return { valid: false, messages: [], errors: ['Payload is not an object.'] };
  }

  const list = Array.isArray(rawInput)
    ? rawInput
    : Array.isArray((rawInput as { messages?: unknown }).messages)
      ? (rawInput as { messages: unknown[] }).messages
      : null;

  if (!list || list.length === 0) {
    return { valid: false, messages: [], errors: ['Missing non-empty messages array.'] };
  }

  const validMessages: DojoMessage[] = [];

  list.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      errors.push(`Message ${index} is not an object.`);
      return;
    }
    const obj = entry as Record<string, unknown>;
    const channel = obj.channel;
    const sender = typeof obj.sender === 'string' ? sanitizeQuotesInText(obj.sender) : '';
    const subject = typeof obj.subject === 'string' ? sanitizeQuotesInText(obj.subject) : '';
    const body = typeof obj.body === 'string' ? sanitizeQuotesInText(obj.body) : '';
    const isScam = obj.isScam;

    if (typeof channel !== 'string' || !VALID_CHANNELS.has(channel as MessageChannel)) {
      errors.push(`Message ${index} has invalid channel.`);
      return;
    }
    if (!sender || sender.length > 160) {
      errors.push(`Message ${index} has missing or oversized sender.`);
      return;
    }
    if (channel === 'email' && !subject) {
      errors.push(`Message ${index} email is missing subject.`);
      return;
    }
    if (!body || body.length < 25 || body.length > 1800) {
      errors.push(`Message ${index} body length out of bounds.`);
      return;
    }
    if (typeof isScam !== 'boolean') {
      errors.push(`Message ${index} is missing boolean isScam.`);
      return;
    }

    const combinedText = `${sender}\n${subject}\n${body}`;
    if (hasUnsafeExternalDomain(combinedText)) {
      errors.push(`Message ${index} contains a domain not ending in .example.`);
      return;
    }

    const rawFlags = Array.isArray(obj.redFlags) ? obj.redFlags : [];
    const cleanedFlags: RedFlag[] = [];

    if (isScam) {
      for (const rawFlag of rawFlags) {
        if (!rawFlag || typeof rawFlag !== 'object') continue;
        const rf = rawFlag as Record<string, unknown>;
        const quote = typeof rf.quote === 'string' ? sanitizeQuotesInText(rf.quote) : '';
        const type = rf.type;
        const explanation = typeof rf.explanation === 'string' ? sanitizeQuotesInText(rf.explanation) : '';

        if (!quote || quote.length < 3) continue;
        if (typeof type !== 'string' || !VALID_FLAG_TYPES.has(type as RedFlagType)) continue;
        if (!explanation || explanation.length < 8) continue;

        const lowerQuote = quote.toLowerCase();
        const existsInSource =
          body.toLowerCase().includes(lowerQuote) ||
          sender.toLowerCase().includes(lowerQuote) ||
          subject.toLowerCase().includes(lowerQuote);

        if (!existsInSource) {
          errors.push(`Message ${index} red flag quote not found verbatim in message.`);
          continue;
        }
        cleanedFlags.push({
          quote,
          type: type as RedFlagType,
          explanation,
        });
      }

      if (cleanedFlags.length === 0) {
        errors.push(`Message ${index} is marked scam but has no valid matching redFlags.`);
        return;
      }
    }

    const rawTrust = Array.isArray(obj.trustSignals) ? obj.trustSignals : [];
    const trustSignals = rawTrust
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 6)
      .map((item) => sanitizeQuotesInText(item))
      .slice(0, 4);

    if (!isScam && trustSignals.length === 0) {
      trustSignals.push('The sender matches the organization name with no mismatched domain or urgent demand.');
      trustSignals.push('It gives neutral information without asking for passwords, codes, or payment.');
    }

    validMessages.push({
      id: `${idPrefix}-${index + 1}`,
      channel: channel as MessageChannel,
      sender,
      subject: channel === 'email' ? subject : '',
      body,
      isScam,
      redFlags: isScam ? cleanedFlags.slice(0, 4) : [],
      trustSignals: isScam ? [] : trustSignals,
      difficultyLevel,
      source: 'ai',
    });
  });

  if (validMessages.length < Math.min(expectedCount, 2)) {
    return {
      valid: false,
      messages: [],
      errors: errors.length > 0 ? errors : [`Only ${validMessages.length} valid messages returned.`],
    };
  }

  return {
    valid: true,
    messages: validMessages.slice(0, expectedCount),
    errors,
  };
}

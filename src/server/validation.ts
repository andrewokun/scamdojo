import type { DojoMessage, MessageChannel, RedFlag, RedFlagType } from '../game/types.ts';

export const VALID_CHANNELS = new Set<MessageChannel>(['text', 'email', 'dm']);
export const VALID_FLAG_TYPES = new Set<RedFlagType>([
  'urgency',
  'fake_link',
  'impersonation',
  'money_or_codes',
  'too_good_to_be_true',
  'unusual_sender',
]);

const ALLOWED_REQUEST_KEYS = new Set([
  'count',
  'roundNumber',
  'focusTypes',
  'subtletyLevel',
  'excludeIds',
]);

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,48}$/;

// Control chars (except \n), Unicode BiDi overrides, and zero-width characters
// eslint-disable-next-line no-control-regex
const UNSAFE_CONTROL_AND_BIDI_REGEX = /[\u0000-\u0009\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

// Dangerous schemes that must never appear in messages or red-flag quotes
const DANGEROUS_SCHEME_REGEX = /\b(?:javascript|vbscript|data|file|blob|ftp)\s*:/i;

// Active HTML tags or inline DOM event handlers inside generated text
const UNSAFE_HTML_REGEX = /<\s*\/?\s*(?:script|iframe|object|embed|svg|img|style|link|meta|form|input|button|a|video|audio)\b|\bon[a-z]{3,16}\s*=/i;

// Harmless two-letter dotted abbreviations in normal English prose
const BENIGN_DOTTED_ABBRS = new Set(['a.m', 'p.m', 'e.g', 'i.e', 'u.s', 'u.k', 'd.c']);

// Explicit URLs, protocol-relative URLs, IPv4 URLs, email addresses, and domain-like tokens
const URL_HOST_REGEX = /(?:https?:)?\/\/([^\s/?#<>)"']+)/gi;
const EMAIL_DOMAIN_REGEX = /[a-zA-Z0-9._%+-]+@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
const DOMAIN_LIKE_REGEX = /\b([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+)\b/g;
const IPV4_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?$/;
const DECIMAL_NUMBER_REGEX = /^\d+\.\d+$/;
const VERSION_LIKE_REGEX = /^v?\d+(?:\.\d+)+$/i;

export function stripInvisibleAndControl(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(UNSAFE_CONTROL_AND_BIDI_REGEX, '')
    .replace(/[ \t]*\u2014[ \t]*/g, ', ')
    .replace(/\s+,/g, ',')
    .trim();
}

export function hasDangerousMarkupOrScheme(text: string): boolean {
  return DANGEROUS_SCHEME_REGEX.test(text) || UNSAFE_HTML_REGEX.test(text);
}

/**
 * Enforces synthetic .example boundaries across URLs, emails, IP literals,
 * and domain-like strings. Rejects any real public TLD, numeric-prefixed
 * domains (e.g. 123bank.com), localhost, and spoofed suffixes (foo.example.com).
 */
export function hasUnsafeExternalDomain(text: string): boolean {
  const lower = text.toLowerCase();

  // 1. Every http(s):// or protocol-relative // host must end in .example
  URL_HOST_REGEX.lastIndex = 0;
  for (const match of lower.matchAll(URL_HOST_REGEX)) {
    const rawHost = match[1].replace(/:\d+$/, '');
    if (
      rawHost === 'localhost' ||
      rawHost.startsWith('[') ||
      IPV4_REGEX.test(match[1]) ||
      !rawHost.endsWith('.example')
    ) {
      return true;
    }
  }

  // 2. Every email address domain must end in .example
  EMAIL_DOMAIN_REGEX.lastIndex = 0;
  for (const match of lower.matchAll(EMAIL_DOMAIN_REGEX)) {
    const domain = match[1].replace(/\.+$/, '');
    if (!domain.endsWith('.example')) {
      return true;
    }
  }

  // 3. Scan remaining bare domain-like tokens (covers .ru, .tk, .zip, 123bank.com, etc.)
  DOMAIN_LIKE_REGEX.lastIndex = 0;
  for (const match of lower.matchAll(DOMAIN_LIKE_REGEX)) {
    const token = match[1];
    if (token.endsWith('.example')) continue;
    if (DECIMAL_NUMBER_REGEX.test(token) || VERSION_LIKE_REGEX.test(token)) continue;
    if (BENIGN_DOTTED_ABBRS.has(token)) continue;
    if (token === 'localhost' || IPV4_REGEX.test(token)) return true;

    const labels = token.split('.');
    const tld = labels[labels.length - 1];
    // Any token ending in 2+ ASCII letters (excluding single-letter prose tokens) must be .example
    if (/^[a-z]{2,24}$/.test(tld)) {
      // Allow common filename extensions only if they don't contain scheme/email context and aren't top-level TLDs
      const commonSafeExts = new Set(['pdf', 'txt', 'csv', 'jpg', 'png']);
      if (labels.length === 2 && commonSafeExts.has(tld) && !lower.includes(`//${token}`) && !lower.includes(`@${token}`)) {
        continue;
      }
      return true;
    }
  }

  return false;
}

/**
 * Neutralizes any accidental live URLs or dangerous schemes in fallback/display strings
 * by rewriting non-.example hosts to a safe synthetic placeholder and defanging schemes.
 */
export function neutralizeUnsafeText(raw: string): string {
  let clean = stripInvisibleAndControl(raw);
  clean = clean.replace(DANGEROUS_SCHEME_REGEX, '[blocked-scheme]:');
  clean = clean.replace(UNSAFE_HTML_REGEX, '[removed]');
  clean = clean.replace(URL_HOST_REGEX, (_full, host: string) => {
    const stripped = host.replace(/:\d+$/, '').toLowerCase();
    if (stripped.endsWith('.example')) {
      return `https://${host}`;
    }
    return 'https://removed-link.example';
  });
  return clean;
}

export interface ParsedRoundRequest {
  count: number;
  roundNumber: number;
  subtletyLevel: 1 | 2 | 3;
  focusTypes: RedFlagType[];
  excludeIds: string[];
}

export type RoundRequestValidation =
  | { ok: true; value: ParsedRoundRequest }
  | { ok: false; error: string };

/**
 * Strict runtime validator for POST /api/round bodies.
 * Rejects unknown properties, invalid enum values, malformed IDs, and out-of-range numbers.
 */
export function parseRoundRequest(rawBody: unknown): RoundRequestValidation {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const body = rawBody as Record<string, unknown>;
  for (const key of Object.keys(body)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return { ok: false, error: 'Invalid request field.' };
    }
    if (!ALLOWED_REQUEST_KEYS.has(key)) {
      return { ok: false, error: `Unexpected field "${key.slice(0, 32)}".` };
    }
  }

  let count = 4;
  if (body.count !== undefined) {
    if (typeof body.count !== 'number' || !Number.isInteger(body.count) || body.count < 2 || body.count > 8) {
      return { ok: false, error: 'count must be an integer between 2 and 8.' };
    }
    count = body.count;
  }

  let roundNumber = 1;
  if (body.roundNumber !== undefined) {
    if (
      typeof body.roundNumber !== 'number' ||
      !Number.isInteger(body.roundNumber) ||
      body.roundNumber < 1 ||
      body.roundNumber > 1000
    ) {
      return { ok: false, error: 'roundNumber must be an integer between 1 and 1000.' };
    }
    roundNumber = body.roundNumber;
  }

  let subtletyLevel: 1 | 2 | 3 = 1;
  if (body.subtletyLevel !== undefined) {
    if (body.subtletyLevel !== 1 && body.subtletyLevel !== 2 && body.subtletyLevel !== 3) {
      return { ok: false, error: 'subtletyLevel must be 1, 2, or 3.' };
    }
    subtletyLevel = body.subtletyLevel;
  }

  const focusTypes: RedFlagType[] = [];
  if (body.focusTypes !== undefined) {
    if (!Array.isArray(body.focusTypes) || body.focusTypes.length > 3) {
      return { ok: false, error: 'focusTypes must be an array of up to 3 valid categories.' };
    }
    for (const item of body.focusTypes) {
      if (typeof item !== 'string' || !VALID_FLAG_TYPES.has(item as RedFlagType)) {
        return { ok: false, error: 'focusTypes contains an unrecognized category.' };
      }
      if (!focusTypes.includes(item as RedFlagType)) {
        focusTypes.push(item as RedFlagType);
      }
    }
  }

  const excludeIds: string[] = [];
  if (body.excludeIds !== undefined) {
    if (!Array.isArray(body.excludeIds) || body.excludeIds.length > 40) {
      return { ok: false, error: 'excludeIds must be an array of up to 40 IDs.' };
    }
    for (const id of body.excludeIds) {
      if (typeof id !== 'string' || !SAFE_ID_PATTERN.test(id)) {
        return { ok: false, error: 'excludeIds contains an invalid ID format.' };
      }
      excludeIds.push(id);
    }
  }

  return {
    ok: true,
    value: {
      count,
      roundNumber,
      subtletyLevel,
      focusTypes,
      excludeIds,
    },
  };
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

  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return { valid: false, messages: [], errors: ['Payload is not a JSON object.'] };
  }

  const list = (rawInput as { messages?: unknown }).messages;
  if (!Array.isArray(list) || list.length === 0) {
    return { valid: false, messages: [], errors: ['Missing non-empty messages array.'] };
  }

  const validMessages: DojoMessage[] = [];

  list.slice(0, 12).forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`Message ${index} is not an object.`);
      return;
    }
    const obj = entry as Record<string, unknown>;
    const channel = obj.channel;
    const sender = typeof obj.sender === 'string' ? stripInvisibleAndControl(obj.sender) : '';
    const subject = typeof obj.subject === 'string' ? stripInvisibleAndControl(obj.subject) : '';
    const body = typeof obj.body === 'string' ? stripInvisibleAndControl(obj.body) : '';
    const isScam = obj.isScam;

    if (typeof channel !== 'string' || !VALID_CHANNELS.has(channel as MessageChannel)) {
      errors.push(`Message ${index} has invalid channel.`);
      return;
    }
    if (!sender || sender.length > 160) {
      errors.push(`Message ${index} has missing or oversized sender.`);
      return;
    }
    if (subject.length > 180 || (channel === 'email' && !subject)) {
      errors.push(`Message ${index} has missing or oversized subject.`);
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
    if (hasDangerousMarkupOrScheme(combinedText)) {
      errors.push(`Message ${index} contains disallowed markup or URI scheme.`);
      return;
    }
    if (hasUnsafeExternalDomain(combinedText)) {
      errors.push(`Message ${index} contains a domain or IP not ending in .example.`);
      return;
    }

    const rawFlags = Array.isArray(obj.redFlags) ? obj.redFlags : [];
    const cleanedFlags: RedFlag[] = [];

    if (isScam) {
      for (const rawFlag of rawFlags.slice(0, 6)) {
        if (!rawFlag || typeof rawFlag !== 'object' || Array.isArray(rawFlag)) continue;
        const rf = rawFlag as Record<string, unknown>;
        const quote = typeof rf.quote === 'string' ? stripInvisibleAndControl(rf.quote) : '';
        const type = rf.type;
        const explanation =
          typeof rf.explanation === 'string' ? stripInvisibleAndControl(rf.explanation) : '';

        if (!quote || quote.length < 3 || quote.length > 260) continue;
        if (typeof type !== 'string' || !VALID_FLAG_TYPES.has(type as RedFlagType)) continue;
        if (!explanation || explanation.length < 8 || explanation.length > 280) continue;
        if (hasDangerousMarkupOrScheme(quote) || hasDangerousMarkupOrScheme(explanation)) continue;
        if (hasUnsafeExternalDomain(explanation)) continue;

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
      .filter((item): item is string => typeof item === 'string')
      .map((item) => stripInvisibleAndControl(item))
      .filter(
        (item) =>
          item.length >= 8 &&
          item.length <= 240 &&
          !hasDangerousMarkupOrScheme(item) &&
          !hasUnsafeExternalDomain(item)
      )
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

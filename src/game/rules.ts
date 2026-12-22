import type {
  AnswerRecord,
  BeltRank,
  DojoMessage,
  MessageSegment,
  RedFlagType,
  RoundReport,
  WeaknessProfile,
} from './types';

export const VERDICT_POINTS = 100;
export const FLAG_FOUND_POINTS = 40;
export const WRONG_CLICK_PENALTY = 15;
export const ROUND_MESSAGE_COUNT = 8;

export const ALL_RED_FLAG_TYPES: RedFlagType[] = [
  'urgency',
  'fake_link',
  'impersonation',
  'money_or_codes',
  'too_good_to_be_true',
  'unusual_sender',
];

export const RED_FLAG_LABELS: Record<RedFlagType, string> = {
  urgency: 'Urgency',
  fake_link: 'Fake link',
  impersonation: 'Impersonation',
  money_or_codes: 'Money or codes',
  too_good_to_be_true: 'Too good to be true',
  unusual_sender: 'Unusual sender',
};

export const RED_FLAG_TIPS: Record<RedFlagType, string> = {
  urgency:
    'Pause when a message sets a tight deadline. Real organizations give you time to check through your normal app or website.',
  fake_link:
    'Read the full domain before the first slash. Scammers put familiar words inside lookalike addresses or shortened links.',
  impersonation:
    'Do not trust a display name or logo alone. Open a saved bookmark or call the official number on your card or bill.',
  money_or_codes:
    'Never share one-time passcodes, gift cards, or wire transfers from an unexpected message, even if the sender sounds calm.',
  too_good_to_be_true:
    'Unexpected refunds, prizes, or easy pay usually hide a catch. Verify directly with the company before replying.',
  unusual_sender:
    'Check the exact email address or handle beside the name. Small spelling swaps or free webmail accounts signal trouble.',
};

export const BELT_RANKS: BeltRank[] = [
  {
    id: 'white',
    name: 'White belt',
    color: '#DDE5EE',
    textColor: '#121820',
    borderColor: '#90A0B5',
    minScore: 0,
    maxScore: 199,
    tagline: 'Learning what to check first.',
  },
  {
    id: 'yellow',
    name: 'Yellow belt',
    color: '#D8A82A',
    textColor: '#121820',
    borderColor: '#9E7816',
    minScore: 200,
    maxScore: 399,
    tagline: 'Spotting the loud warning signs.',
  },
  {
    id: 'green',
    name: 'Green belt',
    color: '#34945F',
    textColor: '#FFFFFF',
    borderColor: '#216941',
    minScore: 400,
    maxScore: 599,
    tagline: 'Slowing down before clicking.',
  },
  {
    id: 'blue',
    name: 'Blue belt',
    color: '#3B78BD',
    textColor: '#FFFFFF',
    borderColor: '#265387',
    minScore: 600,
    maxScore: 779,
    tagline: 'Catching quiet social engineering.',
  },
  {
    id: 'brown',
    name: 'Brown belt',
    color: '#9C6843',
    textColor: '#FFFFFF',
    borderColor: '#6E462B',
    minScore: 780,
    maxScore: 939,
    tagline: 'Reading sender details carefully.',
  },
  {
    id: 'black',
    name: 'Black belt',
    color: '#0D1117',
    textColor: '#E8EEF5',
    borderColor: '#7A8BA1',
    minScore: 940,
    maxScore: null,
    tagline: 'Steady judgment under pressure.',
  },
];

export function createEmptyWeaknessProfile(): WeaknessProfile {
  return {
    urgency: { type: 'urgency', seen: 0, found: 0, missed: 0, falsePositives: 0, missStreak: 0 },
    fake_link: { type: 'fake_link', seen: 0, found: 0, missed: 0, falsePositives: 0, missStreak: 0 },
    impersonation: { type: 'impersonation', seen: 0, found: 0, missed: 0, falsePositives: 0, missStreak: 0 },
    money_or_codes: { type: 'money_or_codes', seen: 0, found: 0, missed: 0, falsePositives: 0, missStreak: 0 },
    too_good_to_be_true: {
      type: 'too_good_to_be_true',
      seen: 0,
      found: 0,
      missed: 0,
      falsePositives: 0,
      missStreak: 0,
    },
    unusual_sender: { type: 'unusual_sender', seen: 0, found: 0, missed: 0, falsePositives: 0, missStreak: 0 },
  };
}

export function getBeltForScore(score: number): { belt: BeltRank; nextBelt: BeltRank | null; progress: number } {
  const safeScore = Math.max(0, Math.round(score));
  let beltIndex = 0;
  for (let i = 0; i < BELT_RANKS.length; i += 1) {
    if (safeScore >= BELT_RANKS[i].minScore) {
      beltIndex = i;
    }
  }
  const belt = BELT_RANKS[beltIndex];
  const nextBelt = beltIndex < BELT_RANKS.length - 1 ? BELT_RANKS[beltIndex + 1] : null;
  if (!nextBelt) {
    return { belt, nextBelt: null, progress: 1 };
  }
  const span = Math.max(1, nextBelt.minScore - belt.minScore);
  const progress = Math.min(1, Math.max(0, (safeScore - belt.minScore) / span));
  return { belt, nextBelt, progress };
}

const URL_OR_EMAIL_PATTERN =
  /(https?:\/\/[^\s,)]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|(?:[a-zA-Z0-9-]+\.)+example(?:\/[^\s,)]*)?)/;

export function looksLikeLinkOrAddress(text: string): boolean {
  return URL_OR_EMAIL_PATTERN.test(text);
}

/**
 * Splits a non-flagged span of text into comfortable clickable chunks so users
 * can tap/tab through phrases or intact URLs/emails instead of single letters.
 */
function splitPlainTextIntoChunks(text: string): string[] {
  if (!text) return [];
  const results: string[] = [];
  // Keep URLs/emails intact first
  const urlSplitRegex =
    /(https?:\/\/[^\s,)]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|(?:[a-zA-Z0-9-]+\.)+example(?:\/[^\s,)]*)?)/g;
  const parts = text.split(urlSplitRegex);

  for (const part of parts) {
    if (!part) continue;
    if (urlSplitRegex.test(part)) {
      urlSplitRegex.lastIndex = 0;
      results.push(part);
      continue;
    }
    urlSplitRegex.lastIndex = 0;
    // Preserve pure whitespace runs as non-clickable separators
    const lineParts = part.split(/(\n+)/);
    for (const line of lineParts) {
      if (!line) continue;
      if (/^\n+$/.test(line)) {
        results.push(line);
        continue;
      }
      // Split into sentence/clause-friendly chunks of ~3-6 words
      const tokens = line.split(/(\s+)/);
      let buffer = '';
      let wordCount = 0;
      for (const token of tokens) {
        if (!token) continue;
        if (/^\s+$/.test(token)) {
          if (wordCount >= 4 || buffer.endsWith('.') || buffer.endsWith('?') || buffer.endsWith('!')) {
            if (buffer) {
              results.push(buffer);
              buffer = '';
              wordCount = 0;
            }
            results.push(token);
          } else if (buffer) {
            buffer += token;
          } else {
            results.push(token);
          }
          continue;
        }
        buffer += token;
        wordCount += 1;
        if (/[.?!;]$/.test(token) && wordCount >= 2) {
          results.push(buffer);
          buffer = '';
          wordCount = 0;
        }
      }
      if (buffer) {
        results.push(buffer);
      }
    }
  }
  return results;
}

interface QuoteMatch {
  start: number;
  end: number;
  flagIndex: number;
}

function findQuoteMatches(text: string, message: DojoMessage): QuoteMatch[] {
  if (!text || !message.isScam || message.redFlags.length === 0) return [];
  const candidates: QuoteMatch[] = [];
  const lowerText = text.toLowerCase();

  message.redFlags.forEach((flag, flagIndex) => {
    const rawQuote = flag.quote.trim();
    if (!rawQuote) return;
    let idx = text.indexOf(rawQuote);
    if (idx === -1) {
      idx = lowerText.indexOf(rawQuote.toLowerCase());
    }
    if (idx !== -1) {
      candidates.push({ start: idx, end: idx + rawQuote.length, flagIndex });
    }
  });

  // Sort by earliest start, then longest match
  candidates.sort((a, b) => a.start - b.start || b.end - a.end);

  const nonOverlapping: QuoteMatch[] = [];
  let cursor = 0;
  for (const match of candidates) {
    if (match.start >= cursor) {
      nonOverlapping.push(match);
      cursor = match.end;
    }
  }
  return nonOverlapping;
}

export function tokenizeField(
  field: 'sender' | 'subject' | 'body',
  text: string,
  message: DojoMessage
): MessageSegment[] {
  if (!text) return [];
  const matches = findQuoteMatches(text, message);
  const segments: MessageSegment[] = [];
  let cursor = 0;
  let counter = 0;

  const pushPlain = (slice: string) => {
    for (const chunk of splitPlainTextIntoChunks(slice)) {
      const isWhitespace = /^\s+$/.test(chunk);
      segments.push({
        id: `${message.id}-${field}-${counter}`,
        field,
        text: chunk,
        isWhitespace,
        flagIndex: null,
        looksLikeLink: !isWhitespace && looksLikeLinkOrAddress(chunk),
      });
      counter += 1;
    }
  };

  for (const match of matches) {
    if (match.start > cursor) {
      pushPlain(text.slice(cursor, match.start));
    }
    const quoteText = text.slice(match.start, match.end);
    segments.push({
      id: `${message.id}-${field}-${counter}`,
      field,
      text: quoteText,
      isWhitespace: false,
      flagIndex: match.flagIndex,
      looksLikeLink: looksLikeLinkOrAddress(quoteText),
    });
    counter += 1;
    cursor = match.end;
  }

  if (cursor < text.length) {
    pushPlain(text.slice(cursor));
  }

  return segments;
}

export function tokenizeMessage(message: DojoMessage): {
  senderSegments: MessageSegment[];
  subjectSegments: MessageSegment[];
  bodySegments: MessageSegment[];
  allSegments: MessageSegment[];
} {
  const senderSegments = tokenizeField('sender', message.sender, message);
  const subjectSegments = tokenizeField('subject', message.subject, message);
  const bodySegments = tokenizeField('body', message.body, message);
  return {
    senderSegments,
    subjectSegments,
    bodySegments,
    allSegments: [...senderSegments, ...subjectSegments, ...bodySegments],
  };
}

export function scoreAnswer(
  message: DojoMessage,
  playerVerdict: 'scam' | 'legit',
  selectedSegmentIds: string[]
): AnswerRecord {
  const { allSegments } = tokenizeMessage(message);
  const segmentById = new Map(allSegments.map((seg) => [seg.id, seg]));
  const uniqueSelectedIds = Array.from(new Set(selectedSegmentIds));

  const verdictCorrect =
    (message.isScam && playerVerdict === 'scam') || (!message.isScam && playerVerdict === 'legit');

  const foundFlagSet = new Set<number>();
  let wrongClickCount = 0;

  if (playerVerdict === 'scam') {
    for (const segId of uniqueSelectedIds) {
      const seg = segmentById.get(segId);
      if (!seg || seg.isWhitespace) continue;
      if (message.isScam && seg.flagIndex !== null) {
        foundFlagSet.add(seg.flagIndex);
      } else {
        wrongClickCount += 1;
      }
    }
  }

  const foundFlagIndices = Array.from(foundFlagSet).sort((a, b) => a - b);
  const missedFlagIndices: number[] = [];

  if (message.isScam) {
    message.redFlags.forEach((_, idx) => {
      if (!foundFlagSet.has(idx)) {
        missedFlagIndices.push(idx);
      }
    });
  }

  const verdictPts = verdictCorrect ? VERDICT_POINTS : 0;
  const flagPts = message.isScam && playerVerdict === 'scam' ? foundFlagIndices.length * FLAG_FOUND_POINTS : 0;
  const penaltyPts = wrongClickCount * WRONG_CLICK_PENALTY;
  const pointsDelta = verdictPts + flagPts - penaltyPts;

  return {
    messageId: message.id,
    message,
    playerVerdict,
    selectedSegmentIds: uniqueSelectedIds,
    verdictCorrect,
    foundFlagIndices,
    missedFlagIndices,
    wrongClickCount,
    pointsDelta,
  };
}

export function updateWeaknessProfile(profile: WeaknessProfile, record: AnswerRecord): WeaknessProfile {
  const next: WeaknessProfile = {
    urgency: { ...profile.urgency },
    fake_link: { ...profile.fake_link },
    impersonation: { ...profile.impersonation },
    money_or_codes: { ...profile.money_or_codes },
    too_good_to_be_true: { ...profile.too_good_to_be_true },
    unusual_sender: { ...profile.unusual_sender },
  };

  if (!record.message.isScam) {
    return next;
  }

  const foundSet = new Set(record.foundFlagIndices);
  record.message.redFlags.forEach((flag, idx) => {
    const stat = next[flag.type];
    stat.seen += 1;
    if (record.playerVerdict === 'scam' && foundSet.has(idx)) {
      stat.found += 1;
      stat.missStreak = 0;
    } else {
      stat.missed += 1;
      stat.missStreak += 1;
    }
  });

  return next;
}

export function getAdaptiveFocus(profile: WeaknessProfile, roundNumber: number): {
  focusTypes: RedFlagType[];
  subtletyLevel: 1 | 2 | 3;
} {
  const ranked = ALL_RED_FLAG_TYPES.map((type) => {
    const stat = profile[type];
    const missRate = stat.seen > 0 ? stat.missed / stat.seen : 0;
    const priority = missRate * 2 + stat.missStreak * 0.65 + (stat.missed > 0 ? 0.5 : 0);
    return { type, priority, seen: stat.seen, missed: stat.missed };
  }).sort((a, b) => b.priority - a.priority);

  const hasMisses = ranked.some((entry) => entry.missed > 0);
  const focusTypes = hasMisses
    ? ranked.filter((entry) => entry.missed > 0).slice(0, 3).map((entry) => entry.type)
    : [];

  const totalMissed = ranked.reduce((sum, entry) => sum + entry.missed, 0);
  const totalSeen = ranked.reduce((sum, entry) => sum + entry.seen, 0);
  const overallAccuracy = totalSeen > 0 ? (totalSeen - totalMissed) / totalSeen : 0.5;

  let subtletyLevel: 1 | 2 | 3 = 1;
  if (roundNumber >= 3 || (totalSeen >= 6 && overallAccuracy >= 0.72)) {
    subtletyLevel = 3;
  } else if (roundNumber >= 2 || totalSeen >= 3 || hasMisses) {
    subtletyLevel = 2;
  }

  return { focusTypes, subtletyLevel };
}

export function computeRoundTotalScore(records: AnswerRecord[]): number {
  const raw = records.reduce((sum, r) => {
    const delta = Number.isFinite(r.pointsDelta) ? r.pointsDelta : 0;
    return sum + Math.max(-500, Math.min(500, delta));
  }, 0);
  return Math.max(0, Math.min(10_000, Math.round(raw)));
}

export function computeStreaks(records: AnswerRecord[]): { currentStreak: number; bestStreak: number } {
  let running = 0;
  let best = 0;
  for (const record of records) {
    if (record.verdictCorrect) {
      running += 1;
      if (running > best) best = running;
    } else {
      running = 0;
    }
  }
  return { currentStreak: running, bestStreak: best };
}

export function buildRoundReport(records: AnswerRecord[]): RoundReport {
  const totalScore = computeRoundTotalScore(records);
  const { bestStreak } = computeStreaks(records);
  let maxPossibleScore = 0;
  let verdictsCorrect = 0;
  let flagsFound = 0;
  let flagsTotal = 0;
  let wrongClicks = 0;

  const perType = createEmptyWeaknessProfile();

  for (const record of records) {
    maxPossibleScore += VERDICT_POINTS;
    if (record.verdictCorrect) verdictsCorrect += 1;
    wrongClicks += record.wrongClickCount;

    if (record.message.isScam) {
      flagsTotal += record.message.redFlags.length;
      flagsFound += record.foundFlagIndices.length;
      maxPossibleScore += record.message.redFlags.length * FLAG_FOUND_POINTS;

      const foundSet = new Set(record.foundFlagIndices);
      record.message.redFlags.forEach((flag, idx) => {
        perType[flag.type].seen += 1;
        if (foundSet.has(idx)) {
          perType[flag.type].found += 1;
        } else {
          perType[flag.type].missed += 1;
        }
      });
    }
  }

  const totalMessages = records.length;
  const accuracyPercent = totalMessages > 0 ? Math.round((verdictsCorrect / totalMessages) * 100) : 0;
  const { belt: earnedBelt, nextBelt } = getBeltForScore(totalScore);

  const categoryStats = ALL_RED_FLAG_TYPES.map((type) => {
    const stat = perType[type];
    return {
      type: stat.type,
      label: RED_FLAG_LABELS[stat.type],
      rate: stat.seen > 0 ? stat.found / stat.seen : 0,
      found: stat.found,
      missed: stat.missed,
      seen: stat.seen,
      tip: RED_FLAG_TIPS[stat.type],
    };
  });

  const seenTypes = categoryStats.filter((stat) => stat.seen > 0);

  const strongestTypes = seenTypes
    .filter((entry) => entry.rate >= 0.5 && entry.found > 0)
    .sort((a, b) => b.rate - a.rate || b.found - a.found)
    .slice(0, 3)
    .map(({ type, label, rate, found, seen }) => ({ type, label, rate, found, seen }));

  const weakestTypes = seenTypes
    .filter((entry) => entry.missed > 0)
    .sort((a, b) => a.rate - b.rate || b.missed - a.missed)
    .slice(0, 3)
    .map(({ type, label, rate, missed, seen, tip }) => ({ type, label, rate, missed, seen, tip }));

  return {
    totalScore,
    maxPossibleScore,
    accuracyPercent,
    verdictsCorrect,
    totalMessages,
    flagsFound,
    flagsTotal,
    wrongClicks,
    bestStreak,
    earnedBelt,
    nextBelt,
    categoryStats,
    strongestTypes,
    weakestTypes,
  };
}

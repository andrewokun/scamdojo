export type MessageChannel = 'text' | 'email' | 'dm';

export type RedFlagType =
  | 'urgency'
  | 'fake_link'
  | 'impersonation'
  | 'money_or_codes'
  | 'too_good_to_be_true'
  | 'unusual_sender';

export interface RedFlag {
  quote: string;
  type: RedFlagType;
  explanation: string;
}

export interface DojoMessage {
  id: string;
  channel: MessageChannel;
  sender: string;
  subject: string;
  body: string;
  isScam: boolean;
  redFlags: RedFlag[];
  trustSignals: string[];
  difficultyLevel: 1 | 2 | 3;
  source: 'ai' | 'sample';
}

export interface MessageSegment {
  id: string;
  field: 'sender' | 'subject' | 'body';
  text: string;
  isWhitespace: boolean;
  /** Index into message.redFlags if this segment belongs to a real red flag */
  flagIndex: number | null;
  /** True if this segment resembles a URL or email domain so we visually style it as unclickable */
  looksLikeLink: boolean;
}

export interface RedFlagTypeStat {
  type: RedFlagType;
  seen: number;
  found: number;
  missed: number;
  falsePositives: number;
  missStreak: number;
}

export type WeaknessProfile = Record<RedFlagType, RedFlagTypeStat>;

export interface AnswerRecord {
  messageId: string;
  message: DojoMessage;
  playerVerdict: 'scam' | 'legit';
  selectedSegmentIds: string[];
  verdictCorrect: boolean;
  foundFlagIndices: number[];
  missedFlagIndices: number[];
  wrongClickCount: number;
  pointsDelta: number;
}

export interface BeltRank {
  id: 'white' | 'yellow' | 'green' | 'blue' | 'brown' | 'black';
  name: string;
  color: string;
  textColor: string;
  borderColor: string;
  minScore: number;
  maxScore: number | null;
  tagline: string;
}

export interface RoundReport {
  totalScore: number;
  maxPossibleScore: number;
  accuracyPercent: number;
  verdictsCorrect: number;
  totalMessages: number;
  flagsFound: number;
  flagsTotal: number;
  wrongClicks: number;
  bestStreak: number;
  earnedBelt: BeltRank;
  nextBelt: BeltRank | null;
  categoryStats: Array<{
    type: RedFlagType;
    label: string;
    rate: number;
    found: number;
    missed: number;
    seen: number;
    tip: string;
  }>;
  strongestTypes: Array<{
    type: RedFlagType;
    label: string;
    rate: number;
    found: number;
    seen: number;
  }>;
  weakestTypes: Array<{
    type: RedFlagType;
    label: string;
    rate: number;
    missed: number;
    seen: number;
    tip: string;
  }>;
}

export type GameScreen = 'home' | 'playing' | 'gameover';

export type RoundPhase = 'choose' | 'highlight' | 'feedback';

export interface RoundResponse {
  messages: DojoMessage[];
  usedFallback: boolean;
  fallbackReason?: string;
}

export interface RoundRequestPayload {
  roundNumber: number;
  focusTypes: RedFlagType[];
  subtletyLevel: 1 | 2 | 3;
  count?: number;
}

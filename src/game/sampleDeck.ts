import type { DojoMessage, RedFlagType } from './types';
import { SAMPLE_MESSAGES, pickSampleMessages } from '../server/sampleMessages';

/**
 * Deterministic balanced 8-message opening deck so the round workspace renders
 * immediately above the fold without waiting for a network request.
 * Mixes 4 scams and 4 legitimate messages across SMS, email, and DM.
 */
const INITIAL_FIXTURE_IDS = [
  'sample-1',  // email, scam (urgency, fake_link, unusual_sender)
  'sample-2',  // email, legit
  'sample-3',  // text, scam (impersonation, money_or_codes, urgency)
  'sample-6',  // dm, scam (unusual_sender, money_or_codes, impersonation)
  'sample-5',  // text, legit
  'sample-4',  // dm, scam (too_good_to_be_true, unusual_sender, fake_link)
  'sample-7',  // email, legit
  'sample-12', // email, legit
] as const;

export function getInitialFixtureRound(): DojoMessage[] {
  const byId = new Map(SAMPLE_MESSAGES.map((m) => [m.id, m]));
  return INITIAL_FIXTURE_IDS.map((id) => byId.get(id)).filter((m): m is DojoMessage => Boolean(m));
}

export function pickLocalAdaptiveRound(
  count: number,
  focusTypes: RedFlagType[],
  subtletyLevel: 1 | 2 | 3,
  excludeIds: string[] = []
): DojoMessage[] {
  return pickSampleMessages(count, focusTypes, subtletyLevel, excludeIds);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoundReport,
  createEmptyWeaknessProfile,
  getAdaptiveFocus,
  getBeltForScore,
  scoreAnswer,
  tokenizeMessage,
  updateWeaknessProfile,
  VERDICT_POINTS,
  FLAG_FOUND_POINTS,
  WRONG_CLICK_PENALTY,
} from './rules';
import type { DojoMessage } from './types';

const sampleScam: DojoMessage = {
  id: 'm1',
  channel: 'email',
  sender: 'Alert Desk <alerts@bank-check.example>',
  subject: 'Action needed today',
  body: 'Your account closes in 2 hours. Sign in at https://bank-check.example/login to keep access.',
  isScam: true,
  redFlags: [
    {
      quote: 'alerts@bank-check.example',
      type: 'unusual_sender',
      explanation: 'The domain does not match a real bank address.',
    },
    {
      quote: 'closes in 2 hours',
      type: 'urgency',
      explanation: 'Tight deadlines pressure you into skipping verification.',
    },
    {
      quote: 'https://bank-check.example/login',
      type: 'fake_link',
      explanation: 'The login link goes to an unrelated lookalike domain.',
    },
  ],
  trustSignals: [],
  difficultyLevel: 1,
  source: 'sample',
};

const sampleLegit: DojoMessage = {
  id: 'm2',
  channel: 'text',
  sender: 'Oak Dental <+1-555-0142>',
  subject: '',
  body: 'Your cleaning is Tuesday at 10 AM. Call 555-0142 to move it.',
  isScam: false,
  redFlags: [],
  trustSignals: ['Normal appointment reminder with no links or fee demands.'],
  difficultyLevel: 1,
  source: 'sample',
};

test('tokenizeMessage isolates exact red flag quotes cleanly', () => {
  const tokens = tokenizeMessage(sampleScam);
  const flaggedSegments = tokens.allSegments.filter((seg) => seg.flagIndex !== null);
  assert.equal(flaggedSegments.length, 3);
  assert.equal(flaggedSegments[0].text, 'alerts@bank-check.example');
  assert.equal(flaggedSegments[1].text, 'closes in 2 hours');
  assert.equal(flaggedSegments[2].text, 'https://bank-check.example/login');
});

test('scoreAnswer awards verdict and found flags while penalizing wrong clicks', () => {
  const tokens = tokenizeMessage(sampleScam);
  const flagSegs = tokens.allSegments.filter((seg) => seg.flagIndex !== null);
  const wrongSeg = tokens.bodySegments.find((seg) => seg.flagIndex === null && !seg.isWhitespace);
  assert.ok(wrongSeg, 'Expected a non-flag body segment');

  const record = scoreAnswer(sampleScam, 'scam', [flagSegs[0].id, flagSegs[2].id, wrongSeg.id]);
  assert.equal(record.verdictCorrect, true);
  assert.deepEqual(record.foundFlagIndices, [0, 2]);
  assert.deepEqual(record.missedFlagIndices, [1]);
  assert.equal(record.wrongClickCount, 1);
  assert.equal(
    record.pointsDelta,
    VERDICT_POINTS + 2 * FLAG_FOUND_POINTS - WRONG_CLICK_PENALTY
  );
});

test('scoreAnswer handles legit messages accurately', () => {
  const correctLegit = scoreAnswer(sampleLegit, 'legit', []);
  assert.equal(correctLegit.verdictCorrect, true);
  assert.equal(correctLegit.pointsDelta, VERDICT_POINTS);

  const wrongLegit = scoreAnswer(sampleLegit, 'scam', []);
  assert.equal(wrongLegit.verdictCorrect, false);
  assert.equal(wrongLegit.pointsDelta, 0);
});

test('getBeltForScore progresses through belts cleanly', () => {
  assert.equal(getBeltForScore(0).belt.id, 'white');
  assert.equal(getBeltForScore(210).belt.id, 'yellow');
  assert.equal(getBeltForScore(450).belt.id, 'green');
  assert.equal(getBeltForScore(650).belt.id, 'blue');
  assert.equal(getBeltForScore(820).belt.id, 'brown');
  assert.equal(getBeltForScore(980).belt.id, 'black');
  assert.equal(getBeltForScore(980).nextBelt, null);
});

test('adaptive difficulty targets missed red flag types and generates report tips', () => {
  const tokens = tokenizeMessage(sampleScam);
  const flagSegs = tokens.allSegments.filter((seg) => seg.flagIndex !== null);
  const rec = scoreAnswer(sampleScam, 'scam', [flagSegs[0].id]); // only found unusual_sender, missed urgency & fake_link

  let profile = createEmptyWeaknessProfile();
  profile = updateWeaknessProfile(profile, rec);

  const focus = getAdaptiveFocus(profile, 1);
  assert.ok(focus.focusTypes.includes('urgency'));
  assert.ok(focus.focusTypes.includes('fake_link'));
  assert.equal(focus.subtletyLevel, 2);

  const report = buildRoundReport([rec]);
  assert.equal(report.flagsFound, 1);
  assert.equal(report.flagsTotal, 3);
  assert.equal(report.bestStreak, 1);
  assert.equal(report.categoryStats.length, 6);
  assert.ok(report.strongestTypes.some((s) => s.type === 'unusual_sender'));
  assert.ok(report.weakestTypes.some((w) => w.type === 'urgency' && w.tip.length > 10));
});

test('computeStreaks tracks current and best consecutive correct verdicts', async () => {
  const { computeStreaks } = await import('./rules');
  const right = scoreAnswer(sampleLegit, 'legit', []);
  const wrong = scoreAnswer(sampleLegit, 'scam', []);
  assert.deepEqual(computeStreaks([]), { currentStreak: 0, bestStreak: 0 });
  assert.deepEqual(computeStreaks([right, right, wrong, right]), { currentStreak: 1, bestStreak: 2 });
  assert.deepEqual(computeStreaks([right, right, right]), { currentStreak: 3, bestStreak: 3 });
});

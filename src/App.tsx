import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnswerRecord,
  DojoMessage,
  GameScreen,
  MessageChannel,
  RoundPhase,
  RoundReport as RoundReportData,
  RoundResponse,
  WeaknessProfile,
} from './game/types';
import {
  ROUND_MESSAGE_COUNT,
  buildRoundReport,
  computeRoundTotalScore,
  computeStreaks,
  createEmptyWeaknessProfile,
  getAdaptiveFocus,
  getBeltForScore,
  scoreAnswer,
  tokenizeMessage,
  updateWeaknessProfile,
} from './game/rules';
import { getInitialFixtureRound, pickLocalAdaptiveRound } from './game/sampleDeck';
import { dojoAudio } from './game/sound';
import { HomeScreen } from './components/HomeScreen';
import { WorkspaceHeader } from './components/WorkspaceHeader';
import { MessageInspector } from './components/MessageInspector';
import { VerdictPanel } from './components/VerdictPanel';
import { RoundReport } from './components/RoundReport';

const BATCH_SIZE = 4;
const AI_UNAVAILABLE_NOTICE =
  'AI Is Unavailable at this time. Now using an existing set of questions.';

type ChannelFilter = 'all' | MessageChannel;

interface InlineNotice {
  kind: 'info' | 'warning';
  text: string;
}

class RateLimitError extends Error {
  public readonly retryAfterSec: number;
  constructor(message: string, retryAfterSec: number) {
    super(message);
    this.retryAfterSec = retryAfterSec;
  }
}

interface SessionNonce {
  nonce: string;
  expiresAt: number;
}

// Strictly in-memory session nonce cache (never persisted to localStorage or sessionStorage)
let cachedSessionNonce: SessionNonce | null = null;
let inFlightNonceRequest: Promise<string> | null = null;

async function ensureSessionNonce(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedSessionNonce && cachedSessionNonce.expiresAt - Date.now() > 30_000) {
    return cachedSessionNonce.nonce;
  }

  if (forceRefresh) {
    cachedSessionNonce = null;
  }

  if (!inFlightNonceRequest) {
    inFlightNonceRequest = (async () => {
      const res = await fetch('/api/session', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error('Could not establish round session.');
      }
      const data = (await res.json()) as { nonce?: unknown; expiresAt?: unknown };
      if (
        typeof data.nonce !== 'string' ||
        data.nonce.length < 24 ||
        typeof data.expiresAt !== 'number' ||
        !Number.isFinite(data.expiresAt)
      ) {
        throw new Error('Invalid session token received.');
      }
      cachedSessionNonce = { nonce: data.nonce, expiresAt: data.expiresAt };
      return data.nonce;
    })().finally(() => {
      inFlightNonceRequest = null;
    });
  }

  return inFlightNonceRequest;
}

function parseRetryAfterSeconds(response: Response, payloadSec?: unknown): number {
  if (typeof payloadSec === 'number' && Number.isFinite(payloadSec) && payloadSec > 0) {
    return Math.min(120, Math.ceil(payloadSec));
  }
  const headerVal = response.headers.get('Retry-After');
  if (headerVal) {
    const parsed = Number(headerVal);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(120, Math.ceil(parsed));
    }
  }
  return 30;
}

async function fetchRoundBatch(
  count: number,
  roundNumber: number,
  profile: WeaknessProfile,
  excludeIds: string[],
  retriedNonce = false
): Promise<RoundResponse> {
  const { focusTypes, subtletyLevel } = getAdaptiveFocus(profile, roundNumber);
  const nonce = await ensureSessionNonce(retriedNonce);
  const response = await fetch('/api/round', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Dojo-Nonce': nonce,
    },
    body: JSON.stringify({
      count,
      roundNumber,
      focusTypes,
      subtletyLevel,
      excludeIds,
    }),
  });

  if (response.status === 403 && !retriedNonce) {
    return fetchRoundBatch(count, roundNumber, profile, excludeIds, true);
  }

  if (response.status === 429) {
    let payloadRetrySec: unknown;
    let message = 'Too many requests right now.';
    try {
      const payload = (await response.json()) as { error?: string; retryAfterSec?: number };
      payloadRetrySec = payload.retryAfterSec;
      if (typeof payload.error === 'string' && payload.error.trim()) {
        message = payload.error;
      }
    } catch {
      // Keep default copy
    }
    throw new RateLimitError(message, parseRetryAfterSeconds(response, payloadRetrySec));
  }

  if (!response.ok) {
    throw new Error('Could not generate messages right now.');
  }

  return (await response.json()) as RoundResponse;
}

export default function App() {
  const [screen, setScreen] = useState<GameScreen>('home');
  const [phase, setPhase] = useState<RoundPhase>('choose');
  const [roundNumber, setRoundNumber] = useState(1);
  const [messages, setMessages] = useState<DojoMessage[]>(() => getInitialFixtureRound());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [records, setRecords] = useState<AnswerRecord[]>([]);
  const [selectedSegmentIds, setSelectedSegmentIds] = useState<Set<string>>(new Set());
  const [lastRecord, setLastRecord] = useState<AnswerRecord | null>(null);
  const [report, setReport] = useState<RoundReportData | null>(null);
  const [weaknessProfile, setWeaknessProfile] = useState<WeaknessProfile>(() =>
    createEmptyWeaknessProfile()
  );
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [usedFallback, setUsedFallback] = useState(true);
  const [notice, setNotice] = useState<InlineNotice | null>({
    kind: 'info',
    text: 'Practicing with built-in sample messages. Select New AI round for freshly generated messages.',
  });
  const [rateLimitUntil, setRateLimitUntil] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [muted, setMuted] = useState(false);

  const secondHalfPromiseRef = useRef<Promise<RoundResponse> | null>(null);
  const secondHalfRequestedRef = useRef(false);

  // Sync body state attribute
  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  // Real countdown timer for HTTP 429 rate limits
  useEffect(() => {
    if (rateLimitUntil <= Date.now()) {
      setCooldownSec(0);
      return;
    }
    const update = () => {
      const remaining = Math.max(0, Math.ceil((rateLimitUntil - Date.now()) / 1000));
      setCooldownSec(remaining);
      if (remaining === 0) {
        setRateLimitUntil(0);
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [rateLimitUntil]);

  const currentMessage = messages[currentIndex] ?? null;
  const tokenized = useMemo(
    () => (currentMessage ? tokenizeMessage(currentMessage) : null),
    [currentMessage]
  );

  const roundScore = useMemo(() => computeRoundTotalScore(records), [records]);
  const { currentStreak } = useMemo(() => computeStreaks(records), [records]);
  const { belt: currentBelt } = useMemo(() => getBeltForScore(roundScore), [roundScore]);

  const recordByMessageId = useMemo(
    () => new Map(records.map((r) => [r.messageId, r])),
    [records]
  );

  const channelCounts = useMemo(() => {
    return {
      all: messages.length,
      text: messages.filter((m) => m.channel === 'text').length,
      email: messages.filter((m) => m.channel === 'email').length,
      dm: messages.filter((m) => m.channel === 'dm').length,
    };
  }, [messages]);

  const findNextUnansweredIndex = useCallback(
    (
      list: DojoMessage[],
      answeredIds: Set<string>,
      filter: ChannelFilter,
      afterIndex = -1
    ): number => {
      const matchesFilter = (m: DojoMessage) => filter === 'all' || m.channel === filter;

      for (let i = afterIndex + 1; i < list.length; i += 1) {
        if (!answeredIds.has(list[i].id) && matchesFilter(list[i])) return i;
      }
      for (let i = 0; i <= afterIndex && i < list.length; i += 1) {
        if (!answeredIds.has(list[i].id) && matchesFilter(list[i])) return i;
      }
      // If all matching messages are answered, fall back to any unanswered message
      if (filter !== 'all') {
        for (let i = 0; i < list.length; i += 1) {
          if (!answeredIds.has(list[i].id)) return i;
        }
      }
      return -1;
    },
    []
  );

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      dojoAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleSelectChannel = useCallback(
    (nextFilter: ChannelFilter) => {
      setChannelFilter(nextFilter);
      if (screen !== 'playing') return;

      const answeredIds = new Set(records.map((r) => r.messageId));
      const matchingCurrent =
        currentMessage && (nextFilter === 'all' || currentMessage.channel === nextFilter);
      if (matchingCurrent && phase !== 'feedback') return;

      // Prefer an unanswered message of that channel; otherwise show the first matching message in review mode
      let targetIdx = messages.findIndex(
        (m) => !answeredIds.has(m.id) && (nextFilter === 'all' || m.channel === nextFilter)
      );
      if (targetIdx === -1) {
        targetIdx = messages.findIndex(
          (m) => nextFilter === 'all' || m.channel === nextFilter
        );
      }
      if (targetIdx !== -1 && targetIdx !== currentIndex) {
        const targetRecord = recordByMessageId.get(messages[targetIdx].id) ?? null;
        setCurrentIndex(targetIdx);
        setSelectedSegmentIds(new Set(targetRecord?.selectedSegmentIds ?? []));
        setLastRecord(targetRecord);
        setPhase(targetRecord ? 'feedback' : 'choose');
      }
    },
    [screen, records, currentMessage, phase, messages, currentIndex, recordByMessageId]
  );

  const startLocalPracticeRound = useCallback(
    (nextRoundNum: number, profileSnapshot: WeaknessProfile) => {
      const { focusTypes, subtletyLevel } = getAdaptiveFocus(profileSnapshot, nextRoundNum);
      const excludeIds = messages.map((m) => m.id);
      const nextDeck =
        nextRoundNum === 1
          ? getInitialFixtureRound()
          : pickLocalAdaptiveRound(ROUND_MESSAGE_COUNT, focusTypes, subtletyLevel, excludeIds);

      setRoundNumber(nextRoundNum);
      setMessages(nextDeck);
      setCurrentIndex(0);
      setChannelFilter('all');
      setRecords([]);
      setSelectedSegmentIds(new Set());
      setLastRecord(null);
      setReport(null);
      setPhase('choose');
      setScreen('playing');
      setUsedFallback(true);
      setNotice({
        kind: 'info',
        text:
          nextRoundNum === 1
            ? 'Practicing with built-in sample messages. Select New AI round for freshly generated messages.'
            : 'Adaptive practice set loaded using your weakest categories.',
      });
      secondHalfPromiseRef.current = null;
      secondHalfRequestedRef.current = false;
    },
    [messages]
  );

  const startNewAiRound = useCallback(
    async (nextRoundNum: number, profileSnapshot: WeaknessProfile) => {
      if (isLoadingAi) return;
      if (rateLimitUntil > Date.now()) {
        const secs = Math.ceil((rateLimitUntil - Date.now()) / 1000);
        setNotice({
          kind: 'warning',
          text: `Rate limit active. Wait ${secs} seconds before requesting another generated round.`,
        });
        return;
      }

      setIsLoadingAi(true);
      setNotice({
        kind: 'info',
        text: 'Generating fresh messages and validating sender domains and quoted red flags.',
      });
      secondHalfPromiseRef.current = null;
      secondHalfRequestedRef.current = false;

      try {
        const data = await fetchRoundBatch(BATCH_SIZE, nextRoundNum, profileSnapshot, []);
        setRoundNumber(nextRoundNum);
        setMessages(data.messages);
        setCurrentIndex(0);
        setChannelFilter('all');
        setRecords([]);
        setSelectedSegmentIds(new Set());
        setLastRecord(null);
        setReport(null);
        setPhase('choose');
        setScreen('playing');

        if (data.usedFallback) {
          setUsedFallback(true);
          setNotice({
            kind: 'warning',
            text: data.fallbackReason ?? AI_UNAVAILABLE_NOTICE,
          });
        } else {
          setUsedFallback(false);
          setNotice(null);
        }
      } catch (err: unknown) {
        if (err instanceof RateLimitError) {
          setRateLimitUntil(Date.now() + err.retryAfterSec * 1000);
          setNotice({
            kind: 'warning',
            text: `Rate limit reached. Wait ${err.retryAfterSec} seconds before requesting another round. You can keep practicing with the current messages.`,
          });
        } else {
          // Gracefully load adaptive fixture round on unexpected fetch errors
          const { focusTypes, subtletyLevel } = getAdaptiveFocus(profileSnapshot, nextRoundNum);
          setRoundNumber(nextRoundNum);
          setMessages(pickLocalAdaptiveRound(ROUND_MESSAGE_COUNT, focusTypes, subtletyLevel, []));
          setCurrentIndex(0);
          setChannelFilter('all');
          setRecords([]);
          setSelectedSegmentIds(new Set());
          setLastRecord(null);
          setReport(null);
          setPhase('choose');
          setScreen('playing');
          setUsedFallback(true);
          setNotice({ kind: 'warning', text: AI_UNAVAILABLE_NOTICE });
        }
      } finally {
        setIsLoadingAi(false);
      }
    },
    [isLoadingAi, rateLimitUntil]
  );

  const maybePrefetchSecondHalf = useCallback(
    (updatedProfile: WeaknessProfile, existingMessages: DojoMessage[], activeRound: number) => {
      if (secondHalfRequestedRef.current || existingMessages.length >= ROUND_MESSAGE_COUNT) {
        return;
      }
      secondHalfRequestedRef.current = true;
      const excludeIds = existingMessages.map((m) => m.id);
      const promise = fetchRoundBatch(
        ROUND_MESSAGE_COUNT - existingMessages.length,
        activeRound,
        updatedProfile,
        excludeIds
      );
      secondHalfPromiseRef.current = promise;
      void promise
        .then((res) => {
          setMessages((prev) => {
            if (prev.length >= ROUND_MESSAGE_COUNT) return prev;
            const seen = new Set(prev.map((m) => m.id));
            const uniqueNext = res.messages.filter((m) => !seen.has(m.id));
            return [...prev, ...uniqueNext].slice(0, ROUND_MESSAGE_COUNT);
          });
          if (res.usedFallback) {
            setUsedFallback(true);
            setNotice({ kind: 'warning', text: res.fallbackReason ?? AI_UNAVAILABLE_NOTICE });
          }
        })
        .catch(() => {
          const { focusTypes, subtletyLevel } = getAdaptiveFocus(updatedProfile, activeRound);
          const localFill = pickLocalAdaptiveRound(
            ROUND_MESSAGE_COUNT - existingMessages.length,
            focusTypes,
            subtletyLevel,
            excludeIds
          );
          setMessages((prev) => [...prev, ...localFill].slice(0, ROUND_MESSAGE_COUNT));
          setUsedFallback(true);
          setNotice({ kind: 'warning', text: AI_UNAVAILABLE_NOTICE });
        });
    },
    []
  );

  const finalizeAnswer = useCallback(
    (verdict: 'scam' | 'legit', pickedIds: string[]) => {
      if (!currentMessage || recordByMessageId.has(currentMessage.id)) return;
      const record = scoreAnswer(currentMessage, verdict, pickedIds);
      const nextProfile = updateWeaknessProfile(weaknessProfile, record);
      const nextRecords = [...records, record];
      setRecords(nextRecords);
      setLastRecord(record);
      setWeaknessProfile(nextProfile);
      setPhase('feedback');

      dojoAudio.playStamp();
      if (record.verdictCorrect) {
        dojoAudio.playCorrect();
      } else {
        dojoAudio.playWrong();
      }

      if (nextRecords.length === BATCH_SIZE && messages.length < ROUND_MESSAGE_COUNT) {
        maybePrefetchSecondHalf(nextProfile, messages, roundNumber);
      }
    },
    [
      currentMessage,
      recordByMessageId,
      weaknessProfile,
      records,
      messages,
      roundNumber,
      maybePrefetchSecondHalf,
    ]
  );

  const handleChooseScam = useCallback(() => {
    if (phase !== 'choose') return;
    dojoAudio.playSelect();
    setSelectedSegmentIds(new Set());
    setPhase('highlight');
  }, [phase]);

  const handleChooseLegit = useCallback(() => {
    if (phase !== 'choose') return;
    dojoAudio.playSelect();
    finalizeAnswer('legit', []);
  }, [phase, finalizeAnswer]);

  const handleSwitchToLegit = useCallback(() => {
    if (phase !== 'highlight') return;
    dojoAudio.playSelect();
    setSelectedSegmentIds(new Set());
    finalizeAnswer('legit', []);
  }, [phase, finalizeAnswer]);

  const handleBackToChoose = useCallback(() => {
    if (phase !== 'highlight') return;
    setSelectedSegmentIds(new Set());
    setPhase('choose');
  }, [phase]);

  const handleToggleSegment = useCallback(
    (segmentId: string) => {
      if (phase !== 'highlight') return;
      dojoAudio.playSelect();
      setSelectedSegmentIds((prev) => {
        const next = new Set(prev);
        if (next.has(segmentId)) {
          next.delete(segmentId);
        } else {
          next.add(segmentId);
        }
        return next;
      });
    },
    [phase]
  );

  const handleSubmitScamHighlights = useCallback(() => {
    if (phase !== 'highlight') return;
    finalizeAnswer('scam', Array.from(selectedSegmentIds));
  }, [phase, finalizeAnswer, selectedSegmentIds]);

  const handleNextMessage = useCallback(async () => {
    const answeredIds = new Set(records.map((r) => r.messageId));

    if (records.length >= ROUND_MESSAGE_COUNT) {
      const builtReport = buildRoundReport(records);
      setReport(builtReport);
      setScreen('gameover');
      dojoAudio.playRoundComplete();
      return;
    }

    // If adaptive second half is still loading, wait briefly or fill locally
    if (messages.length <= records.length && messages.length < ROUND_MESSAGE_COUNT) {
      if (secondHalfPromiseRef.current) {
        try {
          const res = await secondHalfPromiseRef.current;
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            return [...prev, ...res.messages.filter((m) => !seen.has(m.id))].slice(
              0,
              ROUND_MESSAGE_COUNT
            );
          });
        } catch {
          // Local fill already handled inside prefetch catch
        }
      } else {
        const { focusTypes, subtletyLevel } = getAdaptiveFocus(weaknessProfile, roundNumber);
        const fill = pickLocalAdaptiveRound(
          ROUND_MESSAGE_COUNT - messages.length,
          focusTypes,
          subtletyLevel,
          messages.map((m) => m.id)
        );
        setMessages((prev) => [...prev, ...fill].slice(0, ROUND_MESSAGE_COUNT));
        setUsedFallback(true);
        setNotice({ kind: 'warning', text: AI_UNAVAILABLE_NOTICE });
      }
    }

    const nextIdx = findNextUnansweredIndex(messages, answeredIds, channelFilter, currentIndex);
    if (nextIdx === -1) {
      const builtReport = buildRoundReport(records);
      setReport(builtReport);
      setScreen('gameover');
      dojoAudio.playRoundComplete();
      return;
    }

    setCurrentIndex(nextIdx);
    setSelectedSegmentIds(new Set());
    setLastRecord(null);
    setPhase('choose');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [records, messages, weaknessProfile, roundNumber, findNextUnansweredIndex, channelFilter, currentIndex]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isControlFocused =
        target?.tagName === 'BUTTON' || target?.tagName === 'A' || target?.tagName === 'INPUT';
      const key = e.key.toLowerCase();

      if (screen === 'home') {
        return;
      }

      if (screen === 'gameover') {
        if (e.key === 'Enter' && !isControlFocused) {
          e.preventDefault();
          void startNewAiRound(roundNumber + 1, weaknessProfile);
        }
        return;
      }

      if (phase === 'choose') {
        if (key === 's') {
          e.preventDefault();
          handleChooseScam();
        } else if (key === 'l') {
          e.preventDefault();
          handleChooseLegit();
        }
      } else if (phase === 'highlight') {
        if (e.key === 'Escape') {
          e.preventDefault();
          handleBackToChoose();
        }
      } else if (phase === 'feedback' && e.key === 'Enter' && !isControlFocused) {
        e.preventDefault();
        void handleNextMessage();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screen,
    phase,
    roundNumber,
    weaknessProfile,
    startNewAiRound,
    handleChooseScam,
    handleChooseLegit,
    handleBackToChoose,
    handleNextMessage,
  ]);

  const channelTabs: Array<{ id: ChannelFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: channelCounts.all },
    { id: 'text', label: 'SMS', count: channelCounts.text },
    { id: 'email', label: 'Email', count: channelCounts.email },
    { id: 'dm', label: 'DM', count: channelCounts.dm },
  ];

  const isLastMessage = records.length >= ROUND_MESSAGE_COUNT;

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <WorkspaceHeader
        isHome={screen === 'home'}
        score={roundScore}
        streak={currentStreak}
        roundNumber={roundNumber}
        muted={muted}
        onToggleMute={handleToggleMute}
        onGoHome={() => setScreen('home')}
      />

      {screen === 'home' ? (
        <HomeScreen
          isLoadingAi={isLoadingAi}
          cooldownSec={cooldownSec}
          onStartSampleRound={() => startLocalPracticeRound(1, createEmptyWeaknessProfile())}
          onStartAiRound={() => void startNewAiRound(1, weaknessProfile)}
        />
      ) : screen === 'gameover' && report ? (
        <RoundReport
          report={report}
          records={records}
          roundNumber={roundNumber}
          usedFallback={usedFallback}
          onStartNextRound={() => void startNewAiRound(roundNumber + 1, weaknessProfile)}
          onStartFixtureRound={() => startLocalPracticeRound(roundNumber + 1, weaknessProfile)}
        />
      ) : (
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-4">
          {/* Compact workspace toolbar: channel switcher + progress + fresh AI round trigger */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter or jump by message channel"
              className="inline-flex items-center p-1 bg-surface-muted border border-line rounded-[var(--radius-control)] gap-0.5"
            >
              {channelTabs.map((tab) => {
                const active = channelFilter === tab.id;
                const disabled = tab.id !== 'all' && tab.count === 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    disabled={disabled}
                    onClick={() => handleSelectChannel(tab.id)}
                    className={[
                      'px-3 py-1.5 text-[0.875rem] font-medium rounded-[3px] transition-colors whitespace-nowrap shrink-0 tabular-nums',
                      active
                        ? 'bg-surface text-ink border border-line'
                        : 'text-ink-secondary hover:text-ink border border-transparent disabled:opacity-45 disabled:cursor-not-allowed',
                    ].join(' ')}
                  >
                    {tab.label}{' '}
                    <span className="text-ink-muted font-normal">{tab.count}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              {/* Mobile-only compact belt + streak readout */}
              <span className="sm:hidden text-[0.8125rem] text-ink-muted tabular-nums whitespace-nowrap">
                {currentBelt.name} / Streak <strong className="font-semibold text-ink">{currentStreak}</strong>
              </span>

              {/* 8-slot message progress bar */}
              <div className="flex items-center gap-2.5 text-[0.875rem] tabular-nums">
                <span className="text-ink-muted whitespace-nowrap">
                  Message{' '}
                  <strong className="font-semibold text-ink">
                    {Math.min(currentIndex + 1, ROUND_MESSAGE_COUNT)}
                  </strong>{' '}
                  of {ROUND_MESSAGE_COUNT}
                </span>
                <div
                  className="hidden sm:flex items-center gap-1"
                  aria-label={`${records.length} of ${ROUND_MESSAGE_COUNT} answered`}
                >
                  {Array.from({ length: ROUND_MESSAGE_COUNT }).map((_, slotIdx) => {
                    const msg = messages[slotIdx];
                    const rec = msg ? recordByMessageId.get(msg.id) : undefined;
                    const isCurrent = slotIdx === currentIndex && !rec;
                    const color = rec
                      ? rec.verdictCorrect
                        ? 'var(--color-safe)'
                        : 'var(--color-accent)'
                      : isCurrent
                        ? 'var(--color-ink)'
                        : 'var(--color-line)';
                    return (
                      <span
                        key={slotIdx}
                        aria-hidden="true"
                        className="w-3 h-1.5 rounded-[1px]"
                        style={{ backgroundColor: color }}
                      />
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={isLoadingAi || cooldownSec > 0}
                onClick={() => void startNewAiRound(roundNumber + (records.length > 0 ? 1 : 0), weaknessProfile)}
                className="min-h-[36px] px-3.5 py-1.5 text-[0.875rem] font-medium bg-surface border border-line rounded-[var(--radius-control)] text-ink hover:bg-surface-muted transition-colors whitespace-nowrap disabled:opacity-55 disabled:cursor-not-allowed tabular-nums"
              >
                {isLoadingAi
                  ? 'Loading round...'
                  : cooldownSec > 0
                    ? `Retry in ${cooldownSec}s`
                    : 'New AI round'}
              </button>
            </div>
          </div>

          {/* Understated inline resilience notice (rate limit, loading, or fallback fixture) */}
          {notice && (
            <div
              role={notice.kind === 'warning' ? 'alert' : 'status'}
              aria-live="polite"
              className={[
                'px-4 py-2.5 rounded-[var(--radius-control)] border text-[0.875rem] leading-snug',
                notice.kind === 'warning'
                  ? 'bg-notice-tint border-notice-line text-notice'
                  : 'bg-surface border-line text-ink-secondary',
              ].join(' ')}
            >
              {notice.text}
            </div>
          )}

          {/* Primary above-the-fold inspection workspace */}
          {currentMessage && tokenized && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
              <div className="lg:col-span-8 min-w-0">
                <h1 className="sr-only">
                  Scam Dojo inspection workspace, message {currentIndex + 1} of {ROUND_MESSAGE_COUNT}
                </h1>
                <MessageInspector
                  message={currentMessage}
                  senderSegments={tokenized.senderSegments}
                  subjectSegments={tokenized.subjectSegments}
                  bodySegments={tokenized.bodySegments}
                  phase={phase}
                  selectedSegmentIds={selectedSegmentIds}
                  lastRecord={lastRecord}
                  onToggleSegment={handleToggleSegment}
                />
              </div>

              <div className="lg:col-span-4 min-w-0 lg:sticky lg:top-6">
                <VerdictPanel
                  phase={phase}
                  selectedCount={selectedSegmentIds.size}
                  lastRecord={lastRecord}
                  isLastMessage={isLastMessage}
                  onChooseScam={handleChooseScam}
                  onChooseLegit={handleChooseLegit}
                  onCancelHighlight={handleSwitchToLegit}
                  onSubmitScamHighlights={handleSubmitScamHighlights}
                  onNextMessage={() => void handleNextMessage()}
                />
              </div>
            </div>
          )}
        </main>
      )}
    </div>
  );
}

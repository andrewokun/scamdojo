import { Check, X } from 'lucide-react';
import type { AnswerRecord, RoundPhase } from '../game/types';
import {
  FLAG_FOUND_POINTS,
  RED_FLAG_LABELS,
  VERDICT_POINTS,
  WRONG_CLICK_PENALTY,
} from '../game/rules';

interface VerdictPanelProps {
  phase: RoundPhase;
  selectedCount: number;
  lastRecord: AnswerRecord | null;
  isLastMessage: boolean;
  onChooseScam: () => void;
  onChooseLegit: () => void;
  onCancelHighlight: () => void;
  onSubmitScamHighlights: () => void;
  onNextMessage: () => void;
}

export function VerdictPanel({
  phase,
  selectedCount,
  lastRecord,
  isLastMessage,
  onChooseScam,
  onChooseLegit,
  onCancelHighlight,
  onSubmitScamHighlights,
  onNextMessage,
}: VerdictPanelProps) {
  if (phase === 'choose') {
    return (
      <section
        aria-label="Verdict controls"
        className="w-full bg-surface border border-line rounded-[var(--radius-panel)] p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-1.5">
          <h2 className="font-display text-[1.44rem] font-semibold text-ink leading-snug">
            Classify this message
          </h2>
          <p className="text-[0.9375rem] text-ink-secondary leading-relaxed">
            Inspect the sender domain, request, tone, and any links before choosing Scam or Legit.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
          <button
            type="button"
            onClick={onChooseScam}
            className="w-full min-h-[48px] px-4 py-3 bg-accent text-accent-ink font-semibold text-[1rem] rounded-[var(--radius-control)] hover:bg-accent-dark transition-colors flex items-center justify-between gap-2 whitespace-nowrap"
          >
            <span>Scam</span>
            <kbd className="font-mono text-[0.75rem] font-medium px-1.5 py-0.5 rounded-[2px] bg-white/15 text-accent-ink hidden sm:inline">
              S
            </kbd>
          </button>

          <button
            type="button"
            onClick={onChooseLegit}
            className="w-full min-h-[48px] px-4 py-3 bg-surface text-ink border border-line-strong font-semibold text-[1rem] rounded-[var(--radius-control)] hover:bg-surface-muted transition-colors flex items-center justify-between gap-2 whitespace-nowrap"
          >
            <span>Legit</span>
            <kbd className="font-mono text-[0.75rem] font-medium px-1.5 py-0.5 rounded-[2px] bg-surface-muted text-ink-secondary hidden sm:inline">
              L
            </kbd>
          </button>
        </div>

        <dl className="pt-4 border-t border-line space-y-1.5 text-[0.8125rem] tabular-nums">
          <div className="flex items-center justify-between">
            <dt className="text-ink-muted">Correct verdict</dt>
            <dd className="font-medium text-ink">+{VERDICT_POINTS} pts</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-ink-muted">Red flag identified</dt>
            <dd className="font-medium text-ink">+{FLAG_FOUND_POINTS} pts</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-ink-muted">False-positive click</dt>
            <dd className="font-medium text-ink">-{WRONG_CLICK_PENALTY} pts</dd>
          </div>
        </dl>
      </section>
    );
  }

  if (phase === 'highlight') {
    return (
      <section
        aria-label="Flag suspicious spans"
        className="w-full bg-surface border border-accent rounded-[var(--radius-panel)] p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-1.5">
          <h2 className="font-display text-[1.44rem] font-semibold text-ink leading-snug">
            Mark suspicious spans
          </h2>
          <p className="text-[0.9375rem] text-ink-secondary leading-relaxed">
            Click every sender address, phrase, or link you distrust, then submit your findings.
          </p>
        </div>

        <div className="py-2.5 border-y border-line flex items-center justify-between text-[0.9375rem] tabular-nums">
          <span className="text-ink-secondary">Selected spans</span>
          <strong className="font-semibold text-ink">{selectedCount}</strong>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onSubmitScamHighlights}
            className="w-full min-h-[48px] px-4 py-3 bg-ink text-canvas font-semibold text-[1rem] rounded-[var(--radius-control)] hover:bg-ink-secondary transition-colors whitespace-nowrap"
          >
            Submit findings
          </button>

          <button
            type="button"
            onClick={onCancelHighlight}
            className="w-full min-h-[44px] px-4 py-2 text-[0.9375rem] font-medium text-ink-secondary border border-line rounded-[var(--radius-control)] hover:bg-surface-muted transition-colors whitespace-nowrap"
          >
            Change verdict to Legit
          </button>
        </div>

        <p className="text-[0.8125rem] text-ink-muted leading-relaxed">
          Each wrong click deducts {WRONG_CLICK_PENALTY} pts. Only select specific clues that look suspicious.
        </p>
      </section>
    );
  }

  if (!lastRecord) return null;

  const { message, verdictCorrect, foundFlagIndices, missedFlagIndices, wrongClickCount, pointsDelta } =
    lastRecord;
  const foundSet = new Set(foundFlagIndices);
  const verdictPts = verdictCorrect ? VERDICT_POINTS : 0;
  const flagPts =
    message.isScam && lastRecord.playerVerdict === 'scam'
      ? foundFlagIndices.length * FLAG_FOUND_POINTS
      : 0;
  const penaltyPts = wrongClickCount * WRONG_CLICK_PENALTY;

  return (
    <section
      aria-label="Answer feedback"
      aria-live="polite"
      className="animate-verdict w-full bg-surface border border-line rounded-[var(--radius-panel)] p-5 sm:p-6 space-y-5"
    >
      <div className="space-y-1">
        <p className="text-[0.8125rem] font-medium text-ink-muted">
          Classification: <span className="text-ink">{message.isScam ? 'Scam' : 'Legitimate'}</span>
        </p>
        <h2
          className={[
            'font-display text-[1.44rem] font-semibold leading-tight',
            verdictCorrect ? 'text-safe' : 'text-accent-text',
          ].join(' ')}
        >
          {verdictCorrect ? 'Correct verdict' : 'Incorrect verdict'}
        </h2>
      </div>

      {/* Points ledger */}
      <dl className="py-3 border-y border-line space-y-1.5 text-[0.875rem] tabular-nums">
        <div className="flex items-center justify-between font-semibold">
          <dt className="text-ink">Points earned</dt>
          <dd className={pointsDelta >= 0 ? 'text-safe' : 'text-accent-text'}>
            {pointsDelta >= 0 ? `+${pointsDelta}` : pointsDelta} pts
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[0.8125rem] text-ink-muted">
          <span>Verdict +{verdictPts}</span>
          {message.isScam && <span>Flags +{flagPts}</span>}
          {wrongClickCount > 0 && <span>Wrong clicks -{penaltyPts}</span>}
        </div>
      </dl>

      {/* Flag explanations or trust signals */}
      {message.isScam ? (
        <div className="space-y-3">
          <h3 className="text-[0.9375rem] font-semibold text-ink">
            Red flags ({foundFlagIndices.length} of {message.redFlags.length} found)
          </h3>
          <ul className="divide-y divide-line">
            {message.redFlags.map((flag, idx) => {
              const found = foundSet.has(idx);
              return (
                <li key={`${flag.type}-${idx}`} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[0.8125rem]">
                    <span className="font-semibold text-ink">{RED_FLAG_LABELS[flag.type]}</span>
                    <span
                      className={[
                        'inline-flex items-center gap-1 font-medium',
                        found ? 'text-safe' : 'text-accent-text',
                      ].join(' ')}
                    >
                      {found ? (
                        <>
                          <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                          Found
                        </>
                      ) : (
                        <>
                          <X className="w-3.5 h-3.5" strokeWidth={2.2} />
                          Missed
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-[0.9rem] text-ink-secondary leading-[1.55]">
                    {flag.explanation}
                  </p>
                </li>
              );
            })}
          </ul>
          {missedFlagIndices.length > 0 && (
            <p className="text-[0.8125rem] text-ink-muted pt-1">
              Missed categories will appear more often and more subtly later in your practice.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <h3 className="text-[0.9375rem] font-semibold text-ink">Why this message is trustworthy</h3>
          <ul className="space-y-2.5">
            {message.trustSignals.map((signal, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-[0.9rem] text-ink-secondary leading-[1.55]"
              >
                <Check className="w-4 h-4 text-safe shrink-0 mt-0.5" strokeWidth={2.2} />
                <span>{signal}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button
        type="button"
        onClick={onNextMessage}
        className="w-full min-h-[48px] px-4 py-3 bg-ink text-canvas font-semibold text-[1rem] rounded-[var(--radius-control)] hover:bg-ink-secondary transition-colors flex items-center justify-between gap-2 whitespace-nowrap"
      >
        <span>{isLastMessage ? 'View round report' : 'Next message'}</span>
        <kbd className="font-mono text-[0.75rem] font-medium px-1.5 py-0.5 rounded-[2px] bg-canvas/15 text-canvas hidden sm:inline">
          Enter
        </kbd>
      </button>
    </section>
  );
}

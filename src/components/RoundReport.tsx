import { useState } from 'react';
import { ChevronDown, ChevronUp, Check, X } from 'lucide-react';
import type { AnswerRecord, RoundReport as RoundReportData } from '../game/types';
import { RED_FLAG_LABELS, getBeltForScore } from '../game/rules';
import { BeltTrack } from './BeltIndicator';

interface RoundReportProps {
  report: RoundReportData;
  records: AnswerRecord[];
  roundNumber: number;
  usedFallback: boolean;
  onStartNextRound: () => void;
  onStartFixtureRound: () => void;
}

export function RoundReport({
  report,
  records,
  roundNumber,
  usedFallback,
  onStartNextRound,
  onStartFixtureRound,
}: RoundReportProps) {
  const [showReview, setShowReview] = useState(false);
  const { belt, nextBelt, progress } = getBeltForScore(report.totalScore);

  return (
    <main className="w-full max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Summary Header + Belt Progression */}
      <section className="bg-surface border border-line rounded-[var(--radius-panel)] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[0.875rem] text-ink-muted tabular-nums">
              Round {roundNumber} summary
            </p>
            <h1 className="font-display text-[1.728rem] sm:text-[2.074rem] font-bold text-ink leading-tight">
              {report.earnedBelt.name}
            </h1>
            <p className="text-[1rem] text-ink-secondary">
              {report.earnedBelt.tagline}
              {report.nextBelt && (
                <>
                  {' '}
                  {report.nextBelt.minScore - report.totalScore} more points in a round reaches{' '}
                  {report.nextBelt.name}.
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onStartNextRound}
              className="min-h-[44px] px-5 py-2.5 bg-ink text-canvas font-semibold text-[0.9375rem] rounded-[var(--radius-control)] hover:bg-ink-secondary transition-colors whitespace-nowrap"
            >
              Start next round
            </button>
            <button
              type="button"
              onClick={onStartFixtureRound}
              className="min-h-[44px] px-4 py-2.5 border border-line bg-surface text-ink font-medium text-[0.9375rem] rounded-[var(--radius-control)] hover:bg-surface-muted transition-colors whitespace-nowrap"
            >
              Practice set
            </button>
          </div>
        </div>

        <div className="pt-5 border-t border-line">
          <BeltTrack currentBelt={belt} nextBelt={nextBelt} progress={progress} />
        </div>
      </section>

      {/* Numeric summary strip (hairline grid, no redundant nested cards) */}
      <section
        aria-label="Round metrics"
        className="bg-surface border border-line rounded-[var(--radius-panel)] grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-line"
      >
        <div className="p-4 sm:p-5">
          <p className="text-[0.8125rem] text-ink-muted">Score</p>
          <p className="font-display text-[1.728rem] font-semibold text-ink tabular-nums mt-0.5">
            {report.totalScore}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-[0.8125rem] text-ink-muted">Verdicts right</p>
          <p className="font-display text-[1.728rem] font-semibold text-ink tabular-nums mt-0.5">
            {report.verdictsCorrect}/{report.totalMessages}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-[0.8125rem] text-ink-muted">Flags found</p>
          <p className="font-display text-[1.728rem] font-semibold text-ink tabular-nums mt-0.5">
            {report.flagsFound}/{report.flagsTotal}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-[0.8125rem] text-ink-muted">Best streak</p>
          <p className="font-display text-[1.728rem] font-semibold text-ink tabular-nums mt-0.5">
            {report.bestStreak}
          </p>
        </div>
        <div className="p-4 sm:p-5 col-span-2 sm:col-span-1">
          <p className="text-[0.8125rem] text-ink-muted">Wrong clicks</p>
          <p className="font-display text-[1.728rem] font-semibold text-ink tabular-nums mt-0.5">
            {report.wrongClicks}
          </p>
        </div>
      </section>

      {/* Adaptive category report: strongest vs weakest + one practical tip per weak category */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
        <div className="md:col-span-5 bg-surface border border-line rounded-[var(--radius-panel)] p-6 space-y-4">
          <h2 className="font-display text-[1.44rem] font-semibold text-ink">
            All six categories
          </h2>
          <ul className="space-y-3.5">
            {report.categoryStats.map((cat) => {
              const pct = cat.seen > 0 ? Math.round(cat.rate * 100) : 0;
              return (
                <li key={cat.type} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[0.875rem]">
                    <span className="font-medium text-ink">{cat.label}</span>
                    <span className="text-ink-muted tabular-nums">
                      {cat.seen > 0 ? `${cat.found}/${cat.seen} found` : 'Not shown'}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-surface-muted rounded-[var(--radius-swatch)] overflow-hidden">
                    <div
                      className="h-full rounded-[var(--radius-swatch)]"
                      style={{
                        width: cat.found > 0 ? `${pct}%` : '0%',
                        backgroundColor:
                          cat.found === 0
                            ? 'transparent'
                            : pct >= 70
                              ? 'var(--color-safe)'
                              : pct >= 40
                                ? 'var(--color-notice)'
                                : 'var(--color-accent)',
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="md:col-span-7 bg-surface border border-line rounded-[var(--radius-panel)] p-6 space-y-6">
          <div className="space-y-3">
            <h2 className="font-display text-[1.44rem] font-semibold text-ink">
              Strongest categories
            </h2>
            {report.strongestTypes.length > 0 ? (
              <ul className="divide-y divide-line">
                {report.strongestTypes.map((item) => (
                  <li
                    key={item.type}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-[0.9375rem]"
                  >
                    <span className="font-medium text-ink">{item.label}</span>
                    <span className="font-semibold text-safe tabular-nums">
                      {item.found}/{item.seen} found
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[0.9375rem] text-ink-muted leading-relaxed">
                No category reached 50% yet. Try selecting specific suspicious phrases when marking a scam.
              </p>
            )}
          </div>

          <div className="pt-5 border-t border-line space-y-3">
            <h2 className="font-display text-[1.44rem] font-semibold text-ink">
              Weakest categories and practical tips
            </h2>
            {report.weakestTypes.length > 0 ? (
              <ul className="divide-y divide-line">
                {report.weakestTypes.map((item) => (
                  <li key={item.type} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-4 text-[0.9375rem]">
                      <span className="font-semibold text-ink">{item.label}</span>
                      <span className="font-semibold text-accent-text tabular-nums">
                        {item.missed} missed
                      </span>
                    </div>
                    <p className="text-[0.9375rem] text-ink-secondary leading-relaxed">
                      {item.tip}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[0.9375rem] text-safe leading-relaxed">
                Every red flag shown this round was identified. The next round will increase subtlety.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Expandable message review */}
      <section className="bg-surface border border-line rounded-[var(--radius-panel)] overflow-hidden">
        <button
          type="button"
          aria-expanded={showReview}
          onClick={() => setShowReview((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-surface-muted/60 transition-colors"
        >
          <span className="font-display text-[1.2rem] font-semibold text-ink">
            Review all {records.length} messages
          </span>
          {showReview ? (
            <ChevronUp className="w-5 h-5 text-ink-muted" strokeWidth={1.75} />
          ) : (
            <ChevronDown className="w-5 h-5 text-ink-muted" strokeWidth={1.75} />
          )}
        </button>

        {showReview && (
          <ul className="border-t border-line divide-y divide-line">
            {records.map((record, idx) => (
              <li
                key={record.messageId}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 text-[0.9375rem]">
                    <span className="text-ink-muted tabular-nums">{idx + 1}.</span>
                    <span className="font-medium text-ink truncate">
                      {record.message.subject || record.message.sender}
                    </span>
                  </div>
                  <p className="text-[0.8125rem] text-ink-muted">
                    {record.message.channel === 'text'
                      ? 'SMS'
                      : record.message.channel === 'dm'
                        ? 'DM'
                        : 'Email'}{' '}
                    / {record.message.isScam ? 'Scam' : 'Legit'} / answered{' '}
                    {record.playerVerdict === 'scam' ? 'Scam' : 'Legit'}
                    {record.message.isScam &&
                      ` / flags: ${record.message.redFlags.map((f) => RED_FLAG_LABELS[f.type]).join(', ')}`}
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0 text-[0.875rem] tabular-nums">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      record.verdictCorrect ? 'text-safe' : 'text-accent-text'
                    }`}
                  >
                    {record.verdictCorrect ? (
                      <Check className="w-4 h-4" strokeWidth={2.2} />
                    ) : (
                      <X className="w-4 h-4" strokeWidth={2.2} />
                    )}
                    {record.verdictCorrect ? 'Correct' : 'Incorrect'}
                  </span>
                  <span className="font-semibold text-ink w-16 text-right">
                    {record.pointsDelta >= 0 ? `+${record.pointsDelta}` : record.pointsDelta} pts
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {usedFallback && (
        <p className="text-[0.8125rem] text-ink-muted">
          Built-in practice messages were used for part or all of this round.
        </p>
      )}
    </main>
  );
}

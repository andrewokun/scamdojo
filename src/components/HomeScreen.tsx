import { Mail } from 'lucide-react';
import {
  ALL_RED_FLAG_TYPES,
  FLAG_FOUND_POINTS,
  RED_FLAG_LABELS,
  ROUND_MESSAGE_COUNT,
  VERDICT_POINTS,
  WRONG_CLICK_PENALTY,
} from '../game/rules';
import type { RedFlagType } from '../game/types';

interface HomeScreenProps {
  isLoadingAi: boolean;
  cooldownSec: number;
  onStartSampleRound: () => void;
  onStartAiRound: () => void;
}

const CATEGORY_NOTES: Record<RedFlagType, string> = {
  urgency: 'Tight deadlines designed to stop you from double-checking.',
  fake_link: 'Lookalike domains dressed up as familiar services.',
  impersonation: 'Borrowed names, signatures, or roles without real verification.',
  money_or_codes: 'Requests for passcodes, gift cards, or sudden payments.',
  too_good_to_be_true: 'Unexpected refunds, prizes, or easy work offers.',
  unusual_sender: 'Free webmail addresses or slightly misspelled handles.',
};

export function HomeScreen({
  isLoadingAi,
  cooldownSec,
  onStartSampleRound,
  onStartAiRound,
}: HomeScreenProps) {
  return (
    <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16 space-y-14 sm:space-y-16">
      {/* Asymmetric primary entry split: left copy + action, right annotated email specimen */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="lg:col-span-6 xl:col-span-7 space-y-7 pt-1">
          <div className="space-y-4">
            <h1 className="font-display text-[2.074rem] sm:text-[2.488rem] font-bold tracking-tight text-ink leading-[1.12] max-w-[18ch]">
              Spot AI-written scams before you reply.
            </h1>
            <p className="text-[1.0625rem] sm:text-[1.125rem] text-ink-secondary leading-[1.65] max-w-[54ch]">
              Work through {ROUND_MESSAGE_COUNT} realistic SMS, email, and direct messages per round.
              Decide whether each message is a scam or legitimate, then highlight the exact clues
              that gave it away.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStartSampleRound}
              className="min-h-[48px] px-6 py-3 bg-accent text-accent-ink font-semibold text-[1rem] rounded-[var(--radius-control)] hover:bg-accent-dark transition-colors whitespace-nowrap"
            >
              Start training
            </button>

            <button
              type="button"
              disabled={isLoadingAi || cooldownSec > 0}
              onClick={onStartAiRound}
              className="min-h-[48px] px-5 py-3 bg-surface text-ink border border-line-strong font-medium text-[0.9375rem] rounded-[var(--radius-control)] hover:bg-surface-muted transition-colors whitespace-nowrap disabled:opacity-55 disabled:cursor-not-allowed tabular-nums"
            >
              {isLoadingAi
                ? 'Loading round...'
                : cooldownSec > 0
                  ? `Retry in ${cooldownSec}s`
                  : 'Start fresh AI round'}
            </button>
          </div>

          <dl className="pt-5 border-t border-line flex flex-wrap gap-x-8 gap-y-3 text-[0.875rem] tabular-nums">
            <div>
              <dt className="text-ink-muted">Correct verdict</dt>
              <dd className="font-semibold text-ink mt-0.5">+{VERDICT_POINTS} pts</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Flag highlighted</dt>
              <dd className="font-semibold text-ink mt-0.5">+{FLAG_FOUND_POINTS} pts</dd>
            </div>
            <div>
              <dt className="text-ink-muted">False-positive click</dt>
              <dd className="font-semibold text-ink mt-0.5">-{WRONG_CLICK_PENALTY} pts</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Link safety</dt>
              <dd className="font-semibold text-ink mt-0.5">Non-clickable .example</dd>
            </div>
          </dl>
        </div>

        {/* Concrete artifact from the game's world: static annotated message preview */}
        <div className="lg:col-span-6 xl:col-span-5">
          <figure
            aria-label="Annotated sample scam email"
            className="bg-surface border border-line rounded-[var(--radius-panel)] overflow-hidden"
          >
            <div className="px-5 py-3 bg-surface-muted border-b border-line flex items-center justify-between gap-2 text-[0.8125rem]">
              <span className="inline-flex items-center gap-2 font-medium text-ink">
                <Mail className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.75} />
                Example email
              </span>
              <span className="text-ink-muted">Non-clickable preview</span>
            </div>

            <div className="px-5 py-4 border-b border-line space-y-2 text-[0.875rem]">
              <div className="flex items-baseline gap-3">
                <span className="text-ink-muted w-14 shrink-0">From</span>
                <span className="text-ink min-w-0 break-words">
                  Northside Utility{' '}
                  <span className="font-mono text-[0.92em] text-accent-text [overflow-wrap:anywhere]">
                    &lt;billing@northside-pay.example&gt;
                  </span>
                </span>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-ink-muted w-14 shrink-0">Subject</span>
                <span className="font-display font-semibold text-ink">
                  Auto-pay card update needed
                </span>
              </div>
            </div>

            <div className="px-5 py-5 text-[0.96875rem] leading-[1.85] text-ink-secondary space-y-3">
              <p>
                Your monthly bill did not clear. Confirm your card{' '}
                <span className="inline rounded-[var(--radius-control)] px-1.5 py-0.5 bg-accent-tint border border-accent/70 text-ink font-medium box-decoration-clone">
                  within 24 hours
                  <span className="ml-1.5 text-[0.75rem] font-semibold text-accent-text whitespace-nowrap">
                    (Urgency)
                  </span>
                </span>{' '}
                or service pauses tomorrow morning.
              </p>
              <p>
                <span className="inline rounded-[var(--radius-control)] px-1.5 py-0.5 bg-accent-tint border border-accent/70 text-ink font-medium box-decoration-clone">
                  <span className="font-mono text-[0.9em] [overflow-wrap:anywhere]">
                    https://northside-pay.example/card
                  </span>
                  <span className="ml-1.5 text-[0.75rem] font-semibold text-accent-text whitespace-nowrap">
                    (Fake link)
                  </span>
                </span>
              </p>
            </div>

            <figcaption className="px-5 py-3 bg-surface-muted/60 border-t border-line text-[0.8125rem] text-ink-muted">
              Every scam message teaches you to catch the exact words, sender, or domain before clicking.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Unboxed hairline reference strip for the six categories tracked in end-of-round reports */}
      <section aria-labelledby="categories-heading" className="pt-8 border-t border-line space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <h2 id="categories-heading" className="font-display text-[1.44rem] font-semibold text-ink">
            Six patterns tracked across every round
          </h2>
          <p className="text-[0.875rem] text-ink-muted">
            Missed categories come back more subtly in later rounds.
          </p>
        </div>

        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
          {ALL_RED_FLAG_TYPES.map((type) => (
            <li key={type} className="pt-3 border-t border-line/70 space-y-1">
              <h3 className="font-body text-[0.9375rem] font-semibold text-ink">
                {RED_FLAG_LABELS[type]}
              </h3>
              <p className="text-[0.875rem] text-ink-muted leading-relaxed">
                {CATEGORY_NOTES[type]}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

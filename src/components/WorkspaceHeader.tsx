import { Volume2, VolumeX } from 'lucide-react';
import { getBeltForScore } from '../game/rules';
import { BeltSwatch } from './BeltIndicator';

interface WorkspaceHeaderProps {
  isHome: boolean;
  score: number;
  streak: number;
  roundNumber: number;
  muted: boolean;
  onToggleMute: () => void;
  onGoHome: () => void;
}

export function WorkspaceHeader({
  isHome,
  score,
  streak,
  roundNumber,
  muted,
  onToggleMute,
  onGoHome,
}: WorkspaceHeaderProps) {
  const { belt, nextBelt, progress } = getBeltForScore(score);
  const barColor = belt.id === 'white' ? 'var(--color-ink-muted)' : belt.color;

  return (
    <header className="w-full border-b border-line bg-canvas">
      <div className="w-full max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-10 h-16 flex items-center justify-between gap-6">
        {/* Level 1 wordmark sitting directly on canvas for calm top-bar grounding */}
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Scam Dojo overview"
          className="font-display text-[1.125rem] font-bold tracking-tight text-ink hover:text-ink-secondary transition-colors whitespace-nowrap shrink-0"
        >
          Scam Dojo
        </button>

        {/* Level 2 compact round metrics (unboxed text, tabular numbers, generous gap) */}
        {!isHome && (
          <div
            aria-label="Current round progress"
            className="flex items-center gap-5 sm:gap-7 text-[0.875rem] min-w-0"
          >
            <span className="hidden md:inline text-ink-muted whitespace-nowrap tabular-nums">
              Round <strong className="font-semibold text-ink">{roundNumber}</strong>
            </span>

            <span className="text-ink-muted whitespace-nowrap tabular-nums">
              Score{' '}
              <strong data-testid="hud-score" className="font-semibold text-ink">
                {score}
              </strong>
            </span>

            <span className="text-ink-muted whitespace-nowrap tabular-nums hidden sm:inline">
              Streak{' '}
              <strong data-testid="hud-streak" className="font-semibold text-ink">
                {streak}
              </strong>
            </span>

            <div className="hidden sm:flex items-center gap-2.5 whitespace-nowrap shrink-0">
              <BeltSwatch belt={belt} />
              <span className="font-medium text-ink">{belt.name}</span>
              <div
                className="w-16 h-1.5 bg-surface-muted rounded-[var(--radius-swatch)] overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
                aria-label={
                  nextBelt
                    ? `${Math.round(progress * 100)}% toward ${nextBelt.name}`
                    : 'Top belt rank reached'
                }
              >
                <div
                  className="h-full transition-[transform] duration-200 origin-left"
                  style={{
                    backgroundColor: barColor,
                    transform: `scaleX(${progress})`,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Single utility control */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={(e) => {
              onToggleMute();
              e.currentTarget.blur();
            }}
            aria-label={muted ? 'Unmute audio feedback' : 'Mute audio feedback'}
            className="w-9 h-9 flex items-center justify-center rounded-[var(--radius-control)] bg-surface hover:bg-surface-hover text-ink-secondary btn-tactile transition-colors shrink-0"
          >
            {muted ? (
              <VolumeX className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <Volume2 className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

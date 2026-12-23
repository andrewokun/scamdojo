import type { BeltRank } from '../game/types';
import { BELT_RANKS } from '../game/rules';

export function BeltSwatch({ belt }: { belt: BeltRank }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block w-5 h-2.5 shrink-0 rounded-[var(--radius-swatch)]"
      style={{
        backgroundColor: belt.color,
        border: `1px solid ${belt.borderColor}`,
      }}
    />
  );
}

export function BeltTrack({
  currentBelt,
  nextBelt,
  progress,
}: {
  currentBelt: BeltRank;
  nextBelt: BeltRank | null;
  progress: number;
}) {
  const fillColor = currentBelt.id === 'white' ? 'var(--color-ink-muted)' : currentBelt.color;
  const pct = Math.round(progress * 100);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4 text-[0.8125rem]">
        <span className="inline-flex items-center gap-2 font-medium text-ink">
          <BeltSwatch belt={currentBelt} />
          {currentBelt.name}
        </span>
        <span className="text-ink-muted tabular-nums">
          {nextBelt ? `${pct}% toward ${nextBelt.name}` : 'Top rank reached'}
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={nextBelt ? `Progress toward ${nextBelt.name}` : 'Top belt rank reached'}
        className="w-full h-1.5 bg-surface-recessed rounded-[var(--radius-swatch)] overflow-hidden"
      >
        <div
          className="h-full transition-[transform] duration-200 origin-left"
          style={{
            backgroundColor: fillColor,
            transform: `scaleX(${progress})`,
          }}
        />
      </div>

      <div className="grid grid-cols-6 gap-2.5 pt-2" aria-hidden="true">
        {BELT_RANKS.map((rank) => {
          const unlocked = rank.minScore <= currentBelt.minScore;
          return (
            <div key={rank.id} className="space-y-1.5">
              <div
                className="h-1.5 rounded-[var(--radius-swatch)]"
                style={{
                  backgroundColor: unlocked ? rank.color : 'var(--color-surface-muted)',
                  border: unlocked ? `1px solid ${rank.borderColor}` : '1px solid var(--color-line)',
                }}
              />
              <span className="block text-[0.75rem] text-ink-muted truncate">
                {rank.name.replace(' belt', '')}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

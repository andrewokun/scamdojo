import { Fragment } from 'react';
import { Mail, MessageSquare, MessageCircle } from 'lucide-react';
import type { AnswerRecord, DojoMessage, MessageSegment, RoundPhase } from '../game/types';
import { RED_FLAG_LABELS } from '../game/rules';

interface MessageInspectorProps {
  message: DojoMessage;
  senderSegments: MessageSegment[];
  subjectSegments: MessageSegment[];
  bodySegments: MessageSegment[];
  phase: RoundPhase;
  selectedSegmentIds: Set<string>;
  lastRecord: AnswerRecord | null;
  onToggleSegment: (segmentId: string) => void;
}

const CHANNEL_INFO = {
  email: { label: 'Email', Icon: Mail, senderLabel: 'From' },
  text: { label: 'SMS', Icon: MessageSquare, senderLabel: 'Sender' },
  dm: { label: 'Direct message', Icon: MessageCircle, senderLabel: 'Handle' },
} as const;

export function MessageInspector({
  message,
  senderSegments,
  subjectSegments,
  bodySegments,
  phase,
  selectedSegmentIds,
  lastRecord,
  onToggleSegment,
}: MessageInspectorProps) {
  const { label: channelLabel, Icon: ChannelIcon, senderLabel } = CHANNEL_INFO[message.channel];
  const isHighlightMode = phase === 'highlight';
  const isFeedbackMode = phase === 'feedback';

  const foundSet = new Set(lastRecord?.foundFlagIndices ?? []);
  const wrongSelectedSet = new Set(
    isFeedbackMode && lastRecord?.playerVerdict === 'scam' ? lastRecord.selectedSegmentIds : []
  );

  const renderSegments = (segments: MessageSegment[]) => {
    return segments.map((seg) => {
      if (seg.isWhitespace) {
        if (seg.text.includes('\n')) {
          const lines = seg.text.split('\n');
          return (
            <Fragment key={seg.id}>
              {lines.slice(1).map((_, idx) => (
                <br key={`${seg.id}-br-${idx}`} />
              ))}
            </Fragment>
          );
        }
        return <Fragment key={seg.id}>{seg.text}</Fragment>;
      }

      const isSelected = selectedSegmentIds.has(seg.id);
      const isRealFlag = seg.flagIndex !== null && message.isScam;
      const wasFound = isRealFlag && foundSet.has(seg.flagIndex!);
      const wasWrongClick = isFeedbackMode && !isRealFlag && wrongSelectedSet.has(seg.id);

      // Highlighting phase: keyboard-accessible phrase toggle buttons
      if (isHighlightMode) {
        const isPunctuationOnly = /^[.,;:!?<>()[\]]+$/.test(seg.text.trim());
        if (isPunctuationOnly && !isRealFlag) {
          return (
            <span key={seg.id} className="text-ink-muted select-none">
              {seg.text}
            </span>
          );
        }
        return (
          <button
            key={seg.id}
            type="button"
            aria-pressed={isSelected}
            data-flag-candidate={isRealFlag ? 'true' : 'false'}
            onClick={() => onToggleSegment(seg.id)}
            className={[
              'inline text-left rounded-[var(--radius-control)] px-1 py-0.5 transition-colors break-words',
              'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink',
              seg.looksLikeLink ? 'font-mono text-[0.92em] [overflow-wrap:anywhere]' : '',
              isSelected
                ? 'bg-accent text-accent-ink font-medium'
                : 'bg-surface-muted/85 text-ink hover:bg-surface-hover underline decoration-dotted decoration-line-strong underline-offset-4',
            ].join(' ')}
          >
            {seg.text}
          </button>
        );
      }

      // Feedback phase: mark exact red flag spans with text labels (never hue alone)
      if (isFeedbackMode && isRealFlag) {
        const flag = message.redFlags[seg.flagIndex!];
        return (
          <span
            key={seg.id}
            title={`${RED_FLAG_LABELS[flag.type]}: ${flag.explanation}`}
            className={[
              'inline rounded-[var(--radius-control)] px-1.5 py-0.5 border box-decoration-clone break-words',
              wasFound
                ? 'bg-safe-tint border-safe text-ink font-medium'
                : 'bg-accent-tint border-accent text-ink font-medium',
            ].join(' ')}
          >
            <span className={seg.looksLikeLink ? 'font-mono text-[0.92em] [overflow-wrap:anywhere]' : ''}>
              {seg.text}
            </span>
            <span
              className={[
                'ml-1.5 text-[0.75rem] font-semibold whitespace-nowrap align-baseline',
                wasFound ? 'text-safe' : 'text-accent-text',
              ].join(' ')}
            >
              {wasFound
                ? `(${RED_FLAG_LABELS[flag.type]} found)`
                : `(${RED_FLAG_LABELS[flag.type]} missed)`}
            </span>
          </span>
        );
      }

      if (isFeedbackMode && wasWrongClick) {
        return (
          <span
            key={seg.id}
            className="inline rounded-[var(--radius-control)] px-1 py-0.5 bg-surface-muted text-ink-muted line-through decoration-line-strong break-words box-decoration-clone"
          >
            <span className={seg.looksLikeLink ? 'font-mono text-[0.92em] [overflow-wrap:anywhere]' : ''}>
              {seg.text}
            </span>
            <span className="ml-1 inline-block text-[0.75rem] text-ink-muted no-underline whitespace-nowrap">
              (not a flag)
            </span>
          </span>
        );
      }

      // Read-only choose mode: .example links and addresses are monospace and strictly non-clickable
      return (
        <span
          key={seg.id}
          className={
            seg.looksLikeLink
              ? 'font-mono text-[0.92em] text-ink underline decoration-dotted decoration-line-strong underline-offset-4 [overflow-wrap:anywhere] select-text'
              : 'break-words'
          }
        >
          {seg.text}
        </span>
      );
    });
  };

  return (
    <article
      aria-label={`${channelLabel} message to inspect`}
      className={[
        'w-full bg-surface border rounded-[var(--radius-panel)] overflow-hidden transition-colors',
        isHighlightMode ? 'border-accent' : 'border-line',
      ].join(' ')}
    >
      {/* Clean unboxed message header */}
      <div className="px-5 sm:px-6 py-3 bg-surface-muted/75 border-b border-line flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[0.875rem] font-medium text-ink">
          <ChannelIcon className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.75} />
          <span>{channelLabel}</span>
          {message.difficultyLevel >= 2 && (
            <>
              <span className="text-line-strong" aria-hidden="true">
                /
              </span>
              <span className="text-ink-muted font-normal">
                {message.difficultyLevel === 3 ? 'High subtlety' : 'Moderate subtlety'}
              </span>
            </>
          )}
        </div>

        <span className="text-[0.8125rem] text-ink-muted">
          Synthetic .example links are non-clickable
        </span>
      </div>

      {/* Sender and subject metadata */}
      <div className="px-5 sm:px-6 py-4 border-b border-line space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
          <span className="text-[0.8125rem] font-medium text-ink-muted w-16 shrink-0">
            {senderLabel}
          </span>
          <div className="text-[1rem] text-ink leading-[1.6] min-w-0 flex-1">
            {renderSegments(senderSegments)}
          </div>
        </div>

        {message.channel === 'email' && message.subject && (
          <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
            <span className="text-[0.8125rem] font-medium text-ink-muted w-16 shrink-0">
              Subject
            </span>
            <h2 className="font-display text-[1.2rem] sm:text-[1.35rem] font-semibold text-ink leading-[1.3] min-w-0 flex-1">
              {renderSegments(subjectSegments)}
            </h2>
          </div>
        )}
      </div>

      {/* Action instruction bar while selecting spans */}
      {isHighlightMode && (
        <div
          role="status"
          className="px-5 sm:px-6 py-2.5 bg-accent-tint border-b border-line text-[0.875rem] text-ink flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            Select suspicious spans in the sender, subject, or body. Press Space or Enter to toggle a focused span.
          </span>
        </div>
      )}

      {/* Message body */}
      <div
        className={[
          'px-5 sm:px-6 py-6 sm:py-7 text-ink',
          isFeedbackMode || isHighlightMode
            ? 'text-[1.0625rem] leading-[2.05] measure-reading'
            : message.channel === 'email'
              ? 'text-[1.0625rem] leading-[1.72] measure-reading'
              : 'text-[1.125rem] leading-[1.68] measure-reading',
        ].join(' ')}
      >
        {message.channel === 'text' || message.channel === 'dm' ? (
          <div className="p-4 sm:p-5 rounded-[var(--radius-panel)] bg-surface-muted/65 border border-line">
            {renderSegments(bodySegments)}
          </div>
        ) : (
          <div>{renderSegments(bodySegments)}</div>
        )}
      </div>
    </article>
  );
}

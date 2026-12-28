import { CLIP_SCHEDULE_SECONDS, FULL_CLIP_SECONDS } from '@/lib/round-model';
import { cn, formatTime } from '@/lib/utils';

interface SnippetProgressBarProps {
  /** Seconds played of the current clip. */
  elapsed: number;
  /** Seconds unlocked for the current attempt. */
  unlocked: number;
  /** Spins the cassette reels while audio is playing. */
  isPlaying?: boolean;
}

/**
 * The cassette: two reels over a segmented 16s strip of tape divided at the
 * unlock boundaries (1/2/4/7/11/16s). The unlocked span is shaded and fills
 * as audio plays; the locked span stays blank — making "what skipping buys
 * you" visible without copy.
 */
export function SnippetProgressBar({ elapsed, unlocked, isPlaying = false }: SnippetProgressBarProps) {
  const elapsedPct = (Math.min(elapsed, unlocked) / FULL_CLIP_SECONDS) * 100;
  const unlockedPct = (unlocked / FULL_CLIP_SECONDS) * 100;

  return (
    <div className="card rounded-[10px] px-3.5 pt-3.5 pb-2.5">
      <div aria-hidden="true" className="mb-3 flex items-center justify-between px-[16%]">
        <span className={cn('reel', isPlaying && 'reel-spin')} />
        <span className="mx-2.5 h-4 flex-1 rounded-[3px] border-2 border-ink bg-tape/85" />
        <span className={cn('reel', isPlaying && 'reel-spin')} />
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={unlocked}
        aria-valuenow={Math.min(elapsed, unlocked)}
        aria-valuetext={`${formatTime(elapsed)} of ${formatTime(unlocked)} unlocked`}
        aria-label="Snippet progress"
        className="relative h-[22px] overflow-hidden rounded-[2px] border-2 border-ink bg-[repeating-linear-gradient(90deg,#f1f3fa_0_6px,#e3e8f6_6px_12px)]"
      >
        {/* Unlocked region */}
        <div className="absolute inset-y-0 left-0 bg-[#c9b68f]/55" style={{ width: `${unlockedPct}%` }} />
        {/* Played fill */}
        <div className="absolute inset-y-0 left-0 bg-tape" style={{ width: `${elapsedPct}%` }} />
        {/* Stage boundary ticks */}
        {CLIP_SCHEDULE_SECONDS.slice(0, -1).map((seconds) => (
          <span
            key={seconds}
            aria-hidden="true"
            className="absolute inset-y-0 w-0.5 bg-ink/35"
            style={{ left: `${(seconds / FULL_CLIP_SECONDS) * 100}%` }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[13px] text-ink-muted tabular-nums">
        <span>{formatTime(elapsed)}</span>
        <span>
          {formatTime(unlocked)} unlocked of {formatTime(FULL_CLIP_SECONDS)}
        </span>
      </div>
    </div>
  );
}

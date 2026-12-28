import type { Track, TrackResult } from '@/types';
import { cn } from '@/lib/utils';

interface RecapGridProps {
  results: TrackResult[];
  tracksById: Map<number, Track>;
}

/** On-screen run recap, written out like a tape's track list. Mirrors the emoji grid produced by Copy results. */
export function RecapGrid({ results, tracksById }: RecapGridProps) {
  return (
    <ol aria-label="Results per track" className="rows">
      {results.map((result, index) => {
        const track = tracksById.get(result.trackId);
        // Don't spoil tracks the player never heard — they may replay.
        const hidden = result.outcome === 'skipped';
        return (
          <li key={`${result.trackId}-${index}`} className="flex items-center gap-3 py-2.5">
            <span
              aria-hidden="true"
              className={cn(
                'dot dot-sm tabular-nums',
                result.outcome === 'won' && 'dot-won',
                result.outcome === 'lost' && 'dot-miss',
                (result.outcome === 'unplayable' || result.outcome === 'skipped') && 'dot-mute',
              )}
            >
              {result.outcome === 'won'
                ? result.winningAttempt
                : result.outcome === 'lost'
                  ? '✕'
                  : result.outcome === 'skipped'
                    ? '–'
                    : '⊘'}
            </span>
            {!hidden && track?.artUrl ? (
              <img src={track.artUrl} alt="" className="art h-11 w-11" />
            ) : (
              <span aria-hidden="true" className="art flex h-11 w-11 items-center justify-center text-ink-faint">
                {hidden ? '?' : '♪'}
              </span>
            )}
            {hidden ? (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-ink-faint">Not played</span>
              </span>
            ) : (
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold text-ink">{track?.title ?? 'Unknown track'}</span>
                <span className="block truncate text-[13px] text-ink-muted">{track?.artist ?? ''}</span>
              </span>
            )}
            <span className="shrink-0 font-mono text-[13px] text-ink-muted">
              {result.outcome === 'won'
                ? `try ${result.winningAttempt}`
                : result.outcome === 'lost'
                  ? 'missed'
                  : result.outcome === 'skipped'
                    ? 'ended early'
                    : 'unavailable'}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

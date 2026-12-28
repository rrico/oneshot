import { cn } from '@/lib/utils';
import type { RoundOutcome } from '@/types';

interface RecapCellsProps {
  outcomes: Array<{ outcome: RoundOutcome; winningAttempt?: number }>;
}

/**
 * Spoiler-free results row: one cell per track (winning attempt, ✕, or ⊘)
 * with no song titles — safe to show people who haven't played yet.
 */
export function RecapCells({ outcomes }: RecapCellsProps) {
  return (
    <ol aria-label="Results per track" className="flex flex-wrap justify-center gap-2">
      {outcomes.map((result, index) => (
        <li
          key={index}
          aria-label={
            result.outcome === 'won'
              ? `Track ${index + 1}: guessed on attempt ${result.winningAttempt}`
              : result.outcome === 'lost'
                ? `Track ${index + 1}: missed`
                : result.outcome === 'skipped'
                  ? `Track ${index + 1}: not played`
                  : `Track ${index + 1}: unavailable`
          }
          className={cn(
            'dot tabular-nums',
            result.outcome === 'won' && 'dot-won',
            result.outcome === 'lost' && 'dot-miss',
            result.outcome === 'unplayable' && 'dot-mute',
            result.outcome === 'skipped' && 'dot-mute',
          )}
        >
          <span aria-hidden="true">
            {result.outcome === 'won'
              ? result.winningAttempt
              : result.outcome === 'lost'
                ? '✕'
                : result.outcome === 'skipped'
                  ? '–'
                  : '⊘'}
          </span>
        </li>
      ))}
    </ol>
  );
}

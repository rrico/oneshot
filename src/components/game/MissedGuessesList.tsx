import type { Track } from '@/types';
import { highlightSharedWords } from '@/lib/utils';

interface MissedGuessesListProps {
  guesses: Track[];
  answer: Track;
}

/** Append-only wrong picks for the current round. Shared words vs the answer are highlighted. */
export function MissedGuessesList({ guesses, answer }: MissedGuessesListProps) {
  if (guesses.length === 0) return null;
  return (
    <ul aria-label="Wrong guesses this round" className="rows max-h-52 overflow-y-auto">
      {guesses.map((guess, index) => (
        <li key={`${guess.id}-${index}`} className="flex items-center gap-3 py-2 text-sm">
          <span aria-hidden="true" className="w-4 text-center font-bold text-accent">
            ✕
          </span>
          {guess.artUrl ? (
            <img src={guess.artUrl} alt="" className="art h-9 w-9 opacity-80" />
          ) : (
            <span className="art flex h-9 w-9 items-center justify-center text-ink-faint">♪</span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-ink">{highlightSharedWords(guess.title, answer.title)}</span>
            <span className="block truncate text-[13px] text-ink-muted">
              {highlightSharedWords(guess.artist, answer.artist)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

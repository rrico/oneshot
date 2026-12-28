import type { Track } from '@/types';
import { formatTime } from '@/lib/utils';
import { TrackPreviewButton } from './TrackPreviewButton';

interface TrackListProps {
  tracks: Track[];
  addedIds: Set<number>;
  onAdd: (track: Track) => void;
}

export function TrackList({ tracks, addedIds, onAdd }: TrackListProps) {
  if (tracks.length === 0) return null;
  return (
    <ul className="rows">
      {tracks.map((track) => {
        const added = addedIds.has(track.id);
        const addable = !added && track.previewUrl !== '';
        return (
          <li
            key={track.id}
            className={`group flex items-center gap-3 py-2 transition-opacity ${added ? 'opacity-60' : ''}`}
          >
            {track.artUrl ? (
              <img src={track.artUrl} alt="" className="art h-11 w-11" />
            ) : (
              <span className="art flex h-11 w-11 items-center justify-center text-ink-faint">♪</span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold text-ink">{track.title}</span>
              <span className="block truncate text-[13px] text-ink-muted">
                {track.artist} · {formatTime(track.durationSec)}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <TrackPreviewButton track={track} />
              <button
                disabled={!addable}
                onClick={() => onAdd(track)}
                aria-label={added ? `${track.title} already added` : `Add ${track.title} to playlist`}
                title={
                  added
                    ? 'Already in your playlist'
                    : track.previewUrl === ''
                      ? 'No preview — cannot be guessed'
                      : undefined
                }
                className={`dot dot-sm font-sans text-lg font-bold ${
                  added ? 'dot-won cursor-default' : 'cursor-pointer hover:bg-hi disabled:cursor-not-allowed disabled:opacity-40'
                }`}
              >
                <span aria-hidden="true">{added ? '✓' : '+'}</span>
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function SkeletonList({ count }: { count: number }) {
  return (
    <ul className="space-y-2.5" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="h-14 animate-pulse rounded-[4px] border-2 border-dashed border-ink-faint/50 bg-panel/70" />
      ))}
    </ul>
  );
}

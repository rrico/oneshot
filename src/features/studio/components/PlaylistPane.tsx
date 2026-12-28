import { useRef, useState } from 'react';
import type { Track } from '@/types';
import { formatTime } from '@/lib/utils';
import { TrackPreviewButton } from './TrackPreviewButton';

interface PlaylistPaneProps {
  tracks: Track[];
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onRefreshTrack?: (id: number) => Promise<Track | null>;
  /** Phones: jump to the search tab from the empty state. */
  onFindSongs?: () => void;
}

export function PlaylistPane({ tracks, onRemove, onMove, onRefreshTrack, onFindSongs }: PlaylistPaneProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const touchRef = useRef<{ index: number } | null>(null);
  const touchDropRef = useRef<number | null>(null);

  if (tracks.length === 0) {
    return (
      <div className="flex min-h-[10rem] items-center justify-center rounded-[4px] border-2 border-dashed border-ink-muted p-8 text-center">
        <div>
          <p className="font-marker text-xl text-ink">This tape is blank</p>
          <p className="mt-1 text-sm text-ink-muted">
            <span className="hidden lg:inline">Search for a song on the left and hit + to add it.</span>
            <span className="lg:hidden">Find a song and hit + to add it.</span>
          </p>
          {onFindSongs && (
            <button onClick={onFindSongs} className="btn btn-primary mt-4 lg:hidden">
              Find songs
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <ol aria-label="Playlist tracks in game order" className="rows">
      {tracks.map((track, index) => (
        <li
          key={track.id}
          data-track-index={index}
          draggable
          onDragStart={() => setDragIndex(index)}
          onDragEnd={() => {
            setDragIndex(null);
            setDropIndex(null);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setDropIndex(index);
          }}
          onDrop={(event) => {
            event.preventDefault();
            if (dragIndex !== null && dragIndex !== index) onMove(dragIndex, index);
            setDragIndex(null);
            setDropIndex(null);
          }}
          className={`group flex items-center gap-2.5 py-2 ${
            dropIndex === index && dragIndex !== null && dragIndex !== index ? 'bg-hi/60' : ''
          }`}
        >
          <span
            aria-hidden="true"
            className="-my-2 flex h-11 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-ink-faint select-none"
            title="Drag to reorder"
            onTouchStart={() => {
              touchRef.current = { index };
              touchDropRef.current = null;
              setDragIndex(index);
            }}
            onTouchMove={(e) => {
              if (!touchRef.current) return;
              const touch = e.touches[0];
              const el = document.elementFromPoint(touch.clientX, touch.clientY);
              const li = el?.closest('[data-track-index]') as HTMLElement | null;
              if (li) {
                const idx = parseInt(li.dataset.trackIndex ?? '-1', 10);
                if (idx >= 0 && idx !== touchRef.current.index) {
                  touchDropRef.current = idx;
                  setDropIndex(idx);
                }
              }
            }}
            onTouchEnd={() => {
              const from = touchRef.current?.index ?? null;
              const to = touchDropRef.current;
              if (from !== null && to !== null && from !== to) onMove(from, to);
              touchRef.current = null;
              touchDropRef.current = null;
              setDragIndex(null);
              setDropIndex(null);
            }}
          >
            ⋮⋮
          </span>
          <span className="w-5 shrink-0 text-center font-marker text-lg text-ink tabular-nums">{index + 1}</span>
          {track.artUrl ? (
            <img src={track.artUrl} alt="" className="art h-11 w-11 lg:h-14 lg:w-14" />
          ) : (
            <span className="art flex h-11 w-11 items-center justify-center text-ink-faint lg:h-14 lg:w-14">♪</span>
          )}
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 leading-tight font-bold text-ink">{track.title}</span>
            <span className="block truncate text-[13px] text-ink-muted">{track.artist} · {formatTime(track.durationSec)}</span>
          </span>
          <TrackPreviewButton track={track} onRefresh={onRefreshTrack} />
          <span className="flex shrink-0 items-center gap-1">
            <button
              disabled={index === 0}
              onClick={() => onMove(index, index - 1)}
              aria-label={`Move ${track.title} up`}
              className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded font-bold text-ink hover:bg-hi disabled:cursor-not-allowed disabled:opacity-30 lg:flex"
            >
              ↑
            </button>
            <button
              disabled={index === tracks.length - 1}
              onClick={() => onMove(index, index + 1)}
              aria-label={`Move ${track.title} down`}
              className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded font-bold text-ink hover:bg-hi disabled:cursor-not-allowed disabled:opacity-30 lg:flex"
            >
              ↓
            </button>
            <button
              onClick={() => onRemove(index)}
              aria-label={`Remove ${track.title} from playlist`}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded font-bold text-ink-muted hover:bg-panel-hover hover:text-danger"
            >
              ✕
            </button>
          </span>
        </li>
      ))}
    </ol>
  );
}

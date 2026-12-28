import { useEffect, useState } from 'react';
import type { Track } from '@/types';
import { audioEngine } from '@/lib/audio/engine';
import { useAudioClock } from '@/lib/audio/useAudioClock';
import { deezerRefreshTrack } from '@/lib/deezer';

/** Module-level so only one preview plays at a time across both panes. */
let activePreviewId: number | null = null;
const previewListeners = new Set<() => void>();

function setActivePreview(id: number | null) {
  activePreviewId = id;
  for (const listener of previewListeners) listener();
}

const PREVIEW_SECONDS = 30;

interface TrackPreviewButtonProps {
  track: Track;
  /** Re-fetch the track when its preview URL has expired. Defaults to a one-off refetch. */
  onRefresh?: (id: number) => Promise<Track | null>;
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

export function TrackPreviewButton({ track, onRefresh = deezerRefreshTrack }: TrackPreviewButtonProps) {
  const clock = useAudioClock();
  const [, forceRender] = useState(0);

  useEffect(() => {
    const listener = () => forceRender((n) => n + 1);
    previewListeners.add(listener);
    return () => {
      previewListeners.delete(listener);
    };
  }, []);

  const isActive = activePreviewId === track.id && clock.isPlaying;

  if (!track.previewUrl) {
    return (
      <span className="w-16 text-center text-[11px] text-ink-faint" title="No preview available for this track">
        no preview
      </span>
    );
  }

  return (
    <button
      aria-label={isActive ? `Stop preview of ${track.title}` : `Preview ${track.title}`}
      onClick={(event) => {
        event.stopPropagation();
        if (isActive) {
          audioEngine.stop();
          setActivePreview(null);
        } else {
          setActivePreview(track.id);
          void audioEngine.playClip(track.previewUrl, PREVIEW_SECONDS).catch(async (error) => {
            if (isAbort(error)) return;
            // Preview URLs expire ~15 minutes after search; get a fresh one and retry once.
            const fresh = await onRefresh(track.id);
            if (activePreviewId !== track.id) return;
            if (!fresh?.previewUrl) return setActivePreview(null);
            audioEngine.playClip(fresh.previewUrl, PREVIEW_SECONDS).catch((retryError) => {
              if (!isAbort(retryError) && activePreviewId === track.id) setActivePreview(null);
            });
          });
        }
      }}
      className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-edge text-xs text-ink-muted transition-colors hover:border-accent hover:text-accent pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100"
    >
      <span aria-hidden="true">{isActive ? '■' : '▶'}</span>
    </button>
  );
}

import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { decodePlaylistParam, decodeResultsParam } from '@/lib/playlist-codec';
import { scoreLine } from '@/lib/recap';
import { RecapCells } from '@/components/game/RecapCells';
import { ScoreFigure } from '@/components/game/ScoreFigure';
import { Brand } from '@/components/ui/Brand';
import type { TrackResult } from '@/types';

/**
 * Shared results page (#/results?d=...&r=...): shows how a player did —
 * without spoiling the songs — and invites the viewer to play or create.
 */
export function ResultsPage() {
  const [searchParams] = useSearchParams();
  const playlistParam = searchParams.get('d');
  const decoded = useMemo(() => decodePlaylistParam(playlistParam), [playlistParam]);
  const results = useMemo(
    () =>
      decoded.ok
        ? decodeResultsParam(searchParams.get('r'), decoded.playlist.trackIds.length)
        : null,
    [decoded, searchParams],
  );

  if (!decoded.ok || !results || !results.ok) {
    const error = !decoded.ok ? decoded.error : results && !results.ok ? results.error : null;
    return (
      <div className="paper flex min-h-dvh items-center justify-center p-6">
        <div className="card taped w-full max-w-md p-8 text-center">
          <h1 className="mb-2 font-marker text-2xl text-ink">{error?.title ?? "This link doesn't work"}</h1>
          {error?.body && <p className="mb-6 text-sm text-ink-muted">{error.body}</p>}
          <Link to="/create" className="btn btn-primary">
            Make your own mixtape
          </Link>
        </div>
      </div>
    );
  }

  const outcomes: TrackResult[] = results.outcomes.map((o, i) => ({
    trackId: decoded.playlist.trackIds[i],
    ...o,
  }));
  const playUrl = `/play?d=${playlistParam}`;

  return (
    <div className="paper flex min-h-dvh items-center justify-center p-6">
      <main className="w-full max-w-lg text-center">
        <Brand />
        <h1 className="mt-1 mb-1 line-clamp-2 font-marker text-3xl leading-tight text-ink">
          <span className="hl">{decoded.playlist.title ?? 'A song-guessing game'}</span>
        </h1>
        <p className="mb-8 font-mono text-sm text-ink-muted">Here's how your friend did</p>

        <div className="card taped mb-8 px-5 py-7">
          <p className="eyebrow">Their score</p>
          <div className="mb-6">
            <ScoreFigure score={scoreLine(outcomes)} />
          </div>
          <RecapCells outcomes={results.outcomes} />
          <p className="mt-4 font-mono text-[13px] text-ink-muted">
            Each circle is one song. The number is the try they got it on.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <Link to={playUrl} className="btn btn-primary btn-big">
            Play this mixtape
          </Link>
          <Link to="/create" className="btn">
            Make your own
          </Link>
        </div>
      </main>
    </div>
  );
}

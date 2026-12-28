import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { Track, TrackResult } from '@/types';
import { decodePlaylistParam, encodePlaylist } from '@/lib/playlist-codec';
import { appError } from '@/lib/errors';
import type { AppError } from '@/lib/errors';
import { deezerFetchTrack, PREVIEW_FRESH_MS } from '@/lib/deezer';
import {
  clearProgress,
  getPlayedSessionId,
  getPlayerName,
  loadProgress,
  MAX_NAME_LENGTH,
  saveProgress,
  setPlayerName,
  type SavedProgress,
} from '@/lib/gameStorage';
import type { RoundState } from '@/lib/round-model';
import { GameShell } from '@/components/game/GameShell';
import { Round } from '@/components/game/Round';
import { Button } from '@/components/ui/Button';
import { RecapView } from './RecapView';

/** A fetched track and when its (expiring) preview URL was issued, or null if it can't be played. */
type CacheEntry = { track: Track | null; fetchedAt: number };

type PlayPhase =
  | { kind: 'bad-link'; error: AppError }
  | { kind: 'loading' }
  | { kind: 'empty' }
  | { kind: 'ready'; playCount?: number }
  | { kind: 'round'; index: number }
  | { kind: 'unplayable-notice'; index: number }
  | { kind: 'recap' };

const STEPS = [
  { icon: '▶', title: 'Listen', body: 'Each track starts as a 1-second clip.' },
  { icon: '🔍', title: 'Guess the song', body: 'Search by title or artist and pick a match.' },
  {
    icon: '🔓',
    title: 'Stuck? Hear more',
    body: 'Wrong guesses and "Hear more" unlock longer clips — you get 6 tries per track.',
  },
];

export function PlayPage() {
  const { code } = useParams<{ code?: string }>();
  const [searchParams] = useSearchParams();
  const dParam = searchParams.get('d');
  /** Storage key for this game's saved progress. */
  const gameKey = code ?? `d:${dParam ?? ''}`;

  const [playlist, setPlaylist] = useState<{ title?: string; trackIds: number[] } | null>(null);
  const [phase, setPhase] = useState<PlayPhase | null>(null);
  const [results, setResults] = useState<TrackResult[]>([]);
  /** Saved state of the round being resumed, handed to <Round> once. */
  const [resumeRound, setResumeRound] = useState<RoundState | undefined>(undefined);
  const [practice, setPractice] = useState(false);
  const [saved, setSaved] = useState<SavedProgress | null>(null);
  const [name, setName] = useState(() => getPlayerName());
  const [alreadyPlayed, setAlreadyPlayed] = useState(false);

  // Tracks are fetched one round at a time, not up front: Deezer preview URLs
  // expire ~15 minutes after they're issued, so a long game would otherwise
  // reach tracks whose clips no longer play.
  const cache = useRef(new Map<number, CacheEntry>());
  const inFlight = useRef(new Map<number, Promise<CacheEntry>>());
  const [, bumpCache] = useState(0);
  /** Invalidates async continuations when the game changes or the page unmounts. */
  const runToken = useRef(0);

  const loadTrack = useCallback((id: number, force = false): Promise<CacheEntry> => {
    const cached = cache.current.get(id);
    if (!force && cached && Date.now() - cached.fetchedAt < PREVIEW_FRESH_MS) return Promise.resolve(cached);
    const pending = inFlight.current.get(id);
    if (pending) return pending;

    const attempt = async (): Promise<Track | null> => {
      const track = await deezerFetchTrack(id);
      return track.previewUrl ? track : null;
    };
    const token = runToken.current;
    const request = attempt()
      .catch(() => attempt()) // one retry: a network blip shouldn't cost the player a track
      .catch(() => null)
      .then((track): CacheEntry => {
        // Keep the last good copy if a refresh failed; an expired clip can still be retried.
        const entry: CacheEntry =
          track === null && cached?.track ? cached : { track, fetchedAt: Date.now() };
        if (token === runToken.current) {
          cache.current.set(id, entry);
          bumpCache((n) => n + 1);
        }
        return entry;
      })
      .finally(() => inFlight.current.delete(id));
    inFlight.current.set(id, request);
    return request;
  }, []);

  // Used by RecapView to build results-share URLs
  const shareParam = useMemo(() => {
    if (!playlist) return '';
    try {
      return encodePlaylist(playlist);
    } catch {
      return '';
    }
  }, [playlist]);

  // Load the game definition (track ids only — no track data yet).
  useEffect(() => {
    const token = ++runToken.current;
    const alive = () => token === runToken.current;
    cache.current = new Map();
    inFlight.current = new Map();
    setPlaylist(null);
    setResults([]);
    setResumeRound(undefined);

    const begin = (pl: { title?: string; trackIds: number[] }, playCount?: number) => {
      if (pl.trackIds.length === 0) {
        setPhase({ kind: 'empty' });
        return;
      }
      setPlaylist(pl);
      const progress = loadProgress(code ?? `d:${dParam ?? ''}`, pl.trackIds);
      const played = !!code && getPlayedSessionId(code) !== null;
      setAlreadyPlayed(played);
      setSaved(progress);
      if (progress && progress.results.length === pl.trackIds.length) {
        // A finished run: go straight back to its recap.
        setResults(progress.results);
        setPractice(progress.practice);
        setPhase({ kind: 'recap' });
        return;
      }
      setPhase({ kind: 'ready', playCount });
    };

    if (code) {
      setPhase({ kind: 'loading' });
      fetch(`/api/games/${code}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((data: { title?: string | null; trackIds: number[]; playCount?: number }) => {
          if (alive()) begin({ title: data.title ?? undefined, trackIds: data.trackIds ?? [] }, data.playCount);
        })
        .catch(() => {
          if (alive()) {
            setPhase({
              kind: 'bad-link',
              error: appError('Game not found', 'This game link is invalid or has expired.', 'copy-link'),
            });
          }
        });
    } else {
      // Legacy inline encoding (?d=)
      const decoded = decodePlaylistParam(dParam);
      if (!decoded.ok) setPhase({ kind: 'bad-link', error: decoded.error });
      else begin(decoded.playlist);
    }

    return () => {
      runToken.current++;
    };
  }, [code, dParam]);

  const trackIds = playlist?.trackIds ?? [];
  const total = trackIds.length;
  const playlistTitle = playlist?.title;

  /** Go to playlist position `index` with `accumulated` results, recording unplayable tracks as we meet them. */
  const enterRound = async (index: number, accumulated: TrackResult[], isPractice: boolean, round?: RoundState) => {
    const token = runToken.current;
    setResults(accumulated);
    setResumeRound(round);
    saveProgress(gameKey, { trackIds, results: accumulated, round, practice: isPractice });
    if (index >= trackIds.length) {
      setPhase({ kind: 'recap' });
      return;
    }
    setPhase({ kind: 'round', index });
    const entry = await loadTrack(trackIds[index]);
    if (token !== runToken.current) return;
    if (entry.track === null) {
      const next: TrackResult[] = [...accumulated, { trackId: trackIds[index], outcome: 'unplayable' }];
      setResults(next);
      saveProgress(gameKey, { trackIds, results: next, practice: isPractice });
      setPhase({ kind: 'unplayable-notice', index });
      return;
    }
    // Warm the next track so advancing is instant.
    if (index + 1 < trackIds.length) void loadTrack(trackIds[index + 1]);
  };

  const startFresh = (isPractice: boolean) => {
    setPlayerName(name);
    setPractice(isPractice);
    void enterRound(0, [], isPractice);
  };

  const resume = () => {
    if (!saved) return;
    setPlayerName(name);
    setPractice(saved.practice);
    void enterRound(saved.results.length, saved.results, saved.practice, saved.round);
  };

  const playAgain = () => {
    clearProgress(gameKey);
    setSaved(null);
    setAlreadyPlayed(!!code && getPlayedSessionId(code) !== null);
    setResults([]);
    setPhase({ kind: 'ready' });
  };

  // While a round is in play, swap in a fresh preview URL before the current one expires.
  const roundTrackId = phase?.kind === 'round' ? trackIds[phase.index] : undefined;
  useEffect(() => {
    if (roundTrackId === undefined) return;
    const timer = setInterval(() => {
      const entry = cache.current.get(roundTrackId);
      if (entry && Date.now() - entry.fetchedAt >= PREVIEW_FRESH_MS) void loadTrack(roundTrackId, true);
    }, 30_000);
    return () => clearInterval(timer);
  }, [roundTrackId, loadTrack]);

  // The recap names every track that was played; after a resume some may not be loaded yet.
  useEffect(() => {
    if (phase?.kind !== 'recap') return;
    for (const r of results) {
      if ((r.outcome === 'won' || r.outcome === 'lost') && !cache.current.has(r.trackId)) void loadTrack(r.trackId);
    }
  }, [phase?.kind, results, loadTrack]);

  // --- Render phases -------------------------------------------------------

  if (!phase || phase.kind === 'loading') {
    return (
      <GameShell title={playlistTitle ?? 'Loading game…'}>
        <LoadingRows label="Loading game…" />
      </GameShell>
    );
  }

  if (phase.kind === 'bad-link') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-surface p-6">
        <div className="w-full max-w-md rounded-2xl border border-edge bg-panel p-8 text-center">
          <p aria-hidden="true" className="mb-3 text-3xl">
            🔗
          </p>
          <h1 className="mb-2 text-lg font-semibold text-ink">{phase.error.title}</h1>
          {phase.error.body && <p className="mb-6 text-sm text-ink-muted">{phase.error.body}</p>}
          <Link
            to="/create"
            className="inline-flex min-h-11 items-center rounded-lg border border-edge px-5 text-sm text-ink hover:bg-panel-hover"
          >
            Create your own playlist
          </Link>
        </div>
      </div>
    );
  }

  if (phase.kind === 'empty') {
    return (
      <GameShell title={playlistTitle}>
        <div className="rounded-2xl border border-edge bg-panel p-8 text-center">
          <h2 className="mb-2 font-semibold text-ink">This game has no tracks</h2>
          <p className="mb-6 text-sm text-ink-muted">
            The link is valid but the playlist is empty. Ask the creator to add songs and reshare.
          </p>
          <Link to="/create" className="text-sm text-accent hover:underline">
            Or create your own →
          </Link>
        </div>
      </GameShell>
    );
  }

  if (phase.kind === 'ready') {
    const playCountLabel =
      phase.playCount && phase.playCount > 0
        ? `${phase.playCount} ${phase.playCount === 1 ? 'person has' : 'people have'} played this game`
        : null;
    const subtitle = `${total} track${total === 1 ? '' : 's'}`;

    if (saved && saved.results.length < total) {
      return (
        <GameShell title={playlistTitle} subtitle={subtitle}>
          <div className="rounded-2xl border border-edge bg-panel p-6 text-center sm:p-8">
            <p className="text-sm font-semibold tracking-wide text-accent uppercase">Welcome back</p>
            <h2 className="mt-2 mb-2 text-2xl font-semibold text-ink">Pick up where you left off</h2>
            <p className="mb-6 text-sm text-ink-muted">
              You're on track {saved.results.length + 1} of {total}. Your guesses so far are saved.
            </p>
            <Button variant="primary" onClick={resume} className="w-full sm:w-auto sm:min-w-48">
              Resume game
            </Button>
            <p className="mt-3 text-xs text-ink-faint">Turn your sound on 🔊</p>
          </div>
        </GameShell>
      );
    }

    if (alreadyPlayed && code) {
      return (
        <GameShell title={playlistTitle} subtitle={subtitle}>
          <div className="rounded-2xl border border-edge bg-panel p-6 text-center sm:p-8">
            <p className="text-sm font-semibold tracking-wide text-accent uppercase">Already played</p>
            <h2 className="mt-2 mb-2 text-2xl font-semibold text-ink">Your score is on the board</h2>
            <p className="mb-6 text-sm text-ink-muted">
              See how you stack up, or play again for fun — your first score is the one that counts.
            </p>
            <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
              <Link
                to={`/dashboard/${code}`}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-ink px-6 text-sm font-semibold text-surface transition-colors hover:bg-white"
              >
                See the leaderboard
              </Link>
              <Button onClick={() => startFresh(true)}>Play again for fun</Button>
            </div>
            {playCountLabel && <p className="mt-4 text-xs text-ink-faint">{playCountLabel}</p>}
          </div>
        </GameShell>
      );
    }

    return (
      <GameShell title={playlistTitle} subtitle={subtitle}>
        <div className="rounded-2xl border border-edge bg-panel p-6 sm:p-8">
          <p className="text-center text-sm font-semibold tracking-wide text-accent uppercase">
            You've been challenged
          </p>
          <h2 className="mt-2 mb-6 text-center text-2xl font-semibold text-ink sm:mb-8">
            Guess each song from a tiny snippet
          </h2>

          <ol className="mx-auto mb-6 max-w-md space-y-4 sm:mb-8 sm:space-y-5">
            {STEPS.map((step, i) => (
              <li key={i} className="flex items-start gap-4">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-edge bg-surface text-base"
                >
                  {step.icon}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">{step.title}</span>
                  <span className="block text-sm text-ink-muted">{step.body}</span>
                </span>
              </li>
            ))}
          </ol>

          <form
            className="mx-auto max-w-md text-center"
            onSubmit={(event) => {
              event.preventDefault();
              startFresh(false);
            }}
          >
            {code && (
              <label className="mb-4 block text-left">
                <span className="mb-1.5 block text-sm font-medium text-ink">Your name</span>
                <input
                  type="text"
                  value={name}
                  maxLength={MAX_NAME_LENGTH}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Shown on the leaderboard (optional)"
                  autoComplete="nickname"
                  enterKeyHint="go"
                  className="w-full rounded-xl border border-edge bg-surface px-4 py-3 text-base text-ink placeholder:text-ink-faint focus:border-accent"
                />
              </label>
            )}
            <Button type="submit" variant="primary" className="w-full sm:w-auto sm:min-w-48">
              Start playing
            </Button>
            <p className="mt-3 text-xs text-ink-faint">Turn your sound on 🔊</p>
            {playCountLabel && <p className="mt-2 text-xs text-ink-faint">{playCountLabel}</p>}
          </form>
        </div>
      </GameShell>
    );
  }

  if (phase.kind === 'unplayable-notice') {
    return (
      <GameShell title={playlistTitle} subtitle={`Track ${phase.index + 1} of ${total}`}>
        <div className="space-y-6 rounded-2xl border border-edge bg-panel p-8 text-center">
          <p aria-hidden="true" className="text-3xl">
            ⊘
          </p>
          <p className="text-ink-muted">
            Track {phase.index + 1} can't be played right now (no preview available or it failed to load). It
            won't count against your score.
          </p>
          <Button variant="primary" onClick={() => void enterRound(phase.index + 1, results, practice)}>
            Continue
          </Button>
        </div>
      </GameShell>
    );
  }

  if (phase.kind === 'recap') {
    const tracksById = new Map<number, Track>();
    for (const [id, entry] of cache.current) if (entry.track) tracksById.set(id, entry.track);
    return (
      <RecapView
        playlistTitle={playlistTitle}
        results={results}
        tracksById={tracksById}
        shareParam={shareParam}
        gameCode={code}
        finishedEarly={results.some((r) => r.outcome === 'skipped')}
        practice={practice}
        onPlayAgain={playAgain}
      />
    );
  }

  // Active round
  const index = phase.index;
  const trackId = trackIds[index];
  const track = cache.current.get(trackId)?.track;
  const isLast = index === total - 1;
  const subtitle = `Track ${index + 1} of ${total}`;

  if (!track) {
    return (
      <GameShell title={playlistTitle} subtitle={subtitle}>
        <LoadingRows label="Loading track…" />
      </GameShell>
    );
  }

  /** End the run after the current round: unplayed tracks are recorded as skipped. */
  const finishEarly = (result: TrackResult) => {
    const remaining: TrackResult[] = trackIds.slice(index + 1).map((id) => ({ trackId: id, outcome: 'skipped' }));
    void enterRound(total, [...results, result, ...remaining], practice);
  };

  return (
    <GameShell title={playlistTitle} subtitle={subtitle}>
      <Round
        key={trackId}
        track={track}
        nextLabel={isLast ? 'See results' : 'Next track'}
        initialState={resumeRound}
        onStateChange={(round) => saveProgress(gameKey, { trackIds, results, round, practice })}
        refreshTrack={() => loadTrack(trackId, true).then((entry) => entry.track)}
        onResolved={(result) => void enterRound(index + 1, [...results, result], practice)}
        onFinishEarly={isLast ? undefined : finishEarly}
      />
    </GameShell>
  );
}

function LoadingRows({ label }: { label: string }) {
  return (
    <div className="space-y-3" aria-label={label}>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-xl bg-panel" />
      ))}
      <p className="text-center text-sm text-ink-muted">{label}</p>
    </div>
  );
}

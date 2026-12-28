import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Brand } from '@/components/ui/Brand';
import { Button } from '@/components/ui/Button';
import { getPlayedSessionId, loadStoredGames, resultsTokenFor, saveStoredGame, setPlayedSessionId } from '@/lib/gameStorage';

/** A token carried by the link itself: `#token=` (current) or `?token=` (older links). */
function tokenFromUrl(search: URLSearchParams): string {
  const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('token');
  return fromHash ?? search.get('token') ?? '';
}

interface TrackStat {
  trackId: number;
  title: string | null;
  artist: string | null;
  artUrl: string | null;
  winRate: number | null;
  avgAttemptsUsed: number | null;
}

interface LeaderboardEntry {
  name: string | null;
  wonTracks: number;
  playableTracks: number;
  points: number;
  completedAt: number;
  isYou: boolean;
}

interface ScoreBucket {
  pct: number;
  count: number;
}

interface ResultsData {
  gameTitle: string | null;
  trackCount: number;
  expiresAt: number | null;
  totalPlays: number;
  avgScore: number;
  scoreDistribution: ScoreBucket[];
  perTrack: TrackStat[];
  leaderboard: LeaderboardEntry[];
  maxPoints: number;
  viewer: 'creator' | 'player';
  createdAt: number;
}

function formatDate(ts: number): string {
  return new Date(ts * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

function SkeletonRow() {
  return <div className="h-14 animate-pulse rounded-[4px] border-2 border-dashed border-ink-faint/50 bg-panel/70" />;
}

export function DashboardResultsPage() {
  const { code } = useParams<{ code: string }>();
  const [searchParams] = useSearchParams();
  // Read once: the token is removed from the address bar after it has been saved.
  const [urlToken] = useState(() => tokenFromUrl(searchParams));

  const [data, setData] = useState<ResultsData | null>(null);
  const [error, setError] = useState<'403' | '404' | 'unknown' | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    const token = urlToken || resultsTokenFor(code) || '';
    const me = getPlayedSessionId(code);
    setData(null);
    setError(null);
    fetch(`/api/games/${code}/results${me ? `?me=${encodeURIComponent(me)}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => {
        if (r.status === 403) throw new Error('403');
        if (r.status === 404) throw new Error('404');
        if (!r.ok) throw new Error('unknown');
        return r.json() as Promise<ResultsData>;
      })
      .then((result) => {
        if (cancelled) return;
        if (urlToken) {
          // Remember access on this device, then take the token out of the URL so it
          // isn't left in history, screenshots or a copied address.
          if (result.viewer === 'creator') {
            if (!loadStoredGames().some((g) => g.code === code)) {
              saveStoredGame({
                code,
                creatorToken: urlToken,
                title: result.gameTitle ?? 'Untitled game',
                trackCount: result.trackCount,
                createdAt: result.createdAt,
              });
            }
          } else if (!getPlayedSessionId(code)) {
            setPlayedSessionId(code, urlToken);
          }
          window.history.replaceState(window.history.state, '', window.location.pathname);
        }
        setData(result);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message === '403' || e.message === '404' ? e.message : 'unknown');
      });
    return () => {
      cancelled = true;
    };
  }, [code, urlToken]);

  const playerUrl = code ? `${window.location.origin}/g/${code}` : '';

  const copyPlayerLink = async () => {
    try {
      await navigator.clipboard.writeText(playerUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  if (error === '403') {
    return (
      <div className="paper flex min-h-dvh items-center justify-center p-6">
        <div className="card taped w-full max-w-md p-8 text-center">
          <p className="mb-2 font-marker text-2xl text-ink">Results are locked</p>
          <p className="mb-6 text-sm text-ink-muted">
            You need to complete the game to view these results.
          </p>
          {code && (
            <Link
              to={`/g/${code}`}
              className="btn btn-primary"
            >
              Play the mixtape
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (error === '404') {
    return (
      <div className="paper flex min-h-dvh items-center justify-center p-6">
        <div className="card taped w-full max-w-md p-8 text-center">
          <p className="mb-2 font-marker text-2xl text-ink">Mixtape not found</p>
          <p className="mb-6 text-sm text-ink-muted">This mixtape has expired or the link is invalid.</p>
          <Link to="/create" className="btn btn-primary">
            Make a new mixtape
          </Link>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="paper flex min-h-dvh items-center justify-center p-6">
        <div className="card taped w-full max-w-md p-8 text-center">
          <p className="mb-2 font-marker text-2xl text-ink">Something went wrong</p>
          <p className="mb-6 text-sm text-ink-muted">Couldn't load results. Check your connection and try again.</p>
          <Button onClick={() => window.location.reload()}>Retry</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="paper flex min-h-dvh flex-col">
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 px-4 py-4 sm:px-6 sm:py-8">
        <header>
          <div className="flex items-center justify-between gap-4">
            <Brand />
            {data?.viewer === 'player' ? (
              <Link to={`/g/${code}`} className="shrink-0 text-sm font-bold text-ink underline">
                Back to game
              </Link>
            ) : (
              <Link to="/dashboard" className="shrink-0 text-sm font-bold text-ink underline">
                My mixtapes
              </Link>
            )}
          </div>
          {data && (
            <>
              <h1 className="mt-0.5 line-clamp-2 origin-left -rotate-1 font-marker text-[28px] leading-[1.15] text-ink sm:text-4xl">
                <span className="hl">{data.gameTitle ?? 'Untitled mixtape'}</span>
              </h1>
              <p className="mt-1 flex flex-wrap gap-x-3 font-mono text-sm text-ink-muted">
                <span>
                  Leaderboard · {data.trackCount} track{data.trackCount === 1 ? '' : 's'}
                </span>
                {data.expiresAt && <span>Available until {formatDate(data.expiresAt)}</span>}
              </p>
            </>
          )}
        </header>

        {!data ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }, (_, i) => (
              <SkeletonRow key={i} />
            ))}
          </div>
        ) : (
          <>
            {/* Hero stats */}
            <div className="grid grid-cols-2 gap-4 pr-1">
              <div className="card -rotate-1 p-4 text-center">
                <p className="eyebrow">Plays</p>
                <p className="font-marker text-5xl leading-tight text-ink tabular-nums">{data.totalPlays}</p>
              </div>
              <div className="card rotate-1 p-4 text-center">
                <p className="eyebrow">Average score</p>
                <p className="font-marker text-5xl leading-tight text-marker tabular-nums">
                  {data.totalPlays > 0 ? pct(data.avgScore) : '—'}
                </p>
              </div>
            </div>

            {/* Leaderboard */}
            {data.leaderboard.length > 0 && (
              <section>
                <p className="eyebrow">
                  {data.leaderboard.length} player{data.leaderboard.length === 1 ? '' : 's'}
                </p>
                <h2 className="mt-1 mb-2 font-marker text-2xl text-ink">
                  <span className="hl">Who knows their music?</span>
                </h2>
                <ol className="rows">
                  {data.leaderboard.map((entry, i) => (
                    <li
                      key={i}
                      className={`flex items-center gap-3 px-1 py-2.5 ${
                        entry.isYou ? 'bg-[linear-gradient(transparent_12%,var(--color-hi)_12%_88%,transparent_88%)]' : ''
                      }`}
                    >
                      <span
                        className={`w-8 shrink-0 text-center font-marker tabular-nums ${
                          i === 0 ? 'text-[26px] text-marker' : 'text-xl text-ink'
                        }`}
                      >
                        {i + 1}
                      </span>
                      <span className="flex min-w-0 flex-1 items-center gap-2 font-bold text-ink">
                        <span className="truncate">
                          {entry.name ?? <span className="font-normal text-ink-muted">Anonymous</span>}
                        </span>
                        {entry.isYou && (
                          <span className="shrink-0 rounded-full bg-ink px-2 py-0.5 text-[11px] tracking-wider text-white uppercase">
                            You
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-right font-mono">
                        <span className="block font-bold tabular-nums text-ink">
                          {entry.wonTracks}/{data.trackCount}
                        </span>
                        <span className="block text-[13px] tabular-nums text-ink-muted">{entry.points} pts</span>
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 font-mono text-[13px] text-ink-muted">
                  Most songs wins. Ties go to whoever needed fewer tries (a first-try guess is worth 6 points).
                </p>
              </section>
            )}

            {/* Per-track breakdown */}
            {data.perTrack.length > 0 && (
              <section>
                <p className="eyebrow">Hardest first</p>
                <h2 className="mt-1 mb-2 font-marker text-2xl text-ink">Track by track</h2>
                <ul className="rows">
                  {data.perTrack.map((track) => (
                    <li key={track.trackId} className="flex items-center gap-3 px-1 py-2.5">
                      {track.artUrl ? (
                        <img src={track.artUrl} alt="" className="art h-11 w-11" />
                      ) : (
                        <span className="art flex h-11 w-11 items-center justify-center text-ink-faint">♪</span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-ink">{track.title ?? `Track ${track.trackId}`}</p>
                        <p className="truncate text-[13px] text-ink-muted">{track.artist ?? ''}</p>
                      </div>
                      <div className="shrink-0 text-right font-mono">
                        <p className="font-bold tabular-nums text-ink">
                          {track.winRate !== null ? pct(track.winRate) : '—'}
                        </p>
                        <p className="text-[13px] text-ink-muted">
                          {track.avgAttemptsUsed !== null ? `${track.avgAttemptsUsed.toFixed(1)} avg tries` : ''}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Zero plays state */}
            {data.totalPlays === 0 && (
              <div className="rounded-[4px] border-2 border-dashed border-ink-muted p-8 text-center">
                <p className="mb-1 font-marker text-xl text-ink">No plays yet</p>
                <p className="text-sm text-ink-muted">Share your link to get started.</p>
              </div>
            )}

            {/* Share section */}
            <div className="card mr-1 p-4">
              <p className="mb-2 font-bold text-ink">Share with more friends</p>
              <p
                className="mb-3 min-w-0 truncate rounded-[2px] bg-hi/50 px-3 py-2 font-mono text-xs text-ink"
                title={playerUrl}
              >
                {playerUrl}
              </p>
              <Button variant="primary" onClick={() => void copyPlayerLink()} className="w-full">
                {copied ? 'Copied!' : 'Copy player link'}
              </Button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

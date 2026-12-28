import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Track, TrackResult } from '@/types';
import { buildRecapText, scoreLine } from '@/lib/recap';
import { buildResultsUrl } from '@/lib/playlist-codec';
import { getPlayerName, playerIdFor, setPlayedSessionId } from '@/lib/gameStorage';
import { GameShell } from '@/components/game/GameShell';
import { RecapGrid } from '@/components/game/RecapGrid';
import { Button } from '@/components/ui/Button';

interface RecapViewProps {
  playlistTitle?: string;
  results: TrackResult[];
  tracksById: Map<number, Track>;
  shareParam: string;
  gameCode?: string;
  finishedEarly?: boolean;
  /** A replay by someone whose first score is already recorded: nothing is submitted. */
  practice?: boolean;
  onPlayAgain: () => void;
}

type CopyKey = 'results' | 'link';
type SubmitStatus = 'idle' | 'saving' | 'saved' | 'failed';

/** POST the run, retrying transient failures. Resolves true once the server has accepted it. */
async function submitResults(code: string, sessionId: string, name: string, results: TrackResult[]): Promise<boolean> {
  const perTrack = results.map((r) => ({
    trackId: r.trackId,
    outcome: r.outcome,
    attemptsUsed: r.outcome === 'won' ? (r.winningAttempt ?? 1) : r.outcome === 'lost' ? 6 : 0,
  }));
  const body = JSON.stringify({ sessionId, name: name.trim() || undefined, perTrack });

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`/api/games/${code}/results`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (res.ok) return true;
      // The server won't change its mind about a rejected or rate-limited request.
      if (res.status >= 400 && res.status < 500) return false;
    } catch {
      // network error — retry
    }
    if (attempt < 3) await new Promise((r) => setTimeout(r, 600 * attempt));
  }
  return false;
}

export function RecapView({
  playlistTitle,
  results,
  tracksById,
  shareParam,
  gameCode,
  finishedEarly,
  practice,
  onPlayAgain,
}: RecapViewProps) {
  const [copiedKey, setCopiedKey] = useState<CopyKey | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>('idle');
  const submitting = useRef(false);

  const won = results.filter((r) => r.outcome === 'won').length;
  const firstTries = results.filter((r) => r.outcome === 'won' && r.winningAttempt === 1).length;

  // Short links share the game itself; legacy ?d= games carry their results in the URL.
  const resultsUrl = gameCode ? `${window.location.origin}/g/${gameCode}` : buildResultsUrl(shareParam, results);

  const submit = useCallback(async () => {
    if (!gameCode || practice || submitting.current) return;
    submitting.current = true;
    setSubmitStatus('saving');
    const id = playerIdFor(gameCode);
    const ok = await submitResults(gameCode, id, getPlayerName(), results);
    // Only a recorded score unlocks the leaderboard.
    if (ok) setPlayedSessionId(gameCode, id);
    setSubmitStatus(ok ? 'saved' : 'failed');
    submitting.current = false;
  }, [gameCode, practice, results]);

  // Record the run once on arrival (short-link games only).
  const submittedOnce = useRef(false);
  useEffect(() => {
    if (submittedOnce.current) return;
    submittedOnce.current = true;
    void submit();
  }, [submit]);

  const copy = async (key: CopyKey, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setCopyFailed(false);
      setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 2000);
    } catch {
      setCopyFailed(true);
    }
  };

  const played = results.filter((r) => r.outcome === 'won' || r.outcome === 'lost').length;
  const subtitle = finishedEarly
    ? `Ended early — ${played} of ${results.length} tracks played`
    : 'Game complete';

  return (
    <GameShell title={playlistTitle} subtitle={subtitle}>
      <div className="space-y-6">
        <div className="rounded-2xl border border-edge bg-panel p-6 text-center">
          <p className="text-sm text-ink-muted">Final score</p>
          <p className="my-1 text-4xl font-bold tabular-nums">
            <span className="gradient-text">{scoreLine(results)}</span>
          </p>
          <p className="text-sm text-ink-muted">
            {won === 0
              ? 'Brutal playlist. Demand a rematch.'
              : firstTries > 0
                ? `${firstTries} guessed on the first second. Show-off.`
                : 'Solid run — share your score below.'}
          </p>
        </div>

        <RecapGrid results={results} tracksById={tracksById} />

        {copyFailed && (
          <p role="alert" className="text-center text-sm text-danger">
            Couldn't access the clipboard — select and copy your score manually.
          </p>
        )}

        {gameCode && (
          <div className="rounded-2xl border border-edge bg-panel p-4 text-center">
            {practice ? (
              <p className="mb-3 text-xs text-ink-muted">
                Practice run — your first score is the one on the leaderboard.
              </p>
            ) : submitStatus === 'failed' ? (
              <div role="alert" className="mb-3">
                <p className="mb-2 text-sm text-danger">Couldn't save your score to the leaderboard.</p>
                <Button onClick={() => void submit()}>Try again</Button>
              </div>
            ) : null}
            {(practice || submitStatus === 'saved') && (
              <Link
                to={`/dashboard/${gameCode}`}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-ink px-6 text-sm font-semibold text-surface transition-colors hover:bg-white sm:w-auto"
              >
                See the leaderboard →
              </Link>
            )}
            {!practice && submitStatus === 'saving' && (
              <p className="text-sm text-ink-muted">Saving your score…</p>
            )}
          </div>
        )}

        <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <Button
            variant={gameCode ? 'secondary' : 'primary'}
            onClick={() => void copy('results', buildRecapText({ playlistTitle, results, shareUrl: resultsUrl }))}
          >
            {copiedKey === 'results' ? '✓ Copied' : 'Copy my score'}
          </Button>
          <Button onClick={() => void copy('link', resultsUrl)}>
            {copiedKey === 'link' ? '✓ Link copied' : gameCode ? 'Copy game link' : 'Copy results link'}
          </Button>
        </div>
        <p className="text-center text-xs text-ink-faint">
          Shares your score without spoiling the songs — friends can play from the link.
        </p>

        <div className="flex items-center justify-center gap-6 border-t border-edge pt-5">
          <button onClick={onPlayAgain} className="min-h-11 cursor-pointer text-sm text-ink-muted hover:text-ink">
            Play again
          </button>
          <Link to="/create" className="inline-flex min-h-11 items-center text-sm text-ink-muted hover:text-ink">
            Create your own game →
          </Link>
        </div>
      </div>
    </GameShell>
  );
}

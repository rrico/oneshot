import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Track, TrackResult } from '@/types';
import { buildRecapText, scoreLine } from '@/lib/recap';
import { buildResultsUrl } from '@/lib/playlist-codec';
import {
  getPlayerName,
  hasNamedScore,
  markScoreNamed,
  MAX_NAME_LENGTH,
  playerIdFor,
  setPlayedSessionId,
  setPlayerName,
} from '@/lib/gameStorage';
import { GameShell } from '@/components/game/GameShell';
import { RecapGrid } from '@/components/game/RecapGrid';
import { ScoreFigure } from '@/components/game/ScoreFigure';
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
  const [name, setName] = useState(() => getPlayerName());
  const [named, setNamed] = useState(() => !!gameCode && hasNamedScore(gameCode));
  const [nameStatus, setNameStatus] = useState<'idle' | 'saving' | 'failed'>('idle');

  const won = results.filter((r) => r.outcome === 'won').length;
  const firstTries = results.filter((r) => r.outcome === 'won' && r.winningAttempt === 1).length;

  // Short links share the game itself; legacy ?d= games carry their results in the URL.
  const resultsUrl = gameCode ? `${window.location.origin}/g/${gameCode}` : buildResultsUrl(shareParam, results);

  const submit = useCallback(async () => {
    if (!gameCode || practice || submitting.current) return;
    submitting.current = true;
    setSubmitStatus('saving');
    const id = playerIdFor(gameCode);
    const ok = await submitResults(gameCode, id, '', results);
    // Only a recorded score unlocks the leaderboard.
    if (ok) setPlayedSessionId(gameCode, id);
    setSubmitStatus(ok ? 'saved' : 'failed');
    submitting.current = false;
  }, [gameCode, practice, results]);

  /** Put a name on the run that `submit` recorded. */
  const saveName = async () => {
    if (!gameCode || name.trim() === '' || nameStatus === 'saving') return;
    setNameStatus('saving');
    const ok = await submitResults(gameCode, playerIdFor(gameCode), name, results);
    if (ok) {
      setPlayerName(name);
      markScoreNamed(gameCode);
      setNamed(true);
    }
    setNameStatus(ok ? 'idle' : 'failed');
  };

  // Record the run once on arrival, anonymously, so a player who leaves without
  // entering a name still counts (short-link games only).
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
        <div className="card taped mt-3 rotate-[0.5deg] px-4 py-6 text-center shadow-[4px_4px_0_var(--color-ink)]">
          <p className="eyebrow">Final score</p>
          <ScoreFigure score={scoreLine(results)} />
          <p className="mt-2 text-sm text-ink-muted">
            {won === 0
              ? 'Brutal playlist. Demand a rematch.'
              : firstTries > 0
                ? `${firstTries} guessed on the first second. Show-off.`
                : 'Solid run.'}
          </p>
        </div>

        <RecapGrid results={results} tracksById={tracksById} />

        {copyFailed && (
          <p role="alert" className="text-center text-sm text-danger">
            Couldn't access the clipboard — select and copy your score manually.
          </p>
        )}

        {gameCode && (
          <div className="text-center">
            {practice ? (
              <p className="mb-3 font-mono text-[13px] text-ink-muted">
                Practice run. Your first score stands.
              </p>
            ) : submitStatus === 'failed' ? (
              <div role="alert" className="mb-3">
                <p className="mb-2 text-sm text-danger">Couldn't save your score to the leaderboard.</p>
                <Button onClick={() => void submit()}>Try again</Button>
              </div>
            ) : null}
            {!practice && submitStatus === 'saved' && !named && (
              <form
                className="mb-3 space-y-2.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveName();
                }}
              >
                <input
                  type="text"
                  value={name}
                  maxLength={MAX_NAME_LENGTH}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your name"
                  aria-label="Your name"
                  autoComplete="nickname"
                  enterKeyHint="done"
                  className="field text-center"
                />
                <Button
                  type="submit"
                  variant="primary"
                  className="btn-big"
                  disabled={name.trim() === '' || nameStatus === 'saving'}
                >
                  {nameStatus === 'saving' ? 'Saving…' : 'Add to leaderboard'}
                </Button>
                {nameStatus === 'failed' && (
                  <p role="alert" className="text-sm text-danger">
                    Couldn't save your name. Try again.
                  </p>
                )}
              </form>
            )}
            {(practice || (submitStatus === 'saved' && named)) && (
              <Link to={`/dashboard/${gameCode}`} className="btn btn-primary btn-big">
                See the leaderboard
              </Link>
            )}
            {!practice && submitStatus === 'saving' && (
              <p className="font-mono text-sm text-ink-muted">Saving your score…</p>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <Button
            variant={gameCode ? 'secondary' : 'primary'}
            onClick={() => void copy('results', buildRecapText({ playlistTitle, results, shareUrl: resultsUrl }))}
          >
            {copiedKey === 'results' ? 'Copied' : 'Copy my score'}
          </Button>
          <Button onClick={() => void copy('link', resultsUrl)}>
            {copiedKey === 'link' ? 'Link copied' : gameCode ? 'Copy game link' : 'Copy results link'}
          </Button>
        </div>

        <div className="flex items-center justify-center gap-6 border-t-2 border-dashed border-ink-muted pt-4">
          <button onClick={onPlayAgain} className="min-h-11 cursor-pointer text-sm font-bold text-ink underline">
            Play again
          </button>
          <Link to="/create" className="inline-flex min-h-11 items-center text-sm font-bold text-ink underline">
            Make your own mixtape
          </Link>
        </div>
      </div>
    </GameShell>
  );
}

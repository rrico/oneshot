import { useCallback, useEffect, useRef, useState } from 'react';
import type { Track, TrackResult } from '@/types';
import {
  applyGuess,
  applySkip,
  initialRoundState,
  unlockedSeconds,
  winningAttempt,
  CLIP_SCHEDULE_SECONDS,
  FULL_CLIP_SECONDS,
  MAX_ATTEMPTS,
  type RoundState,
} from '@/lib/round-model';
import { audioEngine } from '@/lib/audio/engine';
import { useAudioClock } from '@/lib/audio/useAudioClock';
import { useShortcuts } from '@/lib/shortcuts/useShortcuts';
import { appError, type AppError } from '@/lib/errors';
import { Button } from '@/components/ui/Button';
import { AttemptLadder } from './AttemptLadder';
import { SnippetProgressBar } from './SnippetProgressBar';
import { MissedGuessesList } from './MissedGuessesList';
import { GuessCombobox } from './GuessCombobox';
import { RevealCard } from './RevealCard';
import { alreadyGuessed } from '@/lib/round-model';

interface RoundProps {
  track: Track;
  /** Label for the post-round primary action (e.g. "Next track", "See results"). */
  nextLabel: string;
  onResolved: (result: TrackResult) => void;
  /** End the whole game from the reveal screen; receives this round's result. */
  onFinishEarly?: (result: TrackResult) => void;
  /** Focus the guess box when the round starts. Defaults to on, except on touch devices
   *  where it would pop the keyboard over the play controls. */
  autoFocusGuess?: boolean;
  /** Resume a round already in progress (e.g. after a reload). Read once, on mount. */
  initialState?: RoundState;
  /** Called with every new state while the round is in play, so it can be saved. */
  onStateChange?: (state: RoundState) => void;
  /**
   * Fetch the track again for a fresh preview URL (they expire after ~15 minutes).
   * Used to recover automatically when a clip fails to start.
   */
  refreshTrack?: () => Promise<Track | null>;
}

const isTouchDevice = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

/**
 * One full Heardle round for one track: progressive snippets, guess/skip,
 * reveal, then an explicit advance (FR10-FR19).
 */
export function Round({
  track,
  nextLabel,
  onResolved,
  onFinishEarly,
  autoFocusGuess = !isTouchDevice(),
  initialState,
  onStateChange,
  refreshTrack,
}: RoundProps) {
  const [round, setRound] = useState<RoundState>(() => initialState ?? initialRoundState());
  const [playbackError, setPlaybackError] = useState<AppError | null>(null);
  const clock = useAudioClock();
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const unlocked = unlockedSeconds(round);
  const isResolved = round.status !== 'playing';
  /** Seconds the next attempt would add, or null on the final attempt (skip = give up). */
  const nextUnlockDelta =
    round.attemptIndex < MAX_ATTEMPTS - 1
      ? CLIP_SCHEDULE_SECONDS[round.attemptIndex + 1] - CLIP_SCHEDULE_SECONDS[round.attemptIndex]
      : null;

  // Reset round state and zero the audio clock when the track changes
  // (not on mount, which may be resuming a saved round).
  const mountedTrackId = useRef(track.id);
  useEffect(() => {
    if (mountedTrackId.current !== track.id) {
      mountedTrackId.current = track.id;
      setRound(initialRoundState());
    }
    setPlaybackError(null);
    audioEngine.reset();
    return () => audioEngine.reset();
  }, [track.id]);

  const playSnippet = useCallback(
    async (seconds?: number) => {
      setPlaybackError(null);
      const until = seconds ?? unlockedSeconds(roundRef.current);
      // An intentional stop()/reset() (e.g. advancing to the next track while
      // the clip is still buffering) rejects the pending play() with an
      // AbortError. That's not a playback failure — don't show the banner.
      const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';
      try {
        await audioEngine.playClip(track.previewUrl, until);
      } catch (error) {
        if (isAbort(error)) return;
        // Most likely the preview URL expired — get a fresh one and try once more.
        const fresh = await refreshTrackRef.current?.();
        if (fresh?.previewUrl && fresh.id === trackIdRef.current) {
          try {
            await audioEngine.playClip(fresh.previewUrl, until);
            return;
          } catch (retryError) {
            if (isAbort(retryError)) return;
          }
        }
        setPlaybackError(
          appError(
            "Can't play this clip",
            'The audio failed to start. Check your connection and retry.',
            'retry',
          ),
        );
      }
    },
    [track.previewUrl],
  );

  // Keep a ref of the round so playSnippet always reads the latest unlock.
  const roundRef = useRef(round);
  roundRef.current = round;
  const refreshTrackRef = useRef(refreshTrack);
  refreshTrackRef.current = refreshTrack;
  const trackIdRef = useRef(track.id);
  trackIdRef.current = track.id;

  /**
   * Unlock the next-longer window. If audio is already playing, keep it
   * going and just raise the boundary; otherwise play the longer snippet.
   */
  const advanceSnippet = useCallback(
    (seconds: number) => {
      if (audioEngine.getClock().isPlaying) {
        audioEngine.extendClip(seconds);
      } else {
        void playSnippet(seconds);
      }
    },
    [playSnippet],
  );

  const handleGuess = (guess: Track) => {
    if (isResolved) return;
    const next = applyGuess(round, guess, track);
    setRound(next);
    onStateChange?.(next);
    if (next.status !== 'playing') {
      // Win or lose, play everything the round had to offer.
      void playSnippet(FULL_CLIP_SECONDS);
    } else if (next.attemptIndex !== round.attemptIndex) {
      advanceSnippet(unlockedSeconds(next));
    }
  };

  const handleSkip = () => {
    if (isResolved) return;
    const next = applySkip(round);
    setRound(next);
    onStateChange?.(next);
    if (next.status === 'playing') {
      advanceSnippet(unlockedSeconds(next));
    } else {
      // Out of attempts: let them hear what it was.
      void playSnippet(FULL_CLIP_SECONDS);
    }
  };

  /** Pause if playing; otherwise resume mid-clip or (re)start the snippet. */
  const togglePlayback = useCallback(() => {
    const clk = audioEngine.getClock();
    if (clk.isPlaying) {
      audioEngine.pause();
      return;
    }
    if (clk.elapsed > 0 && clk.elapsed < unlockedSeconds(roundRef.current)) {
      audioEngine.resume().catch(() => void playSnippet());
    } else {
      void playSnippet();
    }
  }, [playSnippet]);

  const currentResult = (): TrackResult => ({
    trackId: track.id,
    outcome: round.status === 'won' ? 'won' : 'lost',
    winningAttempt: round.status === 'won' ? winningAttempt(round) : undefined,
  });

  const handleNext = () => {
    audioEngine.stop();
    onResolved(currentResult());
  };

  const handleEndGame = () => {
    audioEngine.stop();
    onFinishEarly?.(currentResult());
  };

  useEffect(() => {
    if (isResolved) nextButtonRef.current?.focus();
  }, [isResolved]);

  useShortcuts(
    'play',
    [
      { key: ' ', label: 'Space', description: 'Play / pause the snippet', handler: togglePlayback },
      { key: 's', label: 'S', description: 'Hear more (costs one attempt)', handler: handleSkip },
    ],
    !isResolved,
  );

  useShortcuts(
    'reveal',
    [
      { key: 'Enter', label: 'Enter', description: nextLabel, handler: handleNext, allowInInput: true },
      { key: 'ArrowRight', label: '→', description: nextLabel, handler: handleNext },
    ],
    isResolved,
  );

  return (
    <div className="space-y-5">
      <AttemptLadder attemptIndex={round.attemptIndex} status={round.status} />

      <SnippetProgressBar elapsed={clock.elapsed} unlocked={unlocked} isPlaying={clock.isPlaying} />

      {playbackError && (
        <div role="alert" className="card card-flat flex items-center justify-between gap-3 border-danger px-4 py-3">
          <div>
            <p className="text-sm font-bold text-danger">{playbackError.title}</p>
            {playbackError.body && <p className="text-xs text-ink-muted">{playbackError.body}</p>}
          </div>
          <Button onClick={() => void playSnippet()}>Retry</Button>
        </div>
      )}

      {isResolved ? (
        <div className="space-y-4">
          <RevealCard
            track={track}
            outcome={round.status === 'won' ? 'won' : 'lost'}
            attempt={round.status === 'won' ? winningAttempt(round) : undefined}
          />
          <div className="flex flex-wrap items-stretch gap-2.5">
            <Button
              variant="primary"
              onClick={togglePlayback}
              disabled={clock.isBuffering}
              aria-label={clock.isPlaying ? 'Pause the clip' : 'Play the clip'}
              className="w-[3.25rem] px-0"
            >
              <span aria-hidden="true">{clock.isBuffering ? '…' : clock.isPlaying ? '❚❚' : '▶'}</span>
            </Button>
            <button ref={nextButtonRef} onClick={handleNext} className="btn btn-accent flex-1">
              {nextLabel}
            </button>
            {onFinishEarly && (
              <Button variant="ghost" onClick={handleEndGame} className="w-full sm:w-auto">
                End game
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2.5 pb-2">
            <Button
              variant="primary"
              onClick={togglePlayback}
              disabled={clock.isBuffering}
              aria-label={clock.isPlaying ? 'Pause' : `Play ${unlocked}-second snippet`}
              className="min-h-[3.125rem] flex-[1_1_9.5rem]"
            >
              <span aria-hidden="true">{clock.isBuffering ? '…' : clock.isPlaying ? '❚❚' : '▶'}</span>
              {clock.isBuffering ? 'Buffering' : clock.isPlaying ? 'Pause' : `Play ${unlocked}s clip`}
            </Button>
            {nextUnlockDelta !== null ? (
              <Button
                onClick={handleSkip}
                aria-label={`Hear ${nextUnlockDelta} more seconds (costs one attempt)`}
                className="min-h-[3.125rem] flex-[1_1_8rem]"
              >
                Hear more +{nextUnlockDelta}s
              </Button>
            ) : (
              <Button onClick={handleSkip} className="min-h-[3.125rem] flex-[1_1_8rem]">
                Give up
              </Button>
            )}
          </div>
          <p aria-hidden="true" className="pt-1 text-[13px] font-bold text-ink">
            Your guess
          </p>
          <GuessCombobox
            onSelect={handleGuess}
            isAlreadyGuessed={(candidate) => alreadyGuessed(round, candidate)}
            onEmptySpace={togglePlayback}
            currentTrack={track}
            autoFocus={autoFocusGuess}
          />
          <p className="font-mono text-[13px] text-ink-muted">
            {MAX_ATTEMPTS - round.attemptIndex} {MAX_ATTEMPTS - round.attemptIndex === 1 ? 'try' : 'tries'} left
          </p>
          <MissedGuessesList guesses={round.missedGuesses} answer={track} />
        </div>
      )}
    </div>
  );
}

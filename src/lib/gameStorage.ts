import type { TrackResult } from '@/types';
import { MAX_ATTEMPTS, type RoundState } from '@/lib/round-model';

export interface StoredGame {
  code: string;
  creatorToken: string;
  title: string;
  trackCount: number;
  createdAt: number; // unix seconds
}

const GAMES_KEY = 'oneshot:games';

export function loadStoredGames(): StoredGame[] {
  try {
    const raw = localStorage.getItem(GAMES_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw) as unknown[];
    if (!Array.isArray(data)) return [];
    return data.filter(
      (g): g is StoredGame =>
        typeof g === 'object' &&
        g !== null &&
        typeof (g as StoredGame).code === 'string' &&
        typeof (g as StoredGame).creatorToken === 'string' &&
        typeof (g as StoredGame).title === 'string' &&
        typeof (g as StoredGame).trackCount === 'number' &&
        typeof (g as StoredGame).createdAt === 'number',
    );
  } catch {
    return [];
  }
}

export function saveStoredGame(game: StoredGame): void {
  try {
    const existing = loadStoredGames().filter((g) => g.code !== game.code);
    localStorage.setItem(GAMES_KEY, JSON.stringify([game, ...existing]));
  } catch {}
}

export function hasStoredGames(): boolean {
  try {
    const raw = localStorage.getItem(GAMES_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw) as unknown[];
    return Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}

// --- Player identity ---------------------------------------------------------

const PLAYER_ID_KEY = 'oneshot:player';
const PLAYER_NAME_KEY = 'oneshot:name';
export const MAX_NAME_LENGTH = 24;

function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  // Fallback for older environments
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * The id a result for `code` is submitted under. Stable per device and game,
 * so replaying never creates a second leaderboard row. Unrelated across games.
 */
export function playerIdFor(code: string): string {
  const key = `${PLAYER_ID_KEY}:${code}`;
  try {
    const existing = localStorage.getItem(key) ?? localStorage.getItem(`oneshot:played:${code}`);
    if (existing) return existing;
    const id = generateUUID();
    localStorage.setItem(key, id);
    return id;
  } catch {
    return generateUUID();
  }
}

export function getPlayerName(): string {
  try {
    return localStorage.getItem(PLAYER_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setPlayerName(name: string): void {
  try {
    const trimmed = name.trim().slice(0, MAX_NAME_LENGTH);
    if (trimmed) localStorage.setItem(PLAYER_NAME_KEY, trimmed);
    else localStorage.removeItem(PLAYER_NAME_KEY);
  } catch {}
}

/** Whether this device's score for `code` already has a name on the leaderboard. */
export function hasNamedScore(code: string): boolean {
  try {
    return localStorage.getItem(`oneshot:named:${code}`) !== null;
  } catch {
    return false;
  }
}

export function markScoreNamed(code: string): void {
  try {
    localStorage.setItem(`oneshot:named:${code}`, '1');
  } catch {}
}

/** Session id of this device's recorded result for `code`, or null if it hasn't finished one. */
export function getPlayedSessionId(code: string): string | null {
  try {
    return localStorage.getItem(`oneshot:played:${code}`);
  } catch {
    return null;
  }
}

export function setPlayedSessionId(code: string, sessionId: string): void {
  try {
    localStorage.setItem(`oneshot:played:${code}`, sessionId);
  } catch {}
}

// --- In-progress runs --------------------------------------------------------

export interface SavedProgress {
  /** Track ids of the game when the run started; a changed game invalidates the save. */
  trackIds: number[];
  /** One entry per finished track. All tracks present means the run is over. */
  results: TrackResult[];
  /** State of the round at results.length, once it has started (it may already be won or lost). */
  round?: RoundState;
  /** True if this device had already recorded a score when the run started. */
  practice: boolean;
}

const progressKey = (gameKey: string) => `oneshot:progress:${gameKey}`;

export function loadProgress(gameKey: string, trackIds: number[]): SavedProgress | null {
  try {
    const raw = localStorage.getItem(progressKey(gameKey));
    if (!raw) return null;
    const data = JSON.parse(raw) as SavedProgress;
    if (!Array.isArray(data.trackIds) || !Array.isArray(data.results)) return null;
    if (data.trackIds.length !== trackIds.length || data.trackIds.some((id, i) => id !== trackIds[i])) return null;
    if (data.results.length > trackIds.length) return null;
    if (data.results.some((r, i) => r?.trackId !== trackIds[i])) return null;
    const round = data.round;
    const roundOk =
      !!round &&
      Number.isInteger(round.attemptIndex) &&
      round.attemptIndex >= 0 &&
      round.attemptIndex < MAX_ATTEMPTS &&
      Array.isArray(round.missedGuesses) &&
      ['playing', 'won', 'lost'].includes(round.status);
    return { ...data, practice: data.practice === true, round: roundOk ? round : undefined };
  } catch {
    return null;
  }
}

export function saveProgress(gameKey: string, progress: SavedProgress): void {
  try {
    localStorage.setItem(progressKey(gameKey), JSON.stringify(progress));
  } catch {}
}

export function clearProgress(gameKey: string): void {
  try {
    localStorage.removeItem(progressKey(gameKey));
  } catch {}
}

// --- Results access ----------------------------------------------------------

/** The best token this device holds for a game's results: creator first, then its own play. */
export function resultsTokenFor(code: string): string | null {
  const created = loadStoredGames().find((g) => g.code === code);
  return created?.creatorToken ?? getPlayedSessionId(code);
}

import type { Track } from '@/types';
import { MAX_TITLE_LENGTH } from '@/lib/playlist-codec';

/**
 * Suggested names for a game. Players see the name before they start, so a
 * mixed playlist never gets a name built from its songs or artists (that would
 * give answers away). Only a playlist that is plainly *about* one or two
 * artists is named after them.
 */

/** Names for a playlist dominated by one artist. */
const SINGLE_ARTIST: Array<(artist: string) => string> = [
  (a) => `How Well Do You Know ${a}?`,
  (a) => `The ${a} Test`,
  (a) => `Name That ${a} Song`,
  (a) => `${a} in One Second`,
  (a) => `${a} Superfan Quiz`,
  (a) => `Only Real ${a} Fans`,
];

/** Names for a playlist split between two artists. */
const TWO_ARTISTS: Array<(a: string, b: string) => string> = [
  (a, b) => `${a} vs ${b}`,
  (a, b) => `${a} or ${b}?`,
  (a, b) => `${a} × ${b}`,
  (a, b) => `The ${a} & ${b} Showdown`,
];

/** Spoiler-free names for everything else. `n` is the track count. */
const MIXED: Array<(n: number) => string> = [
  () => 'One-Second Wonders',
  () => 'The Aux Cord Test',
  () => 'Intro Roulette',
  (n) => `${n} Songs, One Second Each`,
  () => 'Name That Tune',
  () => 'Press Play and Panic',
  () => 'Blink and You Miss It',
  () => 'The First-Note Challenge',
  (n) => `${n}-Track Throwdown`,
  () => 'Guess the Banger',
  () => 'Needle Drop',
  () => 'Know It in One',
];

function rankArtists(tracks: Track[]): Array<[artist: string, count: number]> {
  const counts = new Map<string, number>();
  for (const track of tracks) {
    const artist = track.artist.trim();
    if (artist) counts.set(artist, (counts.get(artist) ?? 0) + 1);
  }
  // Map preserves insertion order, so ties keep playlist order.
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * Every suggestion for this playlist, best first. Stable for a given playlist
 * so a re-render never changes the name under the user.
 */
export function playlistNameCandidates(tracks: Track[]): string[] {
  const n = tracks.length;
  const artists = rankArtists(tracks);
  const candidates: string[] = [];

  if (n >= 1 && artists.length >= 1 && artists[0][1] === n) {
    // Artist names are used exactly as the catalog writes them (ABBA, a-ha, AC/DC).
    candidates.push(...SINGLE_ARTIST.map((name) => name(artists[0][0])));
  } else if (n >= 4 && artists.length >= 2 && artists[1][1] >= 2 && (artists[0][1] + artists[1][1]) / n >= 0.7) {
    candidates.push(...TWO_ARTISTS.map((name) => name(artists[0][0], artists[1][0])));
  }

  // Start the generic names at a playlist-dependent offset so different games
  // don't all get the same first suggestion.
  const seed = tracks.reduce((sum, t) => (sum + t.id) % 9973, n);
  const generic = MIXED.map((name) => name(n)).filter((name) => n > 1 || !/^\d/.test(name));
  for (let i = 0; i < generic.length; i++) candidates.push(generic[(seed + i) % generic.length]);

  return candidates.filter((name) => name.length <= MAX_TITLE_LENGTH);
}

/** The `variant`-th suggestion (wrapping), so a "shuffle" button can cycle through them. */
export function generatePlaylistName(tracks: Track[], variant = 0): string {
  const candidates = playlistNameCandidates(tracks);
  return candidates[((variant % candidates.length) + candidates.length) % candidates.length];
}

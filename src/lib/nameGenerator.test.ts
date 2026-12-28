import { describe, expect, it } from 'vitest';
import type { Track } from '@/types';
import { generatePlaylistName, playlistNameCandidates } from './nameGenerator';

let nextId = 1;
const track = (artist: string, title = 'Some Song'): Track => ({
  id: nextId++,
  title,
  artist,
  album: '',
  artUrl: '',
  previewUrl: 'https://p',
  durationSec: 200,
});

describe('generatePlaylistName', () => {
  it('names a single-artist playlist after the artist, keeping their own capitalisation', () => {
    const tracks = [track('a-ha'), track('a-ha'), track('a-ha')];
    expect(generatePlaylistName(tracks)).toBe('How Well Do You Know a-ha?');
    expect(generatePlaylistName([track('ABBA')])).toContain('ABBA');
    expect(generatePlaylistName([track('AC/DC'), track('AC/DC')], 1)).toBe('The AC/DC Test');
  });

  it('uses both full names for a two-artist playlist', () => {
    const tracks = [track('Fleetwood Mac'), track('Fleetwood Mac'), track('The Rolling Stones'), track('The Rolling Stones')];
    expect(generatePlaylistName(tracks)).toBe('Fleetwood Mac vs The Rolling Stones');
  });

  it('never leaks song titles or artists for a mixed playlist', () => {
    const tracks = [track('Dua Lipa', 'Levitating'), track('Toto', 'Africa'), track('Blur', 'Song 2'), track('a-ha', 'Take On Me')];
    for (const name of playlistNameCandidates(tracks)) {
      for (const t of tracks) {
        expect(name).not.toContain(t.artist);
        expect(name.toLowerCase()).not.toContain(t.title.toLowerCase());
      }
    }
  });

  it('does not treat one repeat artist as a head-to-head', () => {
    const tracks = [track('Queen'), track('Queen'), track('Queen'), track('Lorde')];
    expect(generatePlaylistName(tracks)).not.toContain('Queen');
  });

  it('is stable for a playlist and cycles through distinct suggestions', () => {
    const tracks = [track('A'), track('B'), track('C')];
    const all = playlistNameCandidates(tracks);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeGreaterThan(5);
    expect(generatePlaylistName(tracks)).toBe(generatePlaylistName(tracks));
    expect(generatePlaylistName(tracks, 1)).not.toBe(generatePlaylistName(tracks, 0));
    expect(generatePlaylistName(tracks, all.length)).toBe(generatePlaylistName(tracks, 0));
  });

  it('avoids count-based names for a single track and always returns something', () => {
    expect(playlistNameCandidates([track('A')]).some((n) => /^1[ -]/.test(n))).toBe(false);
    expect(generatePlaylistName([])).toBeTruthy();
  });
});

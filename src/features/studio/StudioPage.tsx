import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Track } from '@/types';
import { encodePlaylist, MAX_TITLE_LENGTH, MAX_TRACKS } from '@/lib/playlist-codec';
import { generatePlaylistName } from '@/lib/nameGenerator';
import { saveStoredGame, hasStoredGames } from '@/lib/gameStorage';
import { audioEngine } from '@/lib/audio/engine';
import { deezerRefreshTrack } from '@/lib/deezer';
import { cn } from '@/lib/utils';
import { Dialog } from '@/components/ui/Dialog';
import { Round } from '@/components/game/Round';
import { RevealCard } from '@/components/game/RevealCard';
import { Button } from '@/components/ui/Button';
import { SearchPane } from './components/SearchPane';
import { PlaylistPane } from './components/PlaylistPane';
import { RecommendationsSection } from './components/RecommendationsSection';
import { ShareLinkBar } from './components/ShareLinkBar';
import type { TrackResult } from '@/types';

type ShareStatus = 'idle' | 'creating' | 'ready' | 'error';

const DRAFT_KEY = 'oneshot:studio:draft';

function loadDraft(): { title: string; tracks: Track[] } {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return { title: '', tracks: [] };
    const data = JSON.parse(raw) as { title?: unknown; tracks?: unknown };
    const tracks = Array.isArray(data.tracks)
      ? data.tracks.filter(
          (t): t is Track =>
            typeof t === 'object' &&
            t !== null &&
            typeof (t as Track).id === 'number' &&
            typeof (t as Track).title === 'string' &&
            typeof (t as Track).artist === 'string',
        )
      : [];
    return { title: typeof data.title === 'string' ? data.title : '', tracks };
  } catch {
    return { title: '', tracks: [] };
  }
}

export function StudioPage() {
  const [title, setTitle] = useState(() => loadDraft().title);
  const [tracks, setTracks] = useState<Track[]>(() => loadDraft().tracks);
  const [testTrack, setTestTrack] = useState<Track | null>(null);
  const [testResult, setTestResult] = useState<TrackResult | null>(null);

  const [shareStatus, setShareStatus] = useState<ShareStatus>('idle');
  const [shareCode, setShareCode] = useState<string | null>(null);
  const [creatorToken, setCreatorToken] = useState<string | null>(null);
  const [shareSnapshot, setShareSnapshot] = useState<string>('');
  const [awaitingTitleConfirm, setAwaitingTitleConfirm] = useState(false);
  const [showMyGames, setShowMyGames] = useState(false);
  /** Which suggested name the shuffle button is on. */
  const [nameVariant, setNameVariant] = useState(0);
  /** Phones show one pane at a time; large screens show both. */
  const [mobileTab, setMobileTab] = useState<'search' | 'playlist'>(() => (loadDraft().tracks.length > 0 ? 'playlist' : 'search'));

  const titleInputRef = useRef<HTMLInputElement>(null);

  // Check localStorage for existing games to show "My games" link
  useEffect(() => {
    setShowMyGames(hasStoredGames());
  }, []);

  // Persist draft on every change; clear when playlist is empty.
  useEffect(() => {
    try {
      if (tracks.length === 0) {
        localStorage.removeItem(DRAFT_KEY);
      } else {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ title, tracks }));
      }
    } catch {}
  }, [title, tracks]);

  const handleNewPlaylist = () => {
    setTitle('');
    setTracks([]);
    setAwaitingTitleConfirm(false);
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
  };

  const addedIds = useMemo(() => new Set(tracks.map((t) => t.id)), [tracks]);

  const currentSnapshot = useMemo(() => {
    if (tracks.length === 0) return '';
    try {
      return encodePlaylist({
        title: title.trim() === '' ? undefined : title.trim(),
        trackIds: tracks.map((t) => t.id),
      });
    } catch {
      return '';
    }
  }, [title, tracks]);

  // Reset share state when the playlist changes after a code was created
  const effectiveShareStatus: ShareStatus =
    shareStatus === 'ready' && shareSnapshot !== currentSnapshot ? 'idle' : shareStatus;
  const shortUrl =
    effectiveShareStatus === 'ready' && shareCode
      ? `${window.location.origin}/g/${shareCode}`
      : null;
  const effectiveCreatorToken = effectiveShareStatus === 'ready' ? creatorToken : null;

  const handleCreateLink = useCallback(async (): Promise<string | null> => {
    // Re-use existing code if the playlist hasn't changed
    if (shareStatus === 'ready' && shareSnapshot === currentSnapshot && shareCode) {
      return `${window.location.origin}/g/${shareCode}`;
    }

    // If no title and not yet awaiting confirmation: inject a generated name and prompt
    if (title.trim() === '' && !awaitingTitleConfirm) {
      setTitle(generatePlaylistName(tracks, nameVariant));
      setAwaitingTitleConfirm(true);
      // Scroll title input into view and focus it
      setTimeout(() => {
        titleInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      }, 50);
      return null;
    }

    setAwaitingTitleConfirm(false);
    setShareStatus('creating');
    try {
      const playlist = {
        title: title.trim() === '' ? undefined : title.trim(),
        trackIds: tracks.map((t) => t.id),
        tracks: tracks.map(({ id, title: t, artist, artUrl }) => ({ id, title: t, artist, artUrl })),
      };
      const res = await fetch('/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(playlist),
      });
      if (!res.ok) throw new Error('API error');
      const { code, creatorToken: token } = (await res.json()) as { code: string; creatorToken: string };
      setShareCode(code);
      setCreatorToken(token);
      setShareSnapshot(currentSnapshot);
      setShareStatus('ready');

      // Shared playlists shouldn't resurface as a draft in a future creation flow.
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}

      // Persist to localStorage for the My Games dashboard
      saveStoredGame({
        code,
        creatorToken: token,
        title: title.trim() || 'Untitled game',
        trackCount: tracks.length,
        createdAt: Math.floor(Date.now() / 1000),
      });
      setShowMyGames(true);

      return `${window.location.origin}/g/${code}`;
    } catch {
      setShareStatus('error');
      return null;
    }
  }, [shareStatus, shareSnapshot, shareCode, currentSnapshot, title, tracks, awaitingTitleConfirm, nameVariant]);

  const suggestName = () => {
    const next = title.trim() === '' ? nameVariant : nameVariant + 1;
    setNameVariant(next);
    setTitle(generatePlaylistName(tracks, next));
  };

  const addTrack = (track: Track) => {
    if (tracks.length >= MAX_TRACKS || addedIds.has(track.id)) return;
    setTracks((current) => [...current, track]);
    setAwaitingTitleConfirm(false);
  };

  /** Swap in a re-fetched copy of a track (its preview URL had expired). */
  const refreshTrack = useCallback(async (id: number): Promise<Track | null> => {
    const fresh = await deezerRefreshTrack(id);
    if (fresh) setTracks((current) => current.map((t) => (t.id === id ? fresh : t)));
    return fresh;
  }, []);

  const removeTrack = (index: number) => {
    setTracks((current) => current.filter((_, i) => i !== index));
    setAwaitingTitleConfirm(false);
  };

  const moveTrack = (from: number, to: number) => {
    setTracks((current) => {
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const openTestPlay = () => {
    audioEngine.stop();
    setTestResult(null);
    setTestTrack(tracks[Math.floor(Math.random() * tracks.length)] ?? null);
  };

  const mobileTabButton = (tab: 'search' | 'playlist', label: string) => (
    <button
      role="tab"
      aria-selected={mobileTab === tab}
      onClick={() => setMobileTab(tab)}
      className={cn(
        'flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors',
        mobileTab === tab ? 'bg-ink text-surface' : 'text-ink-muted hover:text-ink',
      )}
    >
      {label}
      {tab === 'playlist' && tracks.length > 0 && (
        <span
          key={tracks.length}
          className={cn(
            'count-pop rounded-full px-2 py-0.5 text-xs tabular-nums',
            mobileTab === tab ? 'bg-surface/15' : 'bg-accent/20 text-accent',
          )}
        >
          {tracks.length}
        </span>
      )}
    </button>
  );

  const closeTestPlay = () => {
    audioEngine.stop();
    setTestTrack(null);
    setTestResult(null);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="border-b border-edge">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6 sm:py-4">
          <Link to="/" className="shrink-0 text-sm font-bold tracking-tight text-ink-muted hover:text-ink">
            oneshot
          </Link>
          <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
            <input
              ref={titleInputRef}
              type="text"
              value={title}
              maxLength={MAX_TITLE_LENGTH}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Name your game"
              aria-label="Game name"
              enterKeyHint="done"
              className={cn(
                'w-full max-w-sm min-w-0 rounded-lg border bg-transparent px-3 py-1.5 text-center text-base font-medium text-ink placeholder:text-ink-faint focus:border-accent',
                awaitingTitleConfirm ? 'border-accent/60' : 'border-transparent hover:border-edge',
              )}
            />
            {tracks.length > 0 && (
              <button
                onClick={suggestName}
                aria-label="Suggest a name"
                title="Suggest a name"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-base text-ink-muted hover:bg-panel hover:text-ink"
              >
                <span aria-hidden="true">🎲</span>
              </button>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {showMyGames && (
              <Link to="/dashboard" className="hidden text-xs text-ink-muted hover:text-ink sm:inline">
                My games
              </Link>
            )}
            {tracks.length > 0 && (
              <button onClick={handleNewPlaylist} className="min-h-9 cursor-pointer text-xs text-ink-muted hover:text-ink">
                <span className="hidden sm:inline">New playlist</span>
                <span className="sm:hidden">New</span>
              </button>
            )}
            <span className="hidden text-xs text-ink-faint tabular-nums sm:inline">
              {tracks.length}/{MAX_TRACKS}
            </span>
          </div>
        </div>
      </header>

      {/* pb leaves room for the fixed tab bar on phones */}
      <main className="mx-auto grid min-h-0 w-full max-w-6xl gap-4 px-4 pt-4 pb-24 sm:px-6 lg:flex-1 lg:grid-cols-[2fr_3fr] lg:gap-6 lg:overflow-hidden lg:py-6">
        <div className={mobileTab === 'search' ? 'contents' : 'hidden lg:contents'}>
          <SearchPane onAdd={addTrack} addedIds={addedIds} />
        </div>

        <section
          aria-label="Your playlist"
          className={cn(
            'min-h-0 min-w-0 flex-col gap-4 overflow-hidden',
            mobileTab === 'playlist' ? 'flex' : 'hidden lg:flex',
          )}
        >
          <ShareLinkBar
            trackCount={tracks.length}
            shareStatus={effectiveShareStatus}
            shortUrl={shortUrl}
            creatorToken={effectiveCreatorToken}
            shareCode={shareCode}
            awaitingTitleConfirm={awaitingTitleConfirm}
            onCreateLink={handleCreateLink}
            onTestPlay={openTestPlay}
          />
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <PlaylistPane
              tracks={tracks}
              onRemove={removeTrack}
              onMove={moveTrack}
              onRefreshTrack={refreshTrack}
              onFindSongs={() => setMobileTab('search')}
            />
            <RecommendationsSection playlistTracks={tracks} addedIds={addedIds} onAdd={addTrack} />
          </div>
        </section>
      </main>

      <nav
        role="tablist"
        aria-label="Studio sections"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-edge bg-surface/95 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex max-w-md gap-2 rounded-2xl border border-edge bg-panel p-1">
          {mobileTabButton('search', 'Find songs')}
          {mobileTabButton('playlist', 'Your game')}
        </div>
      </nav>

      {testTrack && (
        <Dialog title="Test play" onClose={closeTestPlay} wide>
          {testResult ? (
            <div className="space-y-4">
              <RevealCard
                track={testTrack}
                outcome={testResult.outcome === 'won' ? 'won' : 'lost'}
                attempt={testResult.winningAttempt}
              />
              <p className="text-sm text-ink-muted">
                That's exactly what your friends will play — one round per track.
              </p>
              <div className="flex justify-end gap-3">
                <Button onClick={openTestPlay}>Try another track</Button>
                <Button variant="primary" onClick={closeTestPlay}>
                  Back to building
                </Button>
              </div>
            </div>
          ) : (
            <Round
              track={testTrack}
              nextLabel="Done"
              onResolved={setTestResult}
              refreshTrack={async () => {
                const fresh = await refreshTrack(testTrack.id);
                if (fresh) setTestTrack(fresh);
                return fresh;
              }}
            />
          )}
        </Dialog>
      )}
    </div>
  );
}

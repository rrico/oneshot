import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { hasStoredGames } from '@/lib/gameStorage';

export function LandingPage() {
  const [showMyGames, setShowMyGames] = useState(false);

  useEffect(() => {
    setShowMyGames(hasStoredGames());
  }, []);

  return (
    <div className="paper flex min-h-dvh flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-16">
        <p className="font-mono text-xs tracking-widest text-ink-muted uppercase">Side A</p>
        <h1 className="mt-2 mb-8 origin-left -rotate-2 font-marker text-6xl leading-none text-ink sm:text-8xl">
          <span className="hl">mixtape</span>
        </h1>
        <Link to="/create" className="btn btn-primary btn-big sm:w-auto sm:self-start sm:px-10">
          Make a mixtape
        </Link>
        {showMyGames && (
          <Link to="/dashboard" className="mt-4 self-start text-sm font-bold text-ink underline">
            Made one before? See your mixtapes
          </Link>
        )}
      </main>
      <footer className="px-4 py-6 font-mono text-xs text-ink-muted sm:px-6">Music previews by Deezer.</footer>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { hasStoredGames } from '@/lib/gameStorage';

const steps = [
  {
    title: 'Build',
    body: 'Search for songs, preview them, and put your mixtape together.',
  },
  {
    title: 'Share',
    body: 'Copy one link and drop it in the group chat.',
  },
  {
    title: 'Guess',
    body: 'Friends get six tries a song as longer clips unlock, then land on your leaderboard.',
  },
];

export function LandingPage() {
  const [showMyGames, setShowMyGames] = useState(false);

  useEffect(() => {
    setShowMyGames(hasStoredGames());
  }, []);

  return (
    <div className="paper flex min-h-dvh flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-16">
        <p className="font-mono text-xs tracking-widest text-ink-muted uppercase">Side A · a song-guessing game</p>
        <h1 className="mt-2 mb-5 origin-left -rotate-2 font-marker text-6xl leading-none text-ink sm:text-8xl">
          <span className="hl">mixtape</span>
        </h1>
        <p className="mb-8 max-w-xl text-lg text-ink-muted">
          Make a mixtape for your friends. They hear one second of each song. Can they name the whole tape?
        </p>
        <Link to="/create" className="btn btn-primary btn-big sm:w-auto sm:self-start sm:px-10">
          Make a mixtape
        </Link>
        {showMyGames ? (
          <Link to="/dashboard" className="mt-4 mb-10 self-start text-sm font-bold text-ink underline">
            Made one before? See your mixtapes
          </Link>
        ) : (
          <div className="mb-10" />
        )}

        <ol className="grid w-full gap-4 sm:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="card p-4">
              <span
                aria-hidden="true"
                className={`dot dot-sm mb-2 -rotate-6 ${index === 1 ? 'dot-hi' : index === 2 ? 'dot-red' : ''}`}
              >
                {index + 1}
              </span>
              <h2 className="mb-1 font-marker text-xl text-ink">{step.title}</h2>
              <p className="text-sm leading-relaxed text-ink-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </main>
      <footer className="px-4 py-6 font-mono text-xs text-ink-muted sm:px-6">Music previews by Deezer.</footer>
    </div>
  );
}

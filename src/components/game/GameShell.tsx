import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { VolumeControl } from './VolumeControl';
import { ShortcutOverlay } from '@/components/shortcuts/ShortcutOverlay';
import { useShortcuts } from '@/lib/shortcuts/useShortcuts';

interface GameShellProps {
  title?: string;
  subtitle?: string;
  children: ReactNode;
}

/** Centered play column (max ~660px) with the game header: title, progress, volume, shortcuts. */
export function GameShell({ title, subtitle, children }: GameShellProps) {
  const [showShortcuts, setShowShortcuts] = useState(false);

  useShortcuts('global', [
    { key: '?', label: '?', description: 'Show keyboard shortcuts', handler: () => setShowShortcuts((v) => !v) },
  ]);

  return (
    <div className="min-h-dvh bg-surface">
      <main className="mx-auto w-full max-w-2xl px-4 py-5 sm:px-6 sm:py-8">
        <header className="mb-5 flex items-center justify-between gap-4 sm:mb-8">
          <div className="min-w-0">
            <Link to="/" className="text-sm font-bold tracking-tight text-ink-muted hover:text-ink">
              oneshot
            </Link>
            {title && <h1 className="line-clamp-2 text-xl leading-tight font-semibold text-ink">{title}</h1>}
            {subtitle && <p className="text-sm text-ink-muted tabular-nums">{subtitle}</p>}
          </div>
          {/* Phones set volume with hardware buttons (iOS ignores web volume) and have no keyboard
              shortcuts, so on touch screens the title gets the whole header. */}
          <div className="flex shrink-0 items-center gap-4 pointer-coarse:hidden">
            <VolumeControl />
            <button
              onClick={() => setShowShortcuts(true)}
              aria-label="Keyboard shortcuts"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-edge text-sm text-ink-muted hover:text-ink"
            >
              ?
            </button>
          </div>
        </header>
        {children}
      </main>
      {showShortcuts && <ShortcutOverlay onClose={() => setShowShortcuts(false)} />}
    </div>
  );
}

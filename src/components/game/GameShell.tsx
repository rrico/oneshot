import { useState, type ReactNode } from 'react';
import { VolumeControl } from './VolumeControl';
import { Brand } from '@/components/ui/Brand';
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
    <div className="paper min-h-dvh">
      <main className="mx-auto w-full max-w-2xl px-4 py-4 sm:px-6 sm:py-8">
        <header className="mb-5 flex items-start justify-between gap-4 sm:mb-8">
          <div className="min-w-0">
            <Brand />
            {title && (
              <h1 className="mt-0.5 line-clamp-2 origin-left -rotate-1 font-marker text-[28px] leading-[1.15] text-ink sm:text-4xl">
                <span className="hl">{title}</span>
              </h1>
            )}
            {subtitle && <p className="mt-1 font-mono text-sm text-ink-muted tabular-nums">{subtitle}</p>}
          </div>
          {/* Phones set volume with hardware buttons (iOS ignores web volume) and have no keyboard
              shortcuts, so on touch screens the title gets the whole header. */}
          <div className="flex shrink-0 items-center gap-4 pt-1 pointer-coarse:hidden">
            <VolumeControl />
            <button
              onClick={() => setShowShortcuts(true)}
              aria-label="Keyboard shortcuts"
              className="dot dot-sm cursor-pointer hover:bg-hi"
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

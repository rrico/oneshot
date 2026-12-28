import type { Track } from '@/types';
import { cn } from '@/lib/utils';

interface RevealCardProps {
  track: Track;
  outcome: 'won' | 'lost';
  /** 1-based attempt the round was won on. */
  attempt?: number;
}

export function RevealCard({ track, outcome, attempt }: RevealCardProps) {
  return (
    <div
      className={cn(
        'card taped flex -rotate-[0.6deg] items-center gap-3.5 p-3.5',
        outcome === 'won' && 'win-pulse bg-[#fffbe0]',
      )}
    >
      {track.artUrl ? (
        <img src={track.artUrl} alt={`Album art for ${track.album}`} className="art h-[84px] w-[84px]" />
      ) : (
        <span className="art flex h-[84px] w-[84px] items-center justify-center text-2xl text-ink-faint">♪</span>
      )}
      <div className="min-w-0">
        <p className={cn('text-sm font-bold', outcome === 'won' ? 'text-success' : 'text-ink-muted')}>
          {outcome === 'won'
            ? `Got it on try ${attempt}${attempt === 1 ? '. One shot!' : ''}`
            : 'Out of tries. It was'}
        </p>
        <p className="line-clamp-2 font-marker text-2xl leading-[1.15] text-ink">{track.title}</p>
        <p className="truncate text-sm text-ink-muted">
          {track.artist}
          {track.album ? ` · ${track.album}` : ''}
        </p>
      </div>
    </div>
  );
}

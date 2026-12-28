import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

interface BrandProps {
  className?: string;
  /** Drop the "Side A" prefix on phones, for headers that share the row with other controls. */
  compact?: boolean;
}

/** The wordmark as it appears in page headers: a typed "SIDE A" and the name in red marker. */
export function Brand({ className, compact }: BrandProps) {
  return (
    <Link to="/" aria-label="mixtape home" className={cn('inline-flex shrink-0 items-baseline gap-1.5 py-1', className)}>
      <span aria-hidden="true" className={cn('font-mono text-[11px] tracking-widest text-ink-muted uppercase', compact && 'hidden sm:inline')}
      >
        Side A ·
      </span>
      <span className="inline-block -rotate-2 font-marker text-[15px] leading-none text-marker">mixtape</span>
    </Link>
  );
}

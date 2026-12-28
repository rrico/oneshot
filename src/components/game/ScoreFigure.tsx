interface ScoreFigureProps {
  /** A "won/total" score line, e.g. "3/4". */
  score: string;
}

/** The big score: wins scrawled in red marker, the total typed beside it. */
export function ScoreFigure({ score }: ScoreFigureProps) {
  const [won, total] = score.split('/');
  return (
    <p aria-label={`${won} out of ${total}`} className="mt-1 leading-none tabular-nums">
      <span aria-hidden="true" className="font-marker text-7xl text-marker">
        {won}
      </span>
      <span aria-hidden="true" className="ml-1 font-mono text-4xl font-bold text-ink-muted">
        /{total}
      </span>
    </p>
  );
}

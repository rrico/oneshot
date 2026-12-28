import { Link } from 'react-router-dom';

/** Last-resort boundary for unexpected crashes. Expected failures render inline states instead. */
export function RouteErrorBoundary() {
  return (
    <div className="paper flex min-h-dvh items-center justify-center p-6">
      <div className="card taped w-full max-w-md p-8 text-center">
        <h1 className="mb-2 font-marker text-2xl text-ink">Something went wrong</h1>
        <p className="mb-6 text-sm text-ink-muted">
          An unexpected error interrupted the game. Reloading usually fixes it.
        </p>
        <div className="flex justify-center gap-3">
          <button onClick={() => window.location.reload()} className="btn btn-primary">
            Reload
          </button>
          <Link to="/" className="btn">
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

import { Dialog } from '@/components/ui/Dialog';
import { getActiveBindings } from '@/lib/shortcuts/registry';

interface ShortcutOverlayProps {
  onClose: () => void;
}

const SCOPE_LABELS: Record<string, string> = {
  play: 'During a round',
  reveal: 'After a round',
  global: 'Anywhere',
};

export function ShortcutOverlay({ onClose }: ShortcutOverlayProps) {
  const groups = getActiveBindings();
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose}>
      <div className="space-y-5">
        {groups.map(({ scope, bindings }) => (
          <section key={scope}>
            <h3 className="eyebrow mb-2">
              {SCOPE_LABELS[scope] ?? scope}
            </h3>
            <ul className="space-y-1.5">
              {bindings.map((binding) => (
                <li key={`${scope}-${binding.label}-${binding.description}`} className="flex items-center justify-between gap-4 text-sm">
                  <span className="text-ink-muted">{binding.description}</span>
                  <kbd className="rounded-[3px] border-2 border-ink bg-surface px-2 py-0.5 font-mono text-xs font-bold">{binding.label}</kbd>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="font-mono text-xs text-ink-muted">
          Every shortcut also has an on-screen button. Keys are never the only way.
        </p>
      </div>
    </Dialog>
  );
}

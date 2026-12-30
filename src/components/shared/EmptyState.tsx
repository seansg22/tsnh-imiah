import type { LucideIcon } from 'lucide-react';

// what a page or list shows when it has nothing yet. compact: inside a dropdown, a card or a form
export function EmptyState({ Icon, title, hint, compact }: { Icon: LucideIcon; title: string; hint?: string; compact?: boolean }) {
  return (
    <div className={`flex flex-col items-center text-center ${compact ? 'gap-1.5 py-3' : 'gap-2 px-4 py-10'}`}>
      <span className={`shrink-0 flex items-center justify-center rounded-full bg-peachDark/15 text-peachDark ${compact ? 'size-9' : 'size-14'}`}>
        <Icon size={compact ? 18 : 26} strokeWidth={2.2} />
      </span>
      <p className="text-sm font-bold text-app-text">{title}</p>
      {hint && <p className="text-xs text-textMuted">{hint}</p>}
    </div>
  );
}

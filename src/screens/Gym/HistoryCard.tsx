import { useState, type ReactNode } from 'react';
import { ChevronDown, Pencil, Trash2, type LucideIcon } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { cardShadow } from '../../components/shared/cardStyle';

export interface Tile { Icon: LucideIcon; label: string; value: number; unit: string; bar?: number; over?: boolean } // bar: 0 to 1, over: past the limit, shown in red

// same look as an IMIAH food diary card: stat tiles, tap to slide the detail open
export function HistoryCard({ date, tiles, onEdit, onDelete, alwaysOpen, children }: { alwaysOpen?: boolean; date: string; tiles: Tile[]; onEdit: () => void; onDelete: () => void; children: ReactNode }) {
  const { t } = useLang();
  const [tapped, setOpen] = useState(false);
  const isOpen = alwaysOpen || tapped;
  return (
    <div onClick={() => setOpen(o => !o)} className={`fade-in ${alwaysOpen ? '' : 'cursor-pointer'} bg-surface rounded-2xl px-4 py-3 ${cardShadow}`}>
      <div className="flex items-center justify-between gap-2">
        {alwaysOpen ? (
          <span className="flex-1 text-sm font-bold text-app-text">{date}</span>
        ) : (
          <button type="button" aria-expanded={isOpen} className="flex flex-1 items-center gap-1 text-left text-sm font-bold text-app-text">
            {date}
            <ChevronDown size={16} strokeWidth={2.5} className={`text-textMuted transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        )}
        <span className="flex items-center gap-3">
          <button onClick={e => { e.stopPropagation(); onEdit(); }} aria-label={t('eat.edit')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
            <Pencil size={16} strokeWidth={2} />
          </button>
          <button onClick={e => { e.stopPropagation(); onDelete(); }} aria-label={t('eat.delete')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
            <Trash2 size={16} strokeWidth={2} />
          </button>
        </span>
      </div>
      <div className="mt-2.5 flex items-stretch gap-2">
        {tiles.map(({ Icon, label, value, unit, bar, over }) => (
          <div key={label} className={`min-w-0 rounded-2xl bg-peachLight/50 px-3 py-2 ${bar === undefined ? 'flex-1' : 'flex-[1.5]'}`}>
            <p className="flex items-center gap-1 text-peachDark">
              <Icon size={14} strokeWidth={2.5} className="shrink-0" />
              <span className="truncate text-[11px] font-semibold text-textMuted">{label}</span>
            </p>
            <p className={`mt-1.5 text-lg font-extrabold leading-none tabular-nums ${over ? 'text-red-500' : 'text-app-text'}`}>
              {value || '-'}<span className="ml-0.5 text-xs font-bold text-textMuted">{value ? unit : ''}</span>
            </p>
            {bar !== undefined && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-peachLight">
                <div className={`h-full rounded-full ${over ? 'bg-red-500' : 'bg-peachDark'}`} style={{ width: `${Math.min(bar, 1) * 100}%` }} />
              </div>
            )}
          </div>
        ))}
      </div>
      {/* the detail slides open: a grid row going from 0fr to 1fr animates the height */}
      <div className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`} aria-hidden={!isOpen}>
        <div className="overflow-hidden">
          <div className="pt-2.5">{children}</div>
        </div>
      </div>
    </div>
  );
}

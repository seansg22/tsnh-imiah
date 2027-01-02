// pieces shared by the Finance money forms
import { useRef, type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react';
import { useLang } from '../../i18n/langContext';
import { OTHER } from './useAccount';
import { cardShadow } from '../../components/shared/cardStyle';
import { ArrowRight, ChevronDown, Landmark, Send } from 'lucide-react';
import type { Bank } from '../../data/banks';

// the one save button at the bottom of every form
export const saveBtn = 'w-full h-10 rounded-full bg-peachLight text-app-text !shadow-none text-sm font-extrabold flex items-center justify-center gap-2 active:scale-95 transition-transform';

// every small box of a form: its name inside, lit while it is used
// card: a group of buttons, never lit. box: something typed or opened, lit while it is used
export const card = 'block rounded-2xl border border-peachLight bg-surface px-4 py-2';
export const box = `${card} transition-colors focus-within:border-peachDark`;
export const boxTitle = 'block text-xs font-bold text-textMuted';

export function Field({ title, children, ...input }: InputHTMLAttributes<HTMLInputElement> & { title: string; children?: ReactNode }) {
  return (
    <label className={box}>
      <span className={boxTitle}>{title}</span>
      <input {...input} className="w-full min-w-0 bg-transparent text-base font-extrabold tabular-nums text-app-text placeholder:font-semibold placeholder:text-textMuted/50 outline-none" />
      {children}
    </label>
  );
}

// the closed state of a dropdown: the same box, a tap opens the choices
export function Picker({ title, open, children, ...button }: ButtonHTMLAttributes<HTMLButtonElement> & { title: string; open: boolean }) {
  return (
    <button type="button" aria-expanded={open} {...button} className={`${box} w-full bg-origin-border text-left active:scale-[0.98]`}>
      <span className={boxTitle}>{title}</span>
      <span className="flex min-h-11 items-center gap-3">
        {children}
        <ChevronDown size={16} className={`shrink-0 text-textMuted transition-transform ${open ? 'rotate-180' : ''}`} />
      </span>
    </button>
  );
}

// shown as day/month/year; the phone's own picker lies unseen on top (seen, iOS draws it wider than the box)
// a row that scrolls sideways. A finger swipes it on its own; a mouse has no scrollbar here, so it drags or uses the wheel
function ScrollRow({ children }: { children: ReactNode }) {
  const moved = useRef(false); // a drag that ends on an item must not pick it
  return (
    <div
      className="-mx-2 flex cursor-grab select-none gap-1 overflow-x-auto"
      onWheel={e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}
      onPointerDown={() => { moved.current = false; }}
      onPointerMove={e => {
        if (e.pointerType !== 'mouse' || e.buttons !== 1 || !e.movementX) return;
        if (Math.abs(e.movementX) > 1) moved.current = true;
        e.currentTarget.scrollLeft -= e.movementX;
      }}
      onDragStart={e => e.preventDefault()}
      onClickCapture={e => { if (moved.current) e.stopPropagation(); }}
    >
      {children}
    </div>
  );
}

// where the money goes or comes from: logos in a row, a lime ring on the picked one
export function AccountRow({ title, accounts, value, onPick, other, children }: { title: string; accounts: { id: string; bank?: Bank; name: string }[]; value?: string; onPick: (id: string) => void; other?: boolean; children?: ReactNode }) {
  const { t } = useLang();
  const bubble = (id: string, name: string, picture: ReactNode) => (
    <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)} className="flex w-16 shrink-0 flex-col items-center gap-1 active:scale-95 transition-transform">
      <span className={`size-14 rounded-full border-2 p-0.5 transition-colors ${value === id ? 'border-peachDark' : 'border-transparent'}`}>{picture}</span>
      <span className={`w-full truncate text-center text-[11px] font-bold ${value === id ? 'text-app-text' : 'text-textMuted'}`}>{name}</span>
    </button>
  );
  return (
    <div role="group" aria-label={title} className={card}>
      <span className={`${boxTitle} mb-2`}>{title}</span>
      <ScrollRow>
        {accounts.map(a => bubble(a.id, a.name,
          // a white plate in every theme: the logos are drawn for a white background
          <span className="flex size-full items-center justify-center overflow-hidden rounded-full bg-[white] p-1.5">
            {a.bank?.logo ? <img src={a.bank.logo} alt="" draggable={false} className="max-h-full max-w-full object-contain" /> : <Landmark size={18} className="text-pageBottom" />}
          </span>,
        ))}
        {other && bubble(OTHER, t('bank.other'), <span className="flex size-full items-center justify-center rounded-full bg-peachLight text-app-text"><Send size={18} strokeWidth={2.4} /></span>)}
      </ScrollRow>
      {children}
    </div>
  );
}

export function DateField({ title, value, onChange, min, max, children }: { title: string; value: string; onChange: (v: string) => void; min?: string; max?: string; children?: ReactNode }) {
  return (
    <label className={`${box} relative`}>
      <span className={boxTitle}>{title}</span>
      <span className="flex items-center justify-between gap-2">
        <span className="text-base font-extrabold tabular-nums text-app-text">{value.split('-').reverse().join('/')}</span>
        <ChevronDown size={16} aria-hidden className="shrink-0 text-textMuted" />
      </span>
      <input type="date" value={value} min={min} max={max} onChange={e => e.target.value && onChange(e.target.value)} onClick={e => e.currentTarget.showPicker?.()} className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0" />
      {children}
    </label>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="fade-in rounded-2xl bg-red-500/10 px-4 py-2 text-center text-sm font-bold text-red-500">{children}</p> : null;
}

// small: inside a form row, where the normal plate would fill the whole box
export function Logo({ bank, small }: { bank?: Bank; small?: boolean }) {
  // a white plate in every theme: the logos are drawn for a white background
  return (
    <span className={`shrink-0 ${small ? 'w-7 h-5 rounded' : 'w-10 h-7 rounded-md'} bg-[white] flex items-center justify-center overflow-hidden p-0.5`}>
      {bank?.logo ? <img src={bank.logo} alt="" loading="lazy" className="max-w-full max-h-full object-contain" /> : <Landmark size={14} className="text-pageBottom" />}
    </span>
  );
}

// a short list of choices, all visible: one tap instead of a dropdown
export function Chips<T extends string | number>({ title, options, value, onChange, cols, hideTitle }: { title: string; hideTitle?: boolean; options: [T, string][]; value: T; onChange: (v: T) => void; cols: string }) {
  return (
    <div role="group" aria-label={title} className={hideTitle ? undefined : card}>
      {!hideTitle && <span className={`${boxTitle} mb-1`}>{title}</span>}
      <div className={`grid ${cols} gap-1 rounded-3xl p-1 ${hideTitle ? 'border border-peachLight bg-surface' : '-mx-2 bg-cream'}`}>
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`min-h-7 px-1 rounded-full text-xs font-extrabold active:scale-95 transition ${value === v ? 'bg-peachLight text-app-text' : 'text-textMuted'}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

// the one number the form is about, typed large
export function BigInput({ title, preview, ...input }: InputHTMLAttributes<HTMLInputElement> & { title: string; preview?: ReactNode }) {
  return (
    <div className="py-3 text-center">
      <label className="block">
        <span className={boxTitle}>{title}</span>
        <input {...input} placeholder="0" className="mx-auto mb-2 block w-4/5 border-b-2 border-peachDark/40 bg-transparent pb-1 text-center text-5xl font-extrabold tabular-nums text-app-text placeholder:text-textMuted/50 outline-none focus:border-peachDark" />
      </label>
      {preview && <div className="text-sm font-bold tabular-nums text-textMuted">{preview}</div>}
    </div>
  );
}

// one tap for the usual numbers, under the box it fills
export function Quick<T extends string | number>({ options, value, onPick }: { options: [T, string][]; value?: T; onPick: (v: T) => void }) {
  return (
    <div className="flex gap-2">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onPick(v)} className={`min-h-7 flex-1 rounded-full border text-xs font-extrabold tabular-nums active:scale-95 transition ${value === v ? 'border-peachLight bg-peachLight text-app-text' : 'border-peachLight text-textMuted'}`}>
          {text}
        </button>
      ))}
    </div>
  );
}

// the number the form leads to, set apart from the inputs
export function Result({ title, value }: { title: string; value: string }) {
  return (
    <p className="fade-in text-center text-sm font-bold text-textMuted">
      {title}: <span className="font-extrabold tabular-nums text-peachDark">{value}</span>
    </p>
  );
}

// the account being typed, drawn as the card it will be
export function BankCard({ bank, name, number, style }: { bank?: Bank; name: string; number: string; style?: CSSProperties }) {
  return (
    <div style={style} className={`relative flex h-44 flex-col justify-between overflow-hidden rounded-3xl border border-peachLight bg-surface p-5 ${cardShadow}`}>
      <span className="relative flex items-center gap-3">
        <Logo bank={bank} />
        <span className="truncate text-sm font-extrabold text-app-text">{bank?.name}</span>
      </span>
      <span className="relative truncate text-xl font-extrabold tracking-widest tabular-nums text-app-text">{number || '•••• •••• ••••'}</span>
      <span className="relative truncate text-sm font-extrabold text-peachDark">{name}</span>
    </div>
  );
}

// the top card of every form that changes something already saved: what it is and its number now
// next: what the number becomes on save. kept: the part of it that stays (0 to 1), drawn as a bar
export function FormHero({ logo, title, hint, name, value, sub, next, kept, style }: { style?: CSSProperties; logo?: ReactNode; title: string; hint?: string; name: string; value: string; sub?: string; next?: string; kept?: number }) {
  return (
    <div style={style} className={`relative overflow-hidden rounded-3xl border border-peachLight bg-surface px-4 py-3 ${cardShadow}`}>
      <div className="relative flex items-center gap-3">
        {logo}
        <span className="min-w-0 break-words">
          <span className="block text-sm font-extrabold text-app-text">{title}</span>
          {hint && <span className="block text-xs text-textMuted">{hint}</span>}
        </span>
      </div>
      <p className="mt-2 text-sm font-bold text-textMuted">{name}</p>
      <p className={`font-extrabold tabular-nums transition-all ${next ? 'text-sm text-textMuted' : 'text-2xl text-app-text'}`}>{value}</p>
      {next && (
        <p aria-live="polite" className={`fade-in flex items-center gap-1.5 text-2xl font-extrabold tabular-nums ${next.startsWith('-') ? 'text-red-500' : 'text-peachDark'}`}>
          <ArrowRight size={18} strokeWidth={3} aria-hidden />{next}
        </p>
      )}
      {kept !== undefined && (
        <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-peachLight">
          <div className="h-full rounded-full bg-peachDark transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(1, kept)) * 100}%` }} />
        </div>
      )}
      {sub && <p className={`text-sm font-extrabold tabular-nums ${sub.startsWith('-') ? 'text-red-500' : 'text-peachDark'}`}>{sub}</p>}
    </div>
  );
}

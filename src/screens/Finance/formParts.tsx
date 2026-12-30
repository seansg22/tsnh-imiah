// pieces shared by the Finance money forms
import type { InputHTMLAttributes, ReactNode } from 'react';
import { cardShadow } from '../../components/shared/cardStyle';
import { Landmark, Pencil } from 'lucide-react';
import type { Bank } from '../../data/banks';

export const label = 'block mb-1 text-sm font-extrabold text-app-text';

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
    <div role="group" aria-label={title}>
      {!hideTitle && <span className={label}>{title}</span>}
      <div className={`grid ${cols} gap-2`}>
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`min-h-9 px-1 rounded-full border text-sm font-extrabold active:scale-95 transition ${value === v ? 'border-peachDark bg-peachDark text-pageBottom' : 'border-peachLight bg-surface text-textMuted'}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

// the one number the form is about, typed large
export function BigInput({ title, preview, ...input }: InputHTMLAttributes<HTMLInputElement> & { title: string; preview?: string }) {
  return (
    <div className="rounded-2xl border border-peachLight bg-cream px-4 py-4 text-center focus-within:border-peachDark">
      <label className="block">
        <span className="inline-flex items-center gap-1 text-sm font-extrabold text-textMuted">{title}<Pencil size={12} strokeWidth={2.6} aria-hidden className="text-peachDark" /></span>
        <input {...input} placeholder="0" className="w-full bg-transparent text-center text-4xl font-extrabold tabular-nums text-app-text placeholder:text-textMuted outline-none" />
      </label>
      {preview && <p className="text-sm font-bold text-peachDark">{preview}</p>}
    </div>
  );
}

// the number the form leads to, set apart from the inputs
export function Result({ title, value }: { title: string; value: string }) {
  return (
    <div className="fade-in flex items-center justify-between gap-2 px-1">
      <p className="text-sm font-bold text-textMuted">{title}</p>
      <p className="text-sm font-extrabold tabular-nums text-peachDark">{value}</p>
    </div>
  );
}

// the top card of every form that changes something already saved: what it is and its number now
export function FormHero({ logo, title, hint, name, value, sub }: { logo?: ReactNode; title: string; hint?: string; name: string; value: string; sub?: string }) {
  return (
    <div className={`rounded-2xl border border-peachLight bg-surface px-4 py-3 ${cardShadow}`}>
      <div className="flex items-center gap-3">
        {logo}
        <span className="min-w-0 break-words">
          <span className="block text-sm font-extrabold text-app-text">{title}</span>
          {hint && <span className="block text-xs text-textMuted">{hint}</span>}
        </span>
      </div>
      <p className="mt-2 text-sm font-bold text-textMuted">{name}</p>
      <p className="text-2xl font-extrabold tabular-nums text-app-text">{value}</p>
      {sub && <p className={`text-sm font-extrabold tabular-nums ${sub.startsWith('-') ? 'text-red-500' : 'text-peachDark'}`}>{sub}</p>}
    </div>
  );
}

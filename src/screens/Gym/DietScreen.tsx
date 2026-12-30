import { useCallback, useEffect, useState } from 'react';
import { Calendar, Check, ChevronLeft, ChevronRight, Coffee, Dices, Flame, Lock, LockOpen, Plus, Search, Sparkles, Sunrise, Sun, UtensilsCrossed, X } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { pageBg } from '../../components/shared/cardStyle';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { DateInput } from '../../components/shared/DateInput';
import { HistoryCard } from './HistoryCard';
import { EmptyState } from '../../components/shared/EmptyState';
import { FIELD, useSaved, useSavedForm } from '../../hooks/useSaved';

import { addEntry, atOfDate, cleanExtras, dateTaken, dateValue, dayKcal, dishSub, extrasKcal, MAX_KCAL, onePerDay, rollDay, searchDishes, splitMatch, withCurrent, type Dish, type Entry } from '../../lib/gymFood';
import { LUNCH } from '../../data/gymLunch';
import { MORNING } from '../../data/gymMorning';
import { LUNCH_DRINKS, MORNING_DRINKS } from '../../data/gymDrinks';

// ponytail: the system pick is rollDay (lib/gymFood), it keeps morning + lunch under MAX_KCAL
// lunch list: src/data/gymLunch.ts, drinks: src/data/gymDrinks.ts (a separate pick from the food)
// every reel row has this height, empty or filled, so a slot never changes size
const ROW = 48; // a name (24px, or two small 16px lines) + its calories (16px)
const LONG = 30; // longer names use the small two-line size to fit ROW
const GLOW_MS = 1400; // how long a landed reel glows before it settles
const FILLER = 22; // rows that fly by before the result
const rand = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

// sparkles fly out from the result row when a reel lands
const BURST = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return { dx: Math.round(Math.cos(a) * 150), dy: Math.round(Math.sin(a) * 46) };
});

type Spin = { id: number; strip: Dish[] };

// the result is chosen by rollDay (it has to fit the calorie rule), the rows that fly by are random
function makeSpin(id: number, list: Dish[], result: Dish): Spin {
  const strip = Array.from({ length: FILLER }, () => rand(list));
  strip.push(result); // the result, at index FILLER
  return { id, strip };
}

// one row of text: the dish name and its calories
function Cell({ d, label, big, glow }: { d?: Dish; label?: string; big?: boolean; glow?: boolean }) {
  const size = d && d.en.length > LONG ? 'text-xs line-clamp-2' : `${big ? 'text-base' : 'text-sm'} line-clamp-1`;
  return (
    <div className="flex flex-col items-center justify-center px-8 text-center" style={{ height: ROW }}>
      <span className={!d ? 'text-sm font-medium text-textMuted/70' : `${size} ${big ? 'font-extrabold' : 'font-bold'} ${glow ? 'gym-pop text-peachDark' : 'text-app-text'}`}>{d ? d.en : label}</span>
      {d?.kcal ? <span className="text-xs font-semibold text-textMuted">~{d.kcal} kcal</span> : null}
    </div>
  );
}

// A slot. With a spin it rolls to the result. Without one it shows `value` (or `empty`) in the same frame the
// reel has once it lands, so a hand pick and a system pick look the same.
function Reel({ spin, value, empty, ms = 0, onDone }: { spin: Spin | null; value?: Dish; empty?: string; ms?: number; onDone?: () => void }) {
  const [go, setGo] = useState(false);
  const [moving, setMoving] = useState(!!spin);
  // the glow (highlight, sparkles) plays when a reel lands, then settles, so a hand pick and a system pick rest the same
  const [glow, setGlow] = useState(false);
  // the parent remounts this reel (key) for every spin, so state starts fresh
  useEffect(() => {
    if (!spin) return;
    const a = setTimeout(() => setGo(true), 40);
    const b = setTimeout(() => { setMoving(false); setGlow(true); onDone?.(); }, ms + 40);
    const c = setTimeout(() => setGlow(false), ms + 40 + GLOW_MS);
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c); };
  }, [spin, ms, onDone]);

  const y = go ? -FILLER * ROW : 0; // the single visible row ends on the result

  return (
    <div className="relative">
      <div className="relative overflow-hidden rounded-2xl bg-cream" style={{ height: ROW }}>
        {/* the frame: the only border, so nothing doubles up at the edges */}
        <div
          className={`absolute inset-0 rounded-2xl border-2 transition-all duration-500 ${
            glow
              ? 'border-peachDark bg-gradient-to-r from-peachLight/70 via-surface to-peachLight/70 shadow-[inset_0_0_14px_rgb(var(--c-peachDark)/0.35)]'
              : 'border-peachLight bg-surface/60'
          }`}
        />
        <ChevronRight
          size={18}
          strokeWidth={3}
          className={`absolute left-3 text-peachDark transition-opacity duration-500 ${glow ? 'opacity-100' : 'opacity-50'}`}
          style={{ top: (ROW - 18) / 2 }}
        />
        <ChevronLeft
          size={18}
          strokeWidth={3}
          className={`absolute right-3 text-peachDark transition-opacity duration-500 ${glow ? 'opacity-100' : 'opacity-50'}`}
          style={{ top: (ROW - 18) / 2 }}
        />

        {spin ? (
          <div style={{ height: ROW }}>
            <div
              className="relative"
              style={{
                transform: `translateY(${y}px)`,
                filter: moving ? 'blur(1.2px)' : 'none',
                transition: go
                  ? `transform ${ms}ms cubic-bezier(0.12, 0.65, 0.12, 1), filter 350ms`
                  : 'none',
              }}
            >
              {spin.strip.map((d, i) => {
                const isResult = i === FILLER;
                return <Cell key={i} d={d} big={isResult} glow={isResult && glow} />;
              })}
            </div>
          </div>
        ) : (
          <div className="relative">
            <Cell d={value} label={empty} big />
          </div>
        )}
      </div>

      {/* sparkles, outside the clipped window so they can fly out */}
      {glow && (
        <div className="absolute left-1/2 pointer-events-none" style={{ top: ROW / 2 }}>
          {BURST.map((b, i) => (
            <Sparkles
              key={i}
              size={14}
              strokeWidth={2.4}
              className="gym-burst absolute -ml-[7px] -mt-[7px] text-peachDark"
              style={{ ['--dx' as string]: `${b.dx}px`, ['--dy' as string]: `${b.dy}px` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// dish names are English only on this page (the labels around them still follow the language)
// a drink under a history meal, only when the entry has one (old entries do not)
function DrinkLine({ d }: { d: Dish }) {
  return (
    <div className="flex items-start gap-2 text-xs font-medium text-textMuted ml-[23px] mt-0.5">
      <Coffee size={13} strokeWidth={2.2} className="shrink-0 mt-[2px]" />
      <span>
        {d.en}
        {dishSub(d) && ` · ${dishSub(d)}`}
      </span>
    </div>
  );
}

// 'dad-' is the old sub app name: kept, users already have data under this key
const HISTORY_KEY = 'dad-eat-history';
const HISTORY_MAX = 20;

function loadHistory(): Entry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(raw) ? onePerDay(raw).slice(0, HISTORY_MAX) : [];
  } catch {
    return [];
  }
}

type Field = 'morning' | 'morningDrink' | 'lunch' | 'lunchDrink';
const REEL_MS: Record<Field, number> = { morning: 2400, morningDrink: 2900, lunch: 3400, lunchDrink: 3900 }; // staggered, the lunch drink lands last

// full page list with a search box (there are too many dishes for a select). Tap a dish to pick it.
function DishPicker({ title, options, current, optional, onPick, onClose }: { title: string; options: Dish[]; current?: Dish; optional?: boolean; onPick: (d?: Dish) => void; onClose: () => void }) {
  const { t } = useLang();
  const [q, setQ] = useState('');
  const shown = searchDishes(options, q);
  const row = 'w-full text-left rounded-2xl px-3 py-2 text-sm font-bold active:scale-[0.99] transition';

  return (
    <div className={`absolute inset-0 z-10 flex flex-col ${pageBg} fade-in`}>
      <div className="px-4 pb-2" style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}>
        <div className="flex items-start justify-between">
          <h1 className="text-2xl font-extrabold text-app-text">{title}</h1>
          <button onClick={onClose} aria-label={t('eat.close')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
            <X size={22} strokeWidth={2.4} />
          </button>
        </div>
        <div className="relative mt-3">
          <Search size={16} strokeWidth={2.4} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
          <input
            autoFocus
            value={q}
            onChange={ev => setQ(ev.target.value)}
            placeholder={t('eat.search')}
            className="w-full h-10 rounded-full border-2 border-peachLight bg-surface text-app-text text-sm font-bold pl-9 pr-3"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-4 flex flex-col gap-1.5" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
        {optional && !q.trim() && (
          <button onClick={() => onPick(undefined)} className={`${row} ${current ? 'bg-surface text-app-text' : 'bg-peachLight/70 text-peachDark'}`}>{t('eat.none')}</button>
        )}
        {/* index key: names can repeat, and a repeated key leaves stale rows behind when filtering */}
        {shown.map((d, i) => {
          const [before, hit, after] = splitMatch(d.en, q);
          return (
          <button key={i} onClick={() => onPick(d)} className={`${row} ${d.en === current?.en ? 'bg-peachLight/70 text-peachDark' : 'bg-surface text-app-text'}`}>
            {before}
            {hit && <mark className="rounded-sm bg-peach/30 text-peachDark">{hit}</mark>}
            {after}
            {dishSub(d) && <span className="block text-xs font-medium text-textMuted">{dishSub(d)}</span>}
          </button>
          );
        })}
        {shown.length === 0 && <EmptyState Icon={Search} title={t('eat.noMatch')} />}
      </div>
    </div>
  );
}

type FormError = 'eat.missing' | 'eat.nameMissing' | 'eat.dateTaken';
type Draft = { at: string } & Partial<Entry>; // a new record starts empty, save needs morning and lunch

// full page modal for a day's meals: a new record (date input, today by default) or an edit of a history entry
// (the date is shown but cannot change). Pick each dish by hand or let the system pick all of them.
// Save is always clickable, it shows an error instead when the form cannot be saved. Over MAX_KCAL only warns.
function EditModal({ entry, isNew, history, onSave, onClose }: { entry: Draft; isNew: boolean; history: Entry[]; onSave: (e: Entry) => void; onClose: () => void }) {
  const { t, lang } = useLang();
  const [draft, setDraft] = useSaved<Draft>(`${FIELD}draft`, entry);
  const [date, setDate] = useSaved(`${FIELD}date`, dateValue(entry.at));
  const [errors, setErrors] = useState<FormError[]>([]);
  const [picking, setPicking] = useSaved<Field | null>(`${FIELD}picking`, null); // the slot whose dish list is open
  const [spins, setSpins] = useState<Partial<Record<Field, Spin>>>({}); // a slot shows its reel after a system pick, until the user picks by hand
  const [rolling, setRolling] = useState(false);
  const [rolls, setRolls] = useSaved(`${FIELD}rolls`, 0);
  const [locks, setLocks] = useState<Partial<Record<Field, boolean>>>({}); // a locked slot keeps its dish on a roll
  const open = (Object.keys(REEL_MS) as Field[]).filter(f => !locks[f]); // in REEL_MS order: the last one lands last
  const total = dayKcal(draft);
  const done = useCallback(() => setRolling(false), []);

  function roll() {
    if (rolling || !open.length) return;
    setErrors([]);
    // a locked slot is a list of one, so the calorie rule plans the others around it
    const pool = (f: Field, list: Dish[]) => (locks[f] ? [draft[f] ?? { en: '', vi: '' }] : list);
    const r = rollDay({ morning: pool('morning', MORNING), morningDrink: pool('morningDrink', MORNING_DRINKS), lunch: pool('lunch', LUNCH), lunchDrink: pool('lunchDrink', LUNCH_DRINKS) }, Math.random, extrasKcal(draft.extras));
    const id = rolls + 1;
    setRolls(id);
    setDraft(d => ({ ...d, ...Object.fromEntries(open.map(f => [f, r[f]])) }));
    setSpins(Object.fromEntries(open.map(f => [f, makeSpin(id, SLOTS[f].list, r[f])])));
    setRolling(true);
  }

  function save() {
    const at = isNew ? atOfDate(date, entry.at) : entry.at;
    const found: FormError[] = [];
    const { morning, lunch } = draft;
    if (!morning || !lunch) return setErrors(['eat.missing']);
    const extras = cleanExtras(draft.extras);
    if (!extras) return setErrors(['eat.nameMissing']);
    if (isNew && dateTaken(history, at)) found.push('eat.dateTaken');
    if (found.length) return setErrors(found);
    onSave({ ...draft, morning, lunch, extras: extras.length ? extras : undefined, at });
  }

  const SLOTS: Record<Field, { label: string; Icon: React.ElementType; list: Dish[]; optional?: boolean }> = {
    morning: { label: t('eat.morning'), Icon: Sunrise, list: MORNING },
    morningDrink: { label: t('eat.drink'), Icon: Coffee, list: MORNING_DRINKS, optional: true },
    lunch: { label: t('eat.lunch'), Icon: Sun, list: LUNCH },
    lunchDrink: { label: t('eat.drink'), Icon: Coffee, list: LUNCH_DRINKS, optional: true },
  };

  const extras = draft.extras ?? [];
  function setExtras(next: Dish[]) {
    setErrors([]);
    setDraft(d => ({ ...d, extras: next }));
  }
  const setExtra = (i: number, patch: Partial<Dish>) => setExtras(extras.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const input = 'h-10 rounded-2xl border-2 border-peachLight bg-surface text-app-text text-sm font-bold px-3 placeholder:font-medium placeholder:text-textMuted/70';

  // a render function, not a component: a component declared here would remount on every change
  function pick(field: Field) {
    const { label, Icon } = SLOTS[field];
    const spin = spins[field];
    const locked = !!locks[field];
    return (
      <div>
        <span className="flex items-center gap-2 mb-1 text-sm font-extrabold text-app-text">
          <Icon size={15} strokeWidth={2.2} className="text-peachDark" />
          {label}
          {/* an empty meal cannot be locked (save needs it), an empty drink can: it stays "None" */}
          {(draft[field] || SLOTS[field].optional) && (
            <button
              onClick={() => {
                setLocks(l => ({ ...l, [field]: !locked }));
                setSpins(sp => ({ ...sp, [field]: undefined }));
              }}
              disabled={rolling}
              aria-label={t('eat.lock')}
              aria-pressed={locked}
              className={`ml-auto -my-2 p-2 active:scale-90 transition ${locked ? 'text-peachDark' : 'text-textMuted/60'}`}
            >
              {locked ? <Lock size={15} strokeWidth={2.4} /> : <LockOpen size={15} strokeWidth={2.4} />}
            </button>
          )}
        </span>
        <button
          onClick={() => setPicking(field)}
          disabled={rolling}
          className="block w-full text-left active:scale-[0.99] transition"
        >
          <Reel key={spin?.id ?? 0} spin={spin ?? null} value={draft[field]} empty={t(SLOTS[field].optional ? 'eat.none' : 'eat.choose')} ms={REEL_MS[field]} onDone={field === open[open.length - 1] ? done : undefined} />
        </button>
      </div>
    );
  }

  return (
    <div
      className={`fixed top-0 inset-x-0 mx-auto z-[100] flex flex-col ${pageBg} w-full max-w-[430px] fade-in`}
      style={{ height: '100dvh' }}
    >
      <div className="flex-1 overflow-y-auto px-4 pb-4" style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}>
        <div className="flex items-start justify-between">
          <h1 className="text-2xl font-extrabold text-app-text">{isNew ? t('eat.open') : t('eat.editTitle')}</h1>
          <button
            onClick={onClose}
            disabled={rolling}
            aria-label={t('eat.close')}
            className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition disabled:opacity-40 disabled:active:scale-100"
          >
            <X size={22} strokeWidth={2.4} />
          </button>
        </div>

        <div className="mt-3 flex flex-col gap-3">
          <div>
            <span className="flex items-center gap-2 mb-1 text-sm font-extrabold text-app-text">
              <Calendar size={15} strokeWidth={2.2} className="text-peachDark" />
              {t('eat.date')}
            </span>
            {isNew ? (
              <DateInput compact value={date} onChange={v => { setDate(v); setErrors([]); }} />
            ) : (
              <div className="rounded-2xl border-2 border-peachLight bg-surface/60 px-3 py-2 text-sm font-bold text-textMuted">
                {new Date(entry.at).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
              </div>
            )}
          </div>
          {pick('morning')}
          {pick('morningDrink')}
          {pick('lunch')}
          {pick('lunchDrink')}
          {/* its own section, apart from the four meal slots */}
          <div className="mt-2 pt-4 border-t border-peachLight/50 flex flex-col gap-2">
            <span className="flex items-center gap-2 text-sm font-extrabold text-app-text">
              <UtensilsCrossed size={15} strokeWidth={2.2} className="text-peachDark" />
              {t('eat.extra')}
              {extrasKcal(extras) > 0 && <span className="ml-auto text-xs text-peachDark">~{extrasKcal(extras)} kcal</span>}
            </span>
            {extras.map((d, i) => (
              <div key={i} className="flex items-center gap-2">
                <input value={d.en} onChange={ev => setExtra(i, { en: ev.target.value })} disabled={rolling} placeholder={t('eat.foodName')} aria-label={t('eat.foodName')} className={`${input} flex-1 min-w-0`} />
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={d.kcal ?? ''}
                  onChange={ev => setExtra(i, { kcal: ev.target.value ? Math.max(0, Math.round(Number(ev.target.value))) : undefined })}
                  disabled={rolling}
                  placeholder="kcal"
                  aria-label="kcal"
                  className={`${input} w-20`}
                />
                <button onClick={() => setExtras(extras.filter((_, j) => j !== i))} disabled={rolling} aria-label={t('eat.remove')} className="-mr-2 p-2 text-textMuted active:scale-90 transition">
                  <X size={18} strokeWidth={2.4} />
                </button>
              </div>
            ))}
            <button
              onClick={() => setExtras([...extras, { en: '', vi: '' }])}
              disabled={rolling}
              className="mt-2 h-10 shrink-0 rounded-full border-2 border-dashed border-peachLight text-peachDark text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition"
            >
              <Plus size={16} strokeWidth={2.6} />
              {t('eat.addFood')}
            </button>
          </div>
        </div>
      </div>

      {/* the total and the errors stay in sight above the buttons, however long the list is */}
      <div className="px-4 pt-2 flex flex-col gap-1">
        <div className={`text-center text-sm font-extrabold ${!rolling && total > MAX_KCAL ? 'text-red-500' : 'text-peachDark'}`}>
          {t('eat.totalDay', { kcal: rolling ? '-' : total, max: MAX_KCAL })}
        </div>
        {/* a warning only, a day over the limit can still be saved */}
        {!rolling && total > MAX_KCAL && <p role="alert" className="text-center text-xs font-bold text-red-500">{t('eat.tooMuch', { max: MAX_KCAL })}</p>}
        {errors.map(k => <p key={k} role="alert" className="text-center text-xs font-bold text-red-500">{t(k, { max: MAX_KCAL })}</p>)}
      </div>

      <div className="flex gap-2 px-4 pt-2" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
        <button
          onClick={roll}
          disabled={rolling || !open.length}
          className="disabled:opacity-40 relative overflow-hidden flex-1 h-10 rounded-full bg-surface border-2 border-peachDark text-peachDark text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition disabled:active:scale-100"
        >
          {rolling && <span className="gym-shine absolute inset-y-0 left-0 w-1/3 bg-peachDark/20" />}
          <Dices size={16} strokeWidth={2.4} className={`relative ${rolling ? 'animate-spin' : ''}`} />
          <span className="relative">{rolling ? t('eat.rolling') : rolls ? t('eat.again') : t('eat.go')}</span>
        </button>
        <button
          onClick={save}
          disabled={rolling}
          className="disabled:opacity-40 disabled:active:scale-100 flex-1 h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_6px_14px_rgb(var(--c-peachDark)/0.4)] active:scale-95 transition-transform"
        >
          <Check size={16} strokeWidth={2.6} />
          {t('eat.save')}
        </button>
      </div>

      {picking && (
        <DishPicker
          title={SLOTS[picking].label}
          options={withCurrent(SLOTS[picking].list, draft[picking])}
          current={draft[picking]}
          optional={SLOTS[picking].optional}
          onClose={() => setPicking(null)}
          onPick={dish => {
            setErrors([]);
            setDraft(d => ({ ...d, [picking]: dish }));
            setSpins(sp => ({ ...sp, [picking]: undefined }));
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}

export function DietScreen() {
  const { t, lang } = useLang();
  const [form, setForm] = useSavedForm<{ entry: Draft; isNew: boolean }>('diet.form');
  const [deleteAt, setDeleteAt] = useState<string | null>(null); // the entry waiting for "are you sure"
  const [history, setHistory] = useState<Entry[]>(loadHistory);

  useEffect(() => {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch { /* private mode: history just won't persist */ }
  }, [history]);

  return (
    <>
    <div className="fade-in px-4 pt-6 pb-32">
      <h1 className="text-2xl font-extrabold text-app-text">{t('nav.gymDiet')}</h1>
      <p className="text-sm text-textMuted mt-1">{t('eat.subtitle')}</p>

      <button
        onClick={() => setForm({ isNew: true, entry: { at: new Date().toISOString() } })}
        className="mt-3 w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_6px_14px_rgb(var(--c-peachDark)/0.4)] active:scale-95 transition-transform"
      >
        <Plus size={16} strokeWidth={2.6} />
        {t('eat.open')}
      </button>

      {history.length === 0 && <EmptyState Icon={UtensilsCrossed} title={t('eat.empty')} hint={t('eat.emptyHint')} />}
      {history.length > 0 && (
        <div className="mt-7">
          <h2 className="text-base font-extrabold text-app-text mb-2">{t('eat.history')}</h2>
          <div className="flex flex-col gap-2">
            {history.map(e => (
              <HistoryCard
                key={e.at}
                date={new Date(e.at).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                tiles={[
                  { Icon: Flame, label: t('eat.totalLabel'), value: dayKcal(e), unit: 'kcal', bar: dayKcal(e) / MAX_KCAL, over: dayKcal(e) > MAX_KCAL },
                  { Icon: Sunrise, label: t('eat.morning'), value: (e.morning.kcal ?? 0) + (e.morningDrink?.kcal ?? 0), unit: '' },
                  { Icon: Sun, label: t('eat.lunch'), value: (e.lunch.kcal ?? 0) + (e.lunchDrink?.kcal ?? 0), unit: '' },
                ]}
                onEdit={() => setForm({ entry: e, isNew: false })}
                onDelete={() => setDeleteAt(e.at)}
              >
                <div className="flex items-start gap-2 text-sm font-bold text-app-text">
                  <Sunrise size={15} strokeWidth={2.2} className="text-peachDark shrink-0 mt-[3px]" />
                  <span>
                    {e.morning.en}
                    {dishSub(e.morning) && <span className="text-xs font-medium text-textMuted"> · {dishSub(e.morning)}</span>}
                  </span>
                </div>
                {e.morningDrink && <DrinkLine d={e.morningDrink} />}
                <div className="flex items-start gap-2 text-sm font-bold text-app-text mt-1">
                  <Sun size={15} strokeWidth={2.2} className="text-peachDark shrink-0 mt-[3px]" />
                  <span>
                    {e.lunch.en}
                    {dishSub(e.lunch) && <span className="text-xs font-medium text-textMuted"> · {dishSub(e.lunch)}</span>}
                  </span>
                </div>
                {e.lunchDrink && <DrinkLine d={e.lunchDrink} />}
                {e.extras?.map((d, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm font-bold text-app-text mt-1">
                    <Plus size={15} strokeWidth={2.2} className="text-peachDark shrink-0 mt-[3px]" />
                    <span>
                      {d.en}
                      {dishSub(d) && <span className="text-xs font-medium text-textMuted"> · {dishSub(d)}</span>}
                    </span>
                  </div>
                ))}
              </HistoryCard>
            ))}
          </div>
        </div>
      )}
    </div>
    {/* outside the fade-in div: its transform would trap this fixed modal under the bottom bar */}
      {deleteAt && (
        <ConfirmDialog
          onConfirm={() => { setHistory(h => h.filter(x => x.at !== deleteAt)); setDeleteAt(null); }}
          onCancel={() => setDeleteAt(null)}
        />
      )}
      {form && (
        <EditModal
          entry={form.entry}
          isNew={form.isNew}
          history={history}
          onClose={() => setForm(null)}
          onSave={entry => {
            setHistory(h => (form.isNew ? addEntry(h, entry) : h.map(x => (x.at === entry.at ? entry : x))).slice(0, HISTORY_MAX));
            setForm(null);
          }}
        />
      )}
    </>
  );
}

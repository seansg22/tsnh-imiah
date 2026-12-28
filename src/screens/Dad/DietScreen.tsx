import { useCallback, useEffect, useRef, useState } from 'react';
import { Calendar, Check, ChevronLeft, ChevronRight, Coffee, Dices, Pencil, Plus, Search, Sparkles, Sunrise, Sun, Trash2, X } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { cardShadow, pageBg } from '../../components/shared/cardStyle';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { DateInput } from '../../components/shared/DateInput';

import { addEntry, atOfDate, dateTaken, dateValue, dayKcal, dishSub, MAX_KCAL, onePerDay, matchDish, rollDay, withCurrent, type Dish, type Entry } from '../../lib/dadFood';
import { LUNCH } from '../../data/dadLunch';
import { MORNING } from '../../data/dadMorning';
import { LUNCH_DRINKS, MORNING_DRINKS } from '../../data/dadDrinks';

// ponytail: the system pick is rollDay (lib/dadFood), it keeps morning + lunch under MAX_KCAL
// lunch list: src/data/dadLunch.ts, drinks: src/data/dadDrinks.ts (a separate pick from the food)
// The least height of a reel row. A reel grows to fit its tallest item once it spins, because on a small
// screen a long name wraps to two lines (measured in Reel).
const ROW = 44; // a name and its calories (morning food, drinks)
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
function Cell({ d, label, big, glow, minH }: { d?: Dish; label?: string; big?: boolean; glow?: boolean; minH: number }) {
  return (
    <div className="flex flex-col items-center justify-center px-8 py-1 text-center leading-tight" style={{ minHeight: minH }}>
      {/* the result row has its larger size from the start, so the measured height is the final one */}
      <span className={big ? `text-base font-extrabold ${glow ? 'dad-pop text-peachDark' : 'text-app-text'}` : 'text-sm font-bold text-app-text'}>{d ? d.en : label}</span>
      {d?.kcal ? <span className="text-xs font-semibold text-textMuted">~{d.kcal} kcal</span> : null}
    </div>
  );
}

// A slot. With a spin it rolls to the result. Without one it shows `value` (or `empty`) in the same frame the
// reel has once it lands, so a hand pick and a system pick look the same.
function Reel({ spin, value, empty, ms = 0, onDone, row = ROW }: { spin: Spin | null; value?: Dish; empty?: string; ms?: number; onDone?: () => void; row?: number }) {
  const [go, setGo] = useState(false);
  const [moving, setMoving] = useState(!!spin);
  // the glow (highlight, sparkles) plays when a reel lands, then settles, so a hand pick and a system pick rest the same
  const [glow, setGlow] = useState(false);
  const [rowH, setRowH] = useState(row); // the real row height: the tallest item, never under `row`
  const stripRef = useRef<HTMLDivElement>(null);

  // the parent remounts this reel (key) for every spin, so state starts fresh
  useEffect(() => {
    if (!spin) return;
    const a = setTimeout(() => {
      // measure the tallest item (a long name wraps on a small screen), then start the spin at that height
      let max = row;
      for (const c of Array.from(stripRef.current?.children ?? [])) max = Math.max(max, (c as HTMLElement).scrollHeight);
      setRowH(max);
      setGo(true);
    }, 40);
    const b = setTimeout(() => { setMoving(false); setGlow(true); onDone?.(); }, ms + 40);
    const c = setTimeout(() => setGlow(false), ms + 40 + GLOW_MS);
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c); };
  }, [spin, ms, onDone, row]);

  const y = go ? -FILLER * rowH : 0; // the single visible row ends on the result

  return (
    <div className="relative">
      <div className="relative overflow-hidden rounded-2xl bg-cream transition-[height] duration-200" style={spin ? { height: rowH } : { minHeight: row }}>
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
          style={spin ? { top: (rowH - 18) / 2 } : { top: '50%', marginTop: -9 }}
        />
        <ChevronLeft
          size={18}
          strokeWidth={3}
          className={`absolute right-3 text-peachDark transition-opacity duration-500 ${glow ? 'opacity-100' : 'opacity-50'}`}
          style={spin ? { top: (rowH - 18) / 2 } : { top: '50%', marginTop: -9 }}
        />

        {spin ? (
          <div style={{ height: rowH }}>
            <div
              ref={stripRef}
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
                return <Cell key={i} d={d} big={isResult} glow={isResult && glow} minH={rowH} />;
              })}
            </div>
          </div>
        ) : (
          <div className="relative">
            <Cell d={value} label={empty} big minH={row} />
          </div>
        )}
      </div>

      {/* sparkles, outside the clipped window so they can fly out */}
      {glow && (
        <div className="absolute left-1/2 pointer-events-none" style={{ top: rowH / 2 }}>
          {BURST.map((b, i) => (
            <Sparkles
              key={i}
              size={14}
              strokeWidth={2.4}
              className="dad-burst absolute -ml-[7px] -mt-[7px] text-peachDark"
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
  const shown = options.filter(d => matchDish(d, q));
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
        {shown.map(d => (
          <button key={d.en} onClick={() => onPick(d)} className={`${row} ${d.en === current?.en ? 'bg-peachLight/70 text-peachDark' : 'bg-surface text-app-text'}`}>
            {d.en}
            {dishSub(d) && <span className="block text-xs font-medium text-textMuted">{dishSub(d)}</span>}
          </button>
        ))}
        {shown.length === 0 && <p className="text-center text-sm text-textMuted mt-4">{t('eat.noMatch')}</p>}
      </div>
    </div>
  );
}

type FormError = 'eat.tooMuch' | 'eat.dateTaken';

// full page modal for a day's meals: a new record (date input, today by default) or an edit of a history entry
// (the date is shown but cannot change). Pick each dish by hand or let the system pick all of them.
// Save is always clickable, it shows an error instead when the day is over MAX_KCAL or the date already has a record.
function EditModal({ entry, isNew, history, onSave, onClose }: { entry: Entry; isNew: boolean; history: Entry[]; onSave: (e: Entry) => void; onClose: () => void }) {
  const { t, lang } = useLang();
  const [draft, setDraft] = useState(entry);
  const [date, setDate] = useState(dateValue(entry.at));
  const [errors, setErrors] = useState<FormError[]>([]);
  const [picking, setPicking] = useState<{ field: Field; label: string; list: Dish[]; optional?: boolean } | null>(null);
  const [spins, setSpins] = useState<Partial<Record<Field, Spin>>>({}); // a slot shows its reel after a system pick, until the user picks by hand
  const [rolling, setRolling] = useState(false);
  const [rolls, setRolls] = useState(0);
  const total = dayKcal(draft);
  const done = useCallback(() => setRolling(false), []);

  function roll() {
    if (rolling) return;
    setErrors([]);
    const r = rollDay({ morning: MORNING, morningDrink: MORNING_DRINKS, lunch: LUNCH, lunchDrink: LUNCH_DRINKS });
    const id = rolls + 1;
    setRolls(id);
    setDraft(d => ({ ...d, ...r }));
    setSpins({
      morning: makeSpin(id, MORNING, r.morning),
      morningDrink: makeSpin(id, MORNING_DRINKS, r.morningDrink),
      lunch: makeSpin(id, LUNCH, r.lunch),
      lunchDrink: makeSpin(id, LUNCH_DRINKS, r.lunchDrink),
    });
    setRolling(true);
  }

  function save() {
    const at = isNew ? atOfDate(date, entry.at) : entry.at;
    const found: FormError[] = [];
    if (total > MAX_KCAL) found.push('eat.tooMuch');
    if (isNew && dateTaken(history, at)) found.push('eat.dateTaken');
    if (found.length) return setErrors(found);
    onSave({ ...draft, at });
  }

  // a render function, not a component: a component declared here would remount on every change
  function pick({ label, Icon, field, list, optional }: { label: string; Icon: React.ElementType; field: Field; list: Dish[]; optional?: boolean }) {
    const spin = spins[field];
    return (
      <div>
        <span className="flex items-center gap-2 mb-1 text-sm font-extrabold text-app-text">
          <Icon size={15} strokeWidth={2.2} className="text-peachDark" />
          {label}
        </span>
        <button
          onClick={() => setPicking({ field, label, list, optional })}
          disabled={rolling}
          className="block w-full text-left active:scale-[0.99] transition"
        >
          <Reel key={spin?.id ?? 0} spin={spin ?? null} value={draft[field]} empty={t('eat.none')} ms={REEL_MS[field]} row={ROW} onDone={field === 'lunchDrink' ? done : undefined} />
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

        <div className={`mt-3 bg-surface rounded-3xl p-3 flex flex-col gap-3 ${cardShadow}`}>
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
          <div className="h-px bg-gradient-to-r from-transparent via-peachLight to-transparent" />
          {pick({ label: t('eat.morning'), Icon: Sunrise, field: 'morning', list: MORNING })}
          {pick({ label: t('eat.drink'), Icon: Coffee, field: 'morningDrink', list: MORNING_DRINKS, optional: true })}
          <div className="h-px bg-gradient-to-r from-transparent via-peachLight to-transparent" />
          {pick({ label: t('eat.lunch'), Icon: Sun, field: 'lunch', list: LUNCH })}
          {pick({ label: t('eat.drink'), Icon: Coffee, field: 'lunchDrink', list: LUNCH_DRINKS, optional: true })}
          <div className={`text-center text-sm font-extrabold ${!rolling && total > MAX_KCAL ? 'text-red-500' : 'text-peachDark'}`}>
            {t('eat.totalDay', { kcal: rolling ? '-' : total, max: MAX_KCAL })}
          </div>
          {errors.map(k => <p key={k} role="alert" className="text-center text-xs font-bold text-red-500">{t(k, { max: MAX_KCAL })}</p>)}
        </div>
      </div>

      <div className="flex gap-2 px-4 pt-2" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
        <button
          onClick={roll}
          disabled={rolling}
          className="relative overflow-hidden flex-1 h-10 rounded-full bg-surface border-2 border-peachDark text-peachDark text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition disabled:active:scale-100"
        >
          {rolling && <span className="dad-shine absolute inset-y-0 left-0 w-1/3 bg-peachDark/20" />}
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
          title={picking.label}
          options={withCurrent(picking.list, draft[picking.field])}
          current={draft[picking.field]}
          optional={picking.optional}
          onClose={() => setPicking(null)}
          onPick={dish => {
            setErrors([]);
            setDraft(d => ({ ...d, [picking.field]: dish }));
            setSpins(sp => ({ ...sp, [picking.field]: undefined }));
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}

export function DietScreen() {
  const { t, lang } = useLang();
  const [form, setForm] = useState<{ entry: Entry; isNew: boolean } | null>(null); // a new record starts with a system pick for today
  const [deleteAt, setDeleteAt] = useState<string | null>(null); // the entry waiting for "are you sure"
  const [history, setHistory] = useState<Entry[]>(loadHistory);

  useEffect(() => {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch { /* private mode: history just won't persist */ }
  }, [history]);

  return (
    <>
    <div className="fade-in px-4 pt-6 pb-32">
      <h1 className="text-2xl font-extrabold text-app-text">{t('nav.dadDiet')}</h1>
      <p className="text-sm text-textMuted mt-1">{t('eat.subtitle')}</p>

      <button
        onClick={() => setForm({ isNew: true, entry: { at: new Date().toISOString(), ...rollDay({ morning: MORNING, morningDrink: MORNING_DRINKS, lunch: LUNCH, lunchDrink: LUNCH_DRINKS }) } })}
        className="mt-3 w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_6px_14px_rgb(var(--c-peachDark)/0.4)] active:scale-95 transition-transform"
      >
        <Plus size={16} strokeWidth={2.6} />
        {t('eat.open')}
      </button>

      {history.length > 0 && (
        <div className="mt-7">
          <h2 className="text-base font-extrabold text-app-text mb-2">{t('eat.history')}</h2>
          <div className="flex flex-col gap-2">
            {history.map(e => (
              <div key={e.at} className={`fade-in bg-surface rounded-2xl px-4 py-3 ${cardShadow}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-textMuted">
                    {new Date(e.at).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                    {dayKcal(e) > 0 && <span className="font-extrabold text-peachDark"> · {t('eat.total', { kcal: dayKcal(e) })}</span>}
                  </span>
                  <span className="flex items-center gap-3">
                    <button
                      onClick={() => setForm({ entry: e, isNew: false })}
                      aria-label={t('eat.edit')}
                      className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition"
                    >
                      <Pencil size={16} strokeWidth={2} />
                    </button>
                    <button
                      onClick={() => setDeleteAt(e.at)}
                      aria-label={t('eat.delete')}
                      className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition"
                    >
                      <Trash2 size={16} strokeWidth={2} />
                    </button>
                  </span>
                </div>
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
              </div>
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

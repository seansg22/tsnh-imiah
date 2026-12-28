import { useCallback, useEffect, useState } from 'react';
import { Check, Dices, Minus, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { cardShadow } from '../../components/shared/cardStyle';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { DateInput } from '../../components/shared/DateInput';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { addEntry, atOfDate, dateValue } from '../../lib/dadFood';
import { ACTIVE, EMPTY, EXERCISES, rollWorkout, ROUND, SESSION_MIN, START, workoutKcal, type Workout } from '../../lib/dadWorkout';

const BODY = [['weight', 'kg'], ['height', 'cm'], ['age', '']] as const;
type Field = Exclude<keyof Workout, 'at'>;
const HISTORY_KEY = 'dad-workout-history';
const FILLER = 22; // numbers that fly by before the result
const REEL_ROW = 34; // px, the inside of a h-9 box
const REEL_MS = 1600; // the first reel; each next one lands 500ms later
const GLOW_MS = 1400; // how long a landed reel glows before the input shows again
// sparkles fly out when a reel lands
const BURST = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return { dx: Math.round(Math.cos(a) * 48), dy: Math.round(Math.sin(a) * 30) };
});
const STEP = 5; // +/- buttons; type in the box for an exact number

function loadHistory(): Workout[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.map(e => ({ ...EMPTY, ...e })) : [];
  } catch {
    return [];
  }
}

const formatDay = (at: string, lang: string) =>
  new Date(at).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });

// the Diet page reel, for a number: it covers the input while it rolls and glows, then goes away
function RepReel({ strip, ms, onDone }: { strip: number[]; ms: number; onDone?: () => void }) {
  const [phase, setPhase] = useState<'start' | 'roll' | 'glow' | 'done'>('start');

  // the parent remounts this reel (key) for every roll, so state starts fresh
  useEffect(() => {
    const a = setTimeout(() => setPhase('roll'), 40);
    const b = setTimeout(() => { setPhase('glow'); onDone?.(); }, ms + 40);
    const c = setTimeout(() => setPhase('done'), ms + 40 + GLOW_MS);
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c); };
  }, [ms, onDone]);

  if (phase === 'done') return null;
  const glow = phase === 'glow';

  return (
    <div className="absolute inset-0 pointer-events-none">
      <div
        className={`h-full overflow-hidden rounded-lg border transition-all duration-500 ${
          glow ? 'border-peachDark bg-peachLight shadow-[0_0_14px_rgb(var(--c-peachDark)/0.6)]' : 'border-peachLight bg-cream'
        }`}
      >
        <div
          style={{
            transform: `translateY(${phase === 'start' ? 0 : -FILLER * REEL_ROW}px)`,
            filter: phase === 'roll' ? 'blur(1.2px)' : 'none',
            transition: phase === 'roll' ? `transform ${ms}ms cubic-bezier(0.12, 0.65, 0.12, 1)` : 'none',
          }}
        >
          {strip.map((n, i) => (
            <div key={i} className="flex items-center justify-center text-sm font-extrabold tabular-nums text-app-text" style={{ height: REEL_ROW }}>
              <span className={glow && i === FILLER ? 'dad-pop text-base' : ''}>{n}</span>
            </div>
          ))}
        </div>
      </div>
      {glow && (
        <div className="absolute left-1/2 top-1/2">
          {BURST.map((b, i) => (
            <Sparkles
              key={i}
              size={12}
              strokeWidth={2.4}
              className="dad-burst absolute -ml-[6px] -mt-[6px] text-peachDark"
              style={{ ['--dx' as string]: `${b.dx}px`, ['--dy' as string]: `${b.dy}px` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// one modal for a new record (date input, today by default) and an edit (the date cannot change)
function WorkoutForm({ entry, rolled, isNew, history, onSave, onClose }: { entry: Workout; rolled?: boolean; isNew: boolean; history: Workout[]; onSave: (e: Workout) => void; onClose: () => void }) {
  const { t, lang } = useLang();
  const [draft, setDraft] = useState(entry);
  const [date, setDate] = useState(dateValue(entry.at));
  const [error, setError] = useState<'gym.empty' | 'gym.needBody' | null>(null);
  const [hasRolled, setRolled] = useState(rolled); // the button then says "Pick again"
  const [rolling, setRolling] = useState(false); // until the last reel lands
  const [spin, setSpin] = useState<{ id: number; strips: Partial<Record<Field, number[]>> }>({ id: 0, strips: {} });
  const done = useCallback(() => setRolling(false), []);

  // a record saved with a switched off exercise still shows it, so it can be edited
  const shown = EXERCISES.filter(k => ACTIVE.includes(k) || entry[k] > 0);

  function roll() {
    const reps = rollWorkout(isNew ? history : history.filter(w => w.at < entry.at), isNew ? date : dateValue(entry.at));
    setError(null);
    setRolled(true);
    setDraft(d => ({ ...d, ...reps }));
    setSpin(sp => ({
      id: sp.id + 1,
      // random numbers fly by, the result is last
      strips: Object.fromEntries(shown.map(k => [k, [...Array.from({ length: FILLER }, () => ROUND * (1 + Math.floor((Math.random() * START[k] * 2) / ROUND))), reps[k]]])),
    }));
    setRolling(true);
  }

  function setNum(k: Field, n: number) {
    setError(null);
    setSpin(sp => ({ ...sp, strips: { ...sp.strips, [k]: undefined } })); // a hand change drops the glow
    setDraft(d => ({ ...d, [k]: Math.max(0, n || 0) }));
  }

  function save() {
    let at = isNew ? atOfDate(date, entry.at) : entry.at;
    // `at` is the record's id and a day can hold several records, so keep it unique
    while (isNew && history.some(x => x.at === at)) at = new Date(Date.parse(at) + 1).toISOString();
    if (BODY.some(([k]) => !draft[k])) return setError('gym.needBody');
    if (!draft.walkKm && EXERCISES.every(k => !draft[k])) return setError('gym.empty');
    // the very first record gets a beginner's finish time, an edit can change it
    onSave({ ...draft, at, minutes: isNew && history.length === 0 ? SESSION_MIN : draft.minutes });
  }

  const box = 'h-9 min-w-0 rounded-lg border border-peachLight bg-cream text-app-text text-center text-sm font-semibold tabular-nums outline-none focus:border-peachDark [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none';
  // a render function, not a component: a component declared here would remount (and lose focus) on every change
  const numInput = (k: Field, label: string, className: string, decimal?: boolean) => (
    <input
      type="number"
      inputMode={decimal ? 'decimal' : 'numeric'}
      step={decimal ? 'any' : 1}
      min={0}
      aria-label={label}
      value={draft[k] || ''}
      placeholder="0"
      disabled={rolling}
      onChange={e => setNum(k, Number(e.target.value))}
      className={`${box} ${className}`}
    />
  );
  const stepBtn = 'w-9 h-9 shrink-0 rounded-full border border-peachDark text-peachDark flex items-center justify-center active:scale-90 transition';

  return (
    <FullPageForm
      title={isNew ? t('gym.add') : t('gym.editTitle')}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button onClick={roll} disabled={rolling} className="relative overflow-hidden flex-1 h-10 bg-surface border-2 border-peachDark text-peachDark text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform">
            {rolling && <span className="dad-shine absolute inset-y-0 left-0 w-1/3 bg-peachDark/20" />}
            <Dices size={16} strokeWidth={2.4} className={rolling ? 'animate-spin' : ''} />
            {rolling ? t('eat.rolling') : hasRolled ? t('eat.again') : t('eat.go')}
          </button>
          <button onClick={save} disabled={rolling} className="flex-1 h-10 bg-gradient-to-b from-peachMid to-peachDark text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform disabled:opacity-40">
            <Check size={16} strokeWidth={2.6} />
            {t('eat.save')}
          </button>
        </div>
      }
    >
      <div className={`bg-surface rounded-3xl p-3 flex flex-col gap-3 ${cardShadow}`}>
        <div>
          <span className="block mb-1 text-sm font-extrabold text-app-text">{t('eat.date')}</span>
          {isNew ? (
            <DateInput compact value={date} onChange={v => { setDate(v); setError(null); }} />
          ) : (
            <div className="rounded-2xl border-2 border-peachLight px-3 py-2 text-sm font-bold text-textMuted">{formatDay(entry.at, lang)}</div>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {BODY.map(([k, unit]) => (
            <div key={k}>
              <span className="block mb-1 text-sm font-extrabold text-app-text whitespace-nowrap">{t(`gym.${k}`)}{unit && ` (${unit})`}</span>
              {numInput(k, t(`gym.${k}`), 'w-full', k === 'weight')}
            </div>
          ))}
        </div>
        <div className="h-px bg-gradient-to-r from-transparent via-peachLight to-transparent" />
        {shown.map((k, i) => (
          <div key={k} className="flex items-center gap-2">
            <span className="flex-1 text-sm font-extrabold text-app-text">{t(`gym.${k}`)}</span>
            <button onClick={() => setNum(k, draft[k] - STEP)} disabled={rolling} aria-label={`${t(`gym.${k}`)} -${STEP}`} className={stepBtn}>
              <Minus size={16} strokeWidth={2.6} />
            </button>
            <div className="relative w-16 flex">
              {numInput(k, t(`gym.${k}`), 'w-full')}
              {spin.strips[k] && (
                <RepReel key={spin.id} strip={spin.strips[k]} ms={REEL_MS + i * 500} onDone={i === shown.length - 1 ? done : undefined} />
              )}
            </div>
            <button onClick={() => setNum(k, draft[k] + STEP)} disabled={rolling} aria-label={`${t(`gym.${k}`)} +${STEP}`} className={stepBtn}>
              <Plus size={16} strokeWidth={2.6} />
            </button>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <span className="flex-1 text-sm font-extrabold text-app-text">{t('gym.walk')}</span>
          {numInput('walkKm', t('gym.walk'), 'w-16', true)}
          {/* as wide as the + button, so the walk box lines up with the rep boxes */}
          <span className="w-9 text-center text-sm font-bold text-textMuted">km</span>
        </div>
        {!isNew && (
          <div className="flex items-center gap-2">
            <span className="flex-1 text-sm font-extrabold text-app-text">{t('gym.minutes')}</span>
            {numInput('minutes', t('gym.minutes'), 'w-16', true)}
            <span className="w-9 text-center text-sm font-bold text-textMuted">{t('gym.min')}</span>
          </div>
        )}
        <div className="text-center text-sm font-extrabold text-peachDark">{t('gym.burned', { kcal: rolling ? '-' : workoutKcal(draft) })}</div>
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

export function WorkoutScreen() {
  const { t, lang } = useLang();
  const [form, setForm] = useState<{ entry: Workout; rolled?: boolean; isNew: boolean } | null>(null);
  const [deleteAt, setDeleteAt] = useState<string | null>(null); // the entry waiting for "are you sure"
  const [history, setHistory] = useState<Workout[]>(loadHistory);

  useEffect(() => {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch { /* private mode: history just won't persist */ }
  }, [history]);

  // a new record starts with the body numbers and walk of the latest one, and a system pick of the reps
  function add() {
    const at = new Date().toISOString();
    const reps = rollWorkout(history, dateValue(at));
    setForm({ isNew: true, rolled: true, entry: { ...EMPTY, ...history[0], ...reps, minutes: 0, at } });
  }

  return (
    <>
      <div className="fade-in px-4 pt-6 pb-32">
        <h1 className="text-2xl font-extrabold text-app-text">{t('nav.dadWorkout')}</h1>
        <p className="text-sm text-textMuted mt-1">{t('gym.subtitle')}</p>

        <button
          onClick={add}
          className="mt-3 w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_6px_14px_rgb(var(--c-peachDark)/0.4)] active:scale-95 transition-transform"
        >
          <Plus size={16} strokeWidth={2.6} />
          {t('gym.add')}
        </button>

        {history.length > 0 && (
          <div className="mt-7">
            <h2 className="text-base font-extrabold text-app-text mb-2">{t('eat.history')}</h2>
            <div className="flex flex-col gap-2">
              {history.map(e => (
                <div key={e.at} className={`fade-in bg-surface rounded-2xl px-4 py-3 ${cardShadow}`}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-textMuted">
                      {formatDay(e.at, lang)}
                      {e.minutes > 0 && ` · ${e.minutes} ${t('gym.min')}`}
                      {workoutKcal(e) > 0 && <span className="font-extrabold text-peachDark"> · {t('gym.burned', { kcal: workoutKcal(e) })}</span>}
                    </span>
                    <span className="flex items-center gap-3">
                      <button onClick={() => setForm({ entry: e, isNew: false })} aria-label={t('eat.edit')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
                        <Pencil size={16} strokeWidth={2} />
                      </button>
                      <button onClick={() => setDeleteAt(e.at)} aria-label={t('eat.delete')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
                        <Trash2 size={16} strokeWidth={2} />
                      </button>
                    </span>
                  </div>
                  {EXERCISES.filter(k => e[k] > 0).map(k => (
                    <div key={k} className="flex justify-between text-sm font-bold text-app-text">
                      <span>{t(`gym.${k}`)}</span>
                      <span className="text-peachDark tabular-nums">{e[k]}</span>
                    </div>
                  ))}
                  {e.walkKm > 0 && (
                    <div className="flex justify-between text-sm font-bold text-app-text">
                      <span>{t('gym.walk')}</span>
                      <span className="text-peachDark tabular-nums">{e.walkKm} km</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      {deleteAt && (
        <ConfirmDialog
          onConfirm={() => { setHistory(h => h.filter(x => x.at !== deleteAt)); setDeleteAt(null); }}
          onCancel={() => setDeleteAt(null)}
        />
      )}
      {form && (
        <WorkoutForm
          entry={form.entry}
          rolled={form.rolled}
          isNew={form.isNew}
          history={history}
          onClose={() => setForm(null)}
          onSave={entry => {
            setHistory(h => (form.isNew ? addEntry(h, entry) : h.map(x => (x.at === entry.at ? entry : x))));
            setForm(null);
          }}
        />
      )}
    </>
  );
}

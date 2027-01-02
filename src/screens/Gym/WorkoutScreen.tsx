import { useCallback, useEffect, useState, type InputHTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { ArrowLeftRight, Check, Dices, Dumbbell, Footprints, Minus, Flame, Plus, Sparkles, Timer, Zap } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { HistoryCard } from './HistoryCard';
import { EmptyState } from '../../components/shared/EmptyState';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { DateInput } from '../../components/shared/DateInput';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { FIELD, useSaved, useSavedForm } from '../../hooks/useSaved';
import { addEntry, atOfDate, dateValue } from '../../lib/gymFood';
import { ACTIVE, ageOn, EMPTY, EXERCISES, rollWorkout, ROUND, SESSION_MIN, START, addSet, workoutKcal, type Workout, type WorkoutSet } from '../../lib/gymWorkout';

const BODY = [['weight', 'kg'], ['height', 'cm']] as const;
type Field = Exclude<keyof Workout, 'at'>;
// 'dad-' is the old sub app name: kept, users already have data under this key
const HISTORY_KEY = 'dad-workout-history';
const BIRTHDAY_KEY = 'dad-birthday'; // YYYY-MM-DD
const FILLER = 22; // numbers that fly by before the result
const REEL_ROW = 34; // px, the inside of a h-9 box
const REEL_MS = 1600; // the first reel; each next one lands 500ms later
const GLOW_MS = 1400; // how long a landed reel glows before the input shows again
// sparkles fly out when a reel lands
const BURST = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return { dx: Math.round(Math.cos(a) * 48), dy: Math.round(Math.sin(a) * 30) };
});
const STEP = 1; // +/- buttons; type in the box for an exact number
const WALK_STEP = 0.1; // km
const MIN_STEP = 1;
const HOLD_MS = 400; // a press longer than this repeats
const REPEAT_MS = 150; // the first gap; each next one is shorter
const FASTEST_MS = 40;

// holding a button clicks it again and again until the finger lifts or slides off
function holdRepeat({ currentTarget: btn }: PointerEvent<HTMLButtonElement>) {
  let held = false;
  let gap = REPEAT_MS;
  let timer = window.setTimeout(function tick() {
    if (!btn.isConnected || btn.disabled) return;
    held = true;
    btn.click();
    timer = window.setTimeout(tick, gap);
    gap = Math.max(FASTEST_MS, gap * 0.9);
  }, HOLD_MS);
  const ends = ['pointerup', 'pointerleave', 'pointercancel'];
  const stop = (e: Event) => {
    window.clearTimeout(timer);
    ends.forEach(n => btn.removeEventListener(n, stop));
    // the click that follows lifting the finger would add one more step
    if (held && e.type === 'pointerup') btn.addEventListener('click', c => c.stopPropagation(), { once: true });
  };
  ends.forEach(n => btn.addEventListener(n, stop));
}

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
              <span className={glow && i === FILLER ? 'gym-pop text-base' : ''}>{n}</span>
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
              className="gym-burst absolute -ml-[6px] -mt-[6px] text-peachDark"
              style={{ ['--dx' as string]: `${b.dx}px`, ['--dy' as string]: `${b.dy}px` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// keeps the typed text, so that "0", "0." and "0,8" are not wiped while typing (the value is still 0 then).
// Not type="number": it drops the comma of a Vietnamese keyboard.
function NumberInput({ value, onValue, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: number; onValue: (n: number) => void }) {
  const [text, setText] = useState('');
  const toNum = (s: string) => Number(s.replace(',', '.'));
  return (
    <input
      {...props}
      type="text"
      placeholder="0"
      value={toNum(text) === value ? text : value ? String(value) : ''}
      onChange={e => {
        if (!/^\d*[.,]?\d*$/.test(e.target.value)) return;
        setText(e.target.value);
        onValue(toNum(e.target.value) || 0);
      }}
    />
  );
}

// one modal for a new record (date input, today by default) and an edit (the date cannot change)
function WorkoutForm({ entry, isNew, history, birthday, onSave, onClose }: { birthday: string; entry: Workout; isNew: boolean; history: Workout[]; onSave: (e: Workout) => void; onClose: () => void }) {
  const { t, lang } = useLang();
  const [draft, setDraft] = useSaved(`${FIELD}draft`, entry);
  const [date, setDate] = useSaved(`${FIELD}date`, dateValue(entry.at));
  const [error, setError] = useState<'gym.empty' | 'gym.needBody' | 'gym.needBirthday' | null>(null);
  const [hasRolled, setRolled] = useSaved(`${FIELD}rolled`, false); // the button then says "Pick again"
  const [rolling, setRolling] = useState(false); // until the last reel lands
  const [spin, setSpin] = useState<{ id: number; strips: Partial<Record<Field, number[]>> }>({ id: 0, strips: {} });
  const done = useCallback(() => setRolling(false), []);
  // the numbers can be edited directly, or built up by adding one set at a time
  const [pending, setPending] = useSaved<WorkoutSet>(`${FIELD}pending`, { kind: 'walk', min: 0, value: 0 }); // the one being typed
  const ready = pending.value > 0 && (!pending.speed || pending.min > 0); // a speed needs its minutes

  function typeSet(patch: Partial<WorkoutSet>) {
    setError(null);
    setPending(s => ({ ...s, ...patch }));
  }

  function confirmSet() {
    setDraft(d => addSet(d, pending));
    setPending(s => ({ ...s, min: 0, value: 0 }));
  }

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
    const v = Math.max(0, n || 0);
    setDraft(d => ({ ...d, [k]: v }));
  }
  const valueOf = (k: Field) => draft[k] ?? 0;

  function save() {
    let at = isNew ? atOfDate(date, entry.at) : entry.at;
    // `at` is the record's id and a day can hold several records, so keep it unique
    while (isNew && history.some(x => x.at === at)) at = new Date(Date.parse(at) + 1).toISOString();
    // a set typed but not confirmed still counts, so Save never drops it
    const done = ready ? addSet(draft, pending) : draft;
    if (BODY.some(([k]) => !done[k])) return setError('gym.needBody');
    // an edit keeps the age it was saved with
    const age = isNew && birthday ? ageOn(birthday, date) : done.age;
    if (age <= 0) return setError('gym.needBirthday');
    if (!done.walkKm && EXERCISES.every(k => !done[k])) return setError('gym.empty');
    // the very first record gets a beginner's finish time, an edit can change it
    const minutes = isNew && history.length === 0 && !done.minutes && EXERCISES.some(k => done[k]) ? SESSION_MIN : done.minutes;
    onSave({ ...done, minutes, age, at });
  }

  const box = 'h-9 min-w-0 rounded-lg border border-peachLight bg-cream text-app-text text-center text-sm font-semibold tabular-nums outline-none focus:border-peachDark';
  // a render function, not a component: a component declared here would remount (and lose focus) on every change
  const numInput = (k: Field, label: string, className: string, decimal?: boolean) => (
    <NumberInput
      inputMode={decimal ? 'decimal' : 'numeric'}
      aria-label={label}
      value={valueOf(k)}
      disabled={rolling}
      onValue={n => setNum(k, n)}
      className={`${box} ${className}`}
    />
  );
  const stepBtn = 'w-8 h-8 shrink-0 rounded-full bg-peachLight text-peachDark flex items-center justify-center active:scale-90 transition select-none touch-manipulation [-webkit-touch-callout:none]';

  // a tile: the label over -, number, +. A button step is rounded so that decimals stay clean (1.1 + 0.5 is not 1.6000000000000001)
  const stepper = (k: Field, label: string, step: number, decimal?: boolean, reel?: ReactNode) => {
    const btn = (sign: 1 | -1, Icon: typeof Plus) => (
      <button onClick={() => setNum(k, Math.round((valueOf(k) + sign * step) * 100) / 100)} disabled={rolling} aria-label={`${label} ${sign > 0 ? '+' : '-'}${step}`} className={stepBtn}
        onPointerDown={holdRepeat} onContextMenu={e => e.preventDefault()}>
        <Icon size={15} strokeWidth={2.8} />
      </button>
    );
    const on = valueOf(k) > 0; // a filled tile lights up
    return (
      <div key={k} className={`rounded-2xl border p-2 transition-colors ${on ? 'border-peachDark/60 bg-peachDark/10' : 'border-peachLight'}`}>
        <span className="block mb-1.5 text-center text-xs font-extrabold text-textMuted truncate">{label}</span>
        <div className="flex items-center gap-1.5">
          {btn(-1, Minus)}
          <div className="relative flex-1 min-w-0 flex">
            {numInput(k, label, 'w-full !text-lg !font-extrabold', decimal)}
            {reel}
          </div>
          {btn(1, Plus)}
        </div>
      </div>
    );
  };

  const section = (Icon: typeof Plus, title: string, tiles: ReactNode) => (
    <section>
      <h2 className="flex items-center gap-2 mb-2 text-sm font-extrabold text-app-text">
        <Icon size={16} strokeWidth={2.6} className="text-peachDark" />
        {title}
      </h2>
      <div className="grid grid-cols-2 gap-2">{tiles}</div>
    </section>
  );

  return (
    <FullPageForm
      title={isNew ? t('gym.add') : t('gym.editTitle')}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button onClick={roll} disabled={rolling} className="relative overflow-hidden flex-1 h-10 bg-surface border-2 border-peachDark text-peachDark text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform">
            {rolling && <span className="gym-shine absolute inset-y-0 left-0 w-1/3 bg-peachDark/20" />}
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
      <div className="flex flex-col gap-3">
        <div className={`grid gap-2 ${isNew ? 'grid-cols-2' : 'grid-cols-[1.4fr_1fr_1fr]'}`}>
          <div className={isNew ? 'col-span-2' : ''}>
            <span className="block mb-1 text-xs font-extrabold text-textMuted">{t('eat.date')}</span>
            {isNew ? (
              <DateInput compact value={date} onChange={v => { setDate(v); setError(null); }} />
            ) : (
              <div className="h-9 flex items-center justify-center rounded-lg border border-peachLight text-sm font-semibold text-textMuted whitespace-nowrap">{formatDay(entry.at, lang)}</div>
            )}
          </div>
          {BODY.map(([k, unit]) => (
            <div key={k}>
              <span className="block mb-1 text-xs font-extrabold text-textMuted truncate">{t(`gym.${k}`)} ({unit})</span>
              {numInput(k, t(`gym.${k}`), 'w-full', k === 'weight')}
            </div>
          ))}
        </div>
        {section(Dumbbell, t('gym.exercises'), <>
          {shown.map((k, i) =>
            stepper(k, t(`gym.${k}`), STEP, false, spin.strips[k] && (
              <RepReel key={spin.id} strip={spin.strips[k]} ms={REEL_MS + i * 500} onDone={i === shown.length - 1 ? done : undefined} />
            )),
          )}
          {stepper('minutes', `${t('gym.time')} (${t('gym.min')})`, MIN_STEP, true)}
        </>)}
        {section(Footprints, t('gym.walk'), <>
          {stepper('walkKm', `${t('gym.distance')} (km)`, WALK_STEP, true)}
          {stepper('walkMinutes', `${t('gym.time')} (${t('gym.min')})`, MIN_STEP, true)}
        </>)}
        {(() => {
          const cell = (key: 'min' | 'value', label: string, unit: ReactNode) => (
            <div className="flex-1 min-w-0 h-9 flex items-center pr-1.5 rounded-full bg-surface text-app-text text-base font-extrabold tabular-nums border border-transparent focus-within:border-peachDark">
              <NumberInput
                inputMode="decimal"
                aria-label={label}
                value={pending[key]}
                onValue={n => typeSet({ [key]: n })}
                className="w-full min-w-0 bg-transparent text-center outline-none"
              />
              {unit}
            </div>
          );
          const unitText = (text: string) => <span className="pr-1.5 text-xs font-bold text-textMuted">{text}</span>;
          const speedUnit = pending.speed ? 'km/h' : 'km';
          return (
            <section>
              <h2 className="flex items-center gap-2 mb-2 text-sm font-extrabold text-app-text">
                <Zap size={16} strokeWidth={2.6} className="text-peachDark" />
                {t('gym.quickAdd')}
              </h2>
              <div className="flex flex-col gap-2 rounded-2xl border border-peachLight p-2">
                <div role="group" aria-label={t('gym.setType')} className="grid grid-cols-2 gap-1.5">
                  {(['walk', ...shown] as const).map(kind => (
                    <button
                      key={kind}
                      onClick={() => kind !== pending.kind && typeSet({ kind, value: 0, speed: false })}
                      aria-pressed={pending.kind === kind}
                      className={`h-9 px-2 rounded-full text-xs font-extrabold transition ${pending.kind === kind ? 'bg-gradient-to-b from-peachMid to-peachDark text-white' : 'bg-surface text-textMuted'}`}
                    >
                      {t(`gym.${kind}`)}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  {cell('min', t('gym.time'), unitText(t('gym.min')))}
                  {pending.kind === 'walk'
                    ? cell('value', speedUnit, (
                        <button onClick={() => typeSet({ speed: !pending.speed })} aria-label={t('gym.switchUnit')} className="shrink-0 h-6 w-12 rounded-full bg-peachLight text-peachDark text-xs font-extrabold flex items-center justify-center gap-0.5">
                          {speedUnit}
                          <ArrowLeftRight size={10} strokeWidth={2.6} />
                        </button>
                      ))
                    : cell('value', t('gym.reps'), unitText(t('gym.reps')))}
                </div>
                <button onClick={confirmSet} disabled={!ready || rolling} className="h-9 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform disabled:opacity-40">
                  <Plus size={16} strokeWidth={2.8} />
                  {t('gym.addSet')}
                </button>
              </div>
            </section>
          );
        })()}
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

export function WorkoutScreen() {
  const { t, lang } = useLang();
  const [form, setForm] = useSavedForm<{ entry: Workout; isNew: boolean }>('workout.form');
  const [deleteAt, setDeleteAt] = useState<string | null>(null); // the entry waiting for "are you sure"
  const [history, setHistory] = useState<Workout[]>(loadHistory);

  const [birthday, setBirthday] = useState(() => {
    try { return localStorage.getItem(BIRTHDAY_KEY) ?? ''; } catch { return ''; }
  });
  function saveBirthday(v: string) {
    setBirthday(v);
    try { localStorage.setItem(BIRTHDAY_KEY, v); } catch { /* private mode: it just won't persist */ }
  }

  useEffect(() => {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch { /* private mode: history just won't persist */ }
  }, [history]);

  // a new record opens with today and the latest body numbers; reps only come from the roll button
  function add() {
    const { weight, height, age } = history[0] ?? EMPTY;
    setForm({ isNew: true, entry: { ...EMPTY, weight, height, age, at: new Date().toISOString() } });
  }

  return (
    <>
      <div className="fade-in px-4 pt-6 pb-32">
        <h1 className="text-2xl font-extrabold text-app-text">{t('nav.gymWorkout')}</h1>
        <p className="text-sm text-textMuted mt-1">{t('gym.subtitle')}</p>

        <div className="mt-3">
          <span className="block mb-1 text-sm font-extrabold text-app-text">
            {t('gym.birthday')}
            {birthday && ` (${ageOn(birthday, dateValue(new Date().toISOString()))} ${t('gym.years')})`}
          </span>
          <DateInput compact value={birthday} onChange={saveBirthday} min="1930-01-01" />
        </div>

        <button
          onClick={add}
          className="mt-3 w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_6px_14px_rgb(var(--c-peachDark)/0.4)] active:scale-95 transition-transform"
        >
          <Plus size={16} strokeWidth={2.6} />
          {t('gym.add')}
        </button>

        {history.length === 0 && <EmptyState Icon={Dumbbell} title={t('gym.noHistory')} hint={t('gym.noHistoryHint')} />}
        {history.length > 0 && (
          <div className="mt-7">
            <h2 className="text-base font-extrabold text-app-text mb-2">{t('eat.history')}</h2>
            <div className="flex flex-col gap-2">
              {history.map(e => (
                <HistoryCard
                  key={e.at}
                  alwaysOpen
                  date={formatDay(e.at, lang)}
                  tiles={[
                    { Icon: Flame, label: t('gym.burnedLabel'), value: workoutKcal(e), unit: 'kcal' },
                    { Icon: Timer, label: t('gym.time'), value: e.minutes + (e.walkMinutes ?? 0), unit: t('gym.min') },
                  ]}
                  onEdit={() => setForm({ entry: e, isNew: false })}
                  onDelete={() => setDeleteAt(e.at)}
                >
                  {/* the two sections side by side, so each name stays close to its number */}
                  <div className="grid grid-cols-2 gap-6 px-1">
                    {[
                      { title: t('gym.exercises'), min: e.minutes, rows: EXERCISES.filter(k => e[k] > 0).map(k => [t(`gym.${k}`), e[k]] as const) },
                      { title: t('gym.walk'), min: e.walkMinutes, rows: e.walkKm ? [
                        [t('gym.distance'), `${e.walkKm} km`] as const,
                        ...(e.walkMinutes ? [[t('gym.speed'), `${Math.round((e.walkKm * 600) / e.walkMinutes) / 10} km/h`] as const] : []),
                      ] : [] },
                    ].map(s => (
                      <div key={s.title} className="min-w-0">
                        <p className="mb-1 text-xs font-extrabold text-textMuted truncate">
                          {s.title}{!!s.min && ` · ${s.min} ${t('gym.min')}`}
                        </p>
                        {s.rows.map(([label, value]) => (
                          <div key={label} className="flex justify-between gap-2 text-sm font-bold text-app-text">
                            <span className="truncate">{label}</span>
                            <span className="text-peachDark tabular-nums whitespace-nowrap">{value}</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </HistoryCard>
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
          isNew={form.isNew}
          history={history}
          birthday={birthday}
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

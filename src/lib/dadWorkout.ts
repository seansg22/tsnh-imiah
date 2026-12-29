import { dateValue } from './dadFood';

// Calories burned by the exercise itself (resting burn left out) = (MET - 1) x resting kcal per minute x minutes.
// - Resting energy: Mifflin-St Jeor for men, 10 x kg + 6.25 x cm - 5 x age + 5 (kcal/day), doi:10.1093/ajcn/51.2.241
// - MET: Compendium of Physical Activities (pacompendium.com): 02022 calisthenics (push ups, pull ups, lunges) 3.8,
//   02056 bodyweight resistance (squat) 3.0, walking 2.8-3.4 mph 3.8
export const EXERCISES = ['pushUps', 'pullUps', 'squats', 'lunges'] as const;
export type Exercise = (typeof EXERCISES)[number];
// pull ups are off for now: not offered or rolled, saved ones still show and count. Add it back here.
export const ACTIVE: Exercise[] = ['pushUps', 'squats', 'lunges'];
export type Body = { weight: number; height: number; age: number }; // kg, cm, years
// minutes: finish time, filled in by editing the record afterwards (0 = not filled)
// walkMinutes: only from a typed log, kept apart so that walking never slows down the next roll
export type Workout = { at: string; walkKm: number; minutes: number; walkMinutes?: number } & Body & Record<Exercise, number>;

export const EMPTY: Omit<Workout, 'at'> = { weight: 0, height: 0, age: 0, walkKm: 0, minutes: 0, walkMinutes: 0, pushUps: 0, pullUps: 0, squats: 0, lunges: 0 };

const MET: Record<Exercise, number> = { pushUps: 3.8, pullUps: 3.8, squats: 3.0, lunges: 3.8 };
const WALK_MET = 3.8;
// assumptions, not from the sources: tune here if the numbers feel off
const SEC_PER_REP = 3;
const WALK_KMH = 4.8;

export function workoutKcal(w: Omit<Workout, 'at'>): number {
  if (!w.weight || !w.height || !w.age) return 0;
  const restPerMin = (10 * w.weight + 6.25 * w.height - 5 * w.age + 5) / 1440;
  const metMinutes =
    EXERCISES.reduce((sum, k) => sum + ((MET[k] - 1) * w[k] * SEC_PER_REP) / 60, 0) + ((WALK_MET - 1) * w.walkKm * 60) / WALK_KMH;
  return Math.round(restPerMin * metMinutes);
}

// The roll ("Pick for me"). The session time is fixed: a harder day means more reps in the same minutes.
// Each day trains 2 of the ACTIVE exercises: the ones rested longest, then the ones done less lately.
// Each one starts from the reps done the last time, then the previous day's finish time adjusts it:
// reps x SESSION_MIN / finish time, at most STEP_MAX up or down. So finishing fast makes the next day harder.
// No finish time on the previous day: same reps again.
// Days with no record are rest days, and then the old finish time no longer counts:
// 1 or 2 days off: same reps again, 3 to 6: 10% less, a week or more: 20% less.
// ponytail: rule of thumb, not sport science. Tune the numbers below.
export const SESSION_MIN = 15;
export const MAX_REPS = 300; // all exercises together, so the plan still fits in SESSION_MIN
export const START: Record<Exercise, number> = { pushUps: 60, pullUps: 15, squats: 80, lunges: 60 };
const STEP_MAX = 0.1;
const JITTER = 0.05; // so "Pick again" differs a little
export const ROUND = 5; // rolled reps are multiples of this

const total = (w: Record<Exercise, number>) => EXERCISES.reduce((sum, k) => sum + w[k], 0);

export function rollWorkout(history: Workout[], day: string, rand: () => number = Math.random) {
  // history is newest first
  const past = history.filter(w => dateValue(w.at) <= day && total(w) > 0);
  const rest = (k: Exercise) => { const i = past.findIndex(w => w[k] > 0); return i < 0 ? past.length : i; };
  const lately = (k: Exercise) => past.slice(0, 3).filter(w => w[k] > 0).length;
  const focus = [...ACTIVE].sort((a, b) => rest(b) - rest(a) || lately(a) - lately(b)).slice(0, 2);

  const speed = past[0]?.minutes ? SESSION_MIN / past[0].minutes : 1;
  const daysOff = past[0] ? Math.round((Date.parse(day) - Date.parse(dateValue(past[0].at))) / 864e5) - 1 : 0;
  const factor =
    daysOff >= 7 ? 0.8 : daysOff >= 3 ? 0.9 : daysOff >= 1 ? 1 : Math.min(1 + STEP_MAX, Math.max(1 - STEP_MAX, speed));

  const reps: Record<Exercise, number> = { pushUps: 0, pullUps: 0, squats: 0, lunges: 0 };
  for (const k of focus) {
    const last = past.find(w => w[k] > 0);
    // round up after a fast day and down after a slow one, else rounding would swallow the 10% step
    const round = factor > 1 ? Math.ceil : factor < 1 ? Math.floor : Math.round;
    const raw = (last?.[k] ?? START[k]) * factor * (1 + (rand() * 2 - 1) * JITTER);
    reps[k] = Math.max(ROUND, round(+(raw / ROUND).toFixed(6)) * ROUND); // toFixed: 55.00000000000001 is 55
  }
  const over = total(reps) / MAX_REPS;
  if (over > 1) for (const k of EXERCISES) reps[k] = Math.floor(reps[k] / over / ROUND) * ROUND;
  return reps;
}

// One set typed in the detailed Add form. `value` is reps for an exercise; for a walk it is km, or km/h when `speed` is set.
export type WorkoutSet = { kind: 'walk' | Exercise; min: number; value: number; speed?: boolean };

export function addSet<T extends Omit<Workout, 'at'>>(w: T, { kind, min, value, speed }: WorkoutSet): T {
  if (kind !== 'walk') return { ...w, [kind]: w[kind] + value, minutes: w.minutes + min };
  const km = speed ? (value * min) / 60 : value;
  return { ...w, walkKm: Math.round((w.walkKm + km) * 100) / 100, walkMinutes: (w.walkMinutes ?? 0) + min };
}

// full years between two YYYY-MM-DD days
export function ageOn(birthday: string, day: string): number {
  return Number(day.slice(0, 4)) - Number(birthday.slice(0, 4)) - (day.slice(5) < birthday.slice(5) ? 1 : 0);
}

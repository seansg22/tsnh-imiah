import { describe, expect, it } from 'vitest';
import { EMPTY, EXERCISES, MAX_REPS, rollWorkout, START, addSet, ageOn, workoutKcal } from './gymWorkout';

const body = { weight: 80, height: 170, age: 35 }; // resting 1692.5 kcal/day

describe('workoutKcal', () => {
  it('walking 3 km at 4.8 km/h', () => {
    expect(workoutKcal({ ...EMPTY, ...body, walkKm: 3 })).toBe(123); // (3.8 - 1) MET x 37.5 min
  });
  it('reps', () => {
    expect(workoutKcal({ ...EMPTY, ...body, pushUps: 100 })).toBe(16); // (3.8 - 1) MET x 5 min
  });
  it('needs weight, height and age', () => {
    expect(workoutKcal({ ...EMPTY, walkKm: 3 })).toBe(0);
  });
});

describe('rollWorkout', () => {
  const mid = () => 0.5; // no jitter
  const done = (day: number, pushUps: number, minutes = 0) => ({ ...EMPTY, pushUps, pullUps: 10, squats: 40, lunges: 20, minutes, at: new Date(2026, 11, day, 12).toISOString() });
  const roll = (history: ReturnType<typeof done>[]) => rollWorkout(history, '2026-12-20', mid);

  const firstDay = { pushUps: START.pushUps, pullUps: 0, squats: START.squats, lunges: 0 };

  it('starts with push ups and squats', () => {
    expect(roll([])).toEqual(firstDay);
  });
  it('rotates 2 of the 3 exercises, never pull ups', () => {
    let history: ReturnType<typeof done>[] = [];
    const days = [1, 2, 3, 4].map(day => {
      const reps = rollWorkout(history, `2026-12-0${day}`, mid);
      history = [{ ...done(day, 0), ...reps }, ...history];
      return EXERCISES.filter(k => reps[k] > 0).join('+');
    });
    expect(days).toEqual(['pushUps+squats', 'pushUps+lunges', 'squats+lunges', 'pushUps+squats']);
  });
  it('more reps after a fast finish, fewer after a slow one, at most 10%', () => {
    expect(roll([done(19, 30, 10)]).pushUps).toBe(35);
    expect(roll([done(19, 30, 30)]).pushUps).toBe(25);
    expect(roll([done(19, 30, 15)]).pushUps).toBe(30);
  });
  it('takes rest days into account', () => {
    expect(roll([done(18, 40, 10)]).pushUps).toBe(40); // 1 day off: the fast finish no longer counts
    expect(roll([done(16, 40, 10)]).pushUps).toBe(35); // 3 days off
    expect(roll([done(12, 40, 10)]).pushUps).toBe(30); // a week off
  });
  it('always gives round numbers', () => {
    for (const r of [0, 0.3, 0.7, 0.99]) {
      const reps = rollWorkout([done(19, 81, 14)], '2026-12-20', () => r);
      expect(EXERCISES.every(k => reps[k] % 5 === 0)).toBe(true);
    }
  });
  it('repeats the reps when no finish time was filled', () => {
    expect(roll([done(19, 30)]).pushUps).toBe(30);
  });
  it('applies the previous day finish time to the reps done the last time', () => {
    const legs = { ...done(19, 0, 10), pullUps: 0 }; // yesterday, fast, no push ups
    const upper = { ...done(18, 30), squats: 0, lunges: 0 };
    expect(roll([legs, upper]).pushUps).toBe(35);
  });
  it('never goes over the session limit', () => {
    const reps = roll([done(18, 500, 10)]);
    expect(EXERCISES.reduce((s, k) => s + reps[k], 0)).toBeLessThanOrEqual(MAX_REPS);
  });
  it('ignores later days', () => {
    expect(roll([done(25, 99)])).toEqual(firstDay);
  });
  it('counts an earlier session of the same day', () => {
    const first = { ...done(20, 40, 15), squats: 0, lunges: 0 };
    expect(roll([first])).toMatchObject({ pushUps: 0, squats: START.squats, lunges: START.lunges });
  });
  it('reads a record saved before finish time existed', () => {
    const old = JSON.parse(JSON.stringify({ ...done(19, 30), minutes: undefined })); // no `minutes` key
    expect(roll([{ ...EMPTY, ...old }]).pushUps).toBe(30);
  });
});

describe('addSet', () => {
  it('adds walking (by distance or speed) and exercises onto what is there', () => {
    const sets = [
      { kind: 'walk' as const, min: 12, value: 3.5, speed: true },
      { kind: 'walk' as const, min: 12, value: 0.8 },
      { kind: 'walk' as const, min: 23, value: 1.5 },
      { kind: 'lunges' as const, min: 3, value: 40 },
    ];
    expect(sets.reduce(addSet, { ...EMPTY, lunges: 10 })).toEqual({ ...EMPTY, lunges: 50, walkKm: 3, walkMinutes: 47, minutes: 3 });
  });
});

describe('ageOn', () => {
  it('counts a year only from the birthday on', () => {
    expect(ageOn('1995-12-30', '2026-12-29')).toBe(30);
    expect(ageOn('1995-12-29', '2026-12-29')).toBe(31);
  });
});

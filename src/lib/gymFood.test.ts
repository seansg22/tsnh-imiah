import { describe, expect, it } from 'vitest';
import { LUNCH } from '../data/gymLunch';
import { LUNCH_DRINKS, MORNING_DRINKS } from '../data/gymDrinks';
import { MORNING } from '../data/gymMorning';
import { addEntry, atOfDate, cleanExtras, dateTaken, dateValue, dayKcal, dishSub, MAX_KCAL, MIN_LUNCH_KCAL, MORNING_MAX_KCAL, matchDish, onePerDay, rollDay, searchDishes, splitMatch, withCurrent, type Dish, type Entry } from './gymFood';

describe('old saved history entries', () => {
  it('an entry saved before places existed is still a valid Dish', () => {
    const old: Dish = { en: 'Pho', vi: 'Phở bò' };
    expect(old.place).toBeUndefined();
    expect(old.vi).toBe('Phở bò');
  });

  it('an entry saved with place and calories keeps them, and dishSub shows calories but not the place', () => {
    const saved: Dish = { en: 'Pho', vi: 'Pho', place: 'Hawkerlab', kcal: 600 };
    expect(dishSub(saved)).toBe('~600 kcal');
    expect(dishSub({ ...saved, detail: 'beef, greens' })).toBe('~600 kcal'); // detail is kept in the data but not shown
    expect(dishSub({ en: 'Bowl', vi: 'Bowl', detail: 'tofu' })).toBe('');
    expect(dishSub({ ...saved, kcal: undefined })).toBe('');
    expect(dishSub({ en: 'Pho', vi: 'Phở bò' })).toBe('');
  });
});

describe('history, one record per day', () => {
  const dish = (en: string): Dish => ({ en, vi: en });
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
  const entry = (day: number, hour: number, m: string): Entry => ({ at: at(day, hour), morning: dish(m), lunch: dish('l') });

  it('a new entry goes in by date, newest first, even when it is an older day', () => {
    const list = [entry(27, 12, 'today'), entry(25, 12, 'older')];
    expect(addEntry(list, entry(26, 12, 'middle')).map(e => e.morning.en)).toEqual(['today', 'middle', 'older']);
  });

  it('dateTaken finds a record on the same day, whatever the time', () => {
    const list = [entry(27, 9, 'a')];
    expect(dateTaken(list, at(27, 20))).toBe(true);
    expect(dateTaken(list, at(26, 9))).toBe(false);
    expect(dateTaken([], at(27, 9))).toBe(false);
  });

  it('a date value maps to an entry time: today keeps the time, another day is noon', () => {
    const now = at(27, 9);
    expect(dateValue(now)).toBe('2026-12-27');
    expect(atOfDate('2026-12-27', now)).toBe(now);
    expect(dateValue(atOfDate('2026-12-20', now))).toBe('2026-12-20');
    expect(dateTaken([entry(20, 5, 'x')], atOfDate('2026-12-20', now))).toBe(true);
  });

  it('collapses old same-day duplicates to the newest, keeps old-shaped entries whole', () => {
    const old: Entry = { at: at(25, 10), morning: { en: 'Bún riêu', vi: 'Bún riêu' }, lunch: { en: 'Cơm gà', vi: 'Cơm gà' } };
    const out = onePerDay([entry(27, 12, 'newest'), entry(27, 9, 'older'), old]);
    expect(out.map(e => e.morning.en)).toEqual(['newest', 'Bún riêu']);
    expect(out[1]).toEqual(old);
  });

  it('empty history stays empty', () => {
    expect(onePerDay([])).toEqual([]);
  });

  it('entries saved before drinks existed (no drink fields) stay as they are', () => {
    const old: Entry = { at: at(24, 10), morning: dish('Bún riêu'), lunch: dish('Cơm gà') };
    expect(old.morningDrink).toBeUndefined();
    expect(onePerDay([old])).toEqual([old]);
    const withDrinks: Entry = { ...entry(27, 9, 'new'), morningDrink: dish('Luckin latte'), lunchDrink: dish('Office americano') };
    expect(addEntry([old], withDrinks)[0]).toEqual(withDrinks);
  });
});

describe('the 1000 kcal rule', () => {
  const d = (en: string, kcal?: number): Dish => ({ en, vi: en, kcal });
  const day = (m: number, md: number, l: number, ld: number) => rollDay(
    { morning: [d('m', m)], morningDrink: [d('md', md)], lunch: [d('l', l)], lunchDrink: [d('ld', ld)] },
  );

  it('dayKcal adds food and drinks, and copes with entries that have no calories or drinks', () => {
    expect(dayKcal({ morning: d('a', 300), lunch: d('b', 500), morningDrink: d('c', 100), lunchDrink: d('e', 50) })).toBe(950);
    expect(dayKcal({ morning: d('Bún riêu'), lunch: d('Cơm gà') })).toBe(0);
    expect(dayKcal({ morning: d('a', 300), lunch: d('b', 500) })).toBe(800);
  });

  it('a day that fits is kept as rolled, exactly at the limit is allowed', () => {
    const r = day(300, 100, 500, 100);
    expect(dayKcal(r)).toBe(MAX_KCAL);
  });

  it('lunch only gets what is left after the morning', () => {
    const r = rollDay(
      { morning: [d('m', 400)], morningDrink: [d('md', 100)], lunch: [d('big', 900), d('small', 300)], lunchDrink: [d('ld', 100)] },
      () => 0.99,
    );
    expect(r.lunch.en).toBe('small');
  });

  it('when nothing fits it falls back to the lowest calorie lunch', () => {
    const r = rollDay(
      { morning: [d('m', 900)], morningDrink: [d('md', 100)], lunch: [d('big', 900), d('small', 300)], lunchDrink: [d('ld', 100)] },
      () => 0,
    );
    expect(r.lunch.en).toBe('small');
  });

  it('breakfast is skipped when the roll lands under the skip chance, otherwise an even pick', () => {
    const pools = { morning: [d('skip'), d('bun', 250)], morningDrink: [d('md', 100)], lunch: [d('l', 500)], lunchDrink: [d('ld', 100)] };
    expect(rollDay(pools, () => 0).morning.en).toBe('skip');
    expect(rollDay(pools, () => 0.99).morning.en).toBe('bun');
  });

  it('lunch is a big one: only pairs close to the most that fits are candidates', () => {
    const r = rollDay(
      { morning: [d('skip')], morningDrink: [d('md', 0)], lunch: [d('a', 300), d('b', 600), d('c', 650)], lunchDrink: [d('ld', 50)] },
      () => 0,
    );
    // pairs: 350, 650, 700. The biggest is 700, so 490 and up count: b and c, never a
    expect(r.lunch.en).toBe('b');
  });

  it('with the real lists, every roll is at or under 1000 kcal', () => {
    for (let i = 0; i < 2000; i++) {
      const r = rollDay({ morning: MORNING, morningDrink: MORNING_DRINKS, lunch: LUNCH, lunchDrink: LUNCH_DRINKS });
      expect(dayKcal(r)).toBeLessThanOrEqual(MAX_KCAL);
    }
  });

  it('with the real lists, breakfast is skipped about half the time and lunch is the big meal', () => {
    let skipped = 0;
    let lunchKcal = 0;
    let morningKcal = 0;
    const n = 2000;
    for (let i = 0; i < n; i++) {
      const r = rollDay({ morning: MORNING, morningDrink: MORNING_DRINKS, lunch: LUNCH, lunchDrink: LUNCH_DRINKS });
      if (!r.morning.kcal) skipped++;
      lunchKcal += (r.lunch.kcal ?? 0) + (r.lunchDrink.kcal ?? 0);
      morningKcal += (r.morning.kcal ?? 0) + (r.morningDrink.kcal ?? 0);
    }
    expect(skipped / n).toBeGreaterThan(0.4);
    expect(skipped / n).toBeLessThan(0.7); // 50% forced skips plus skip's share of the even pick, about 56%
    expect(lunchKcal / n).toBeGreaterThan(2 * (morningKcal / n));
  });

  it('lunch has to be sizeable: a small dish is never picked when a big one fits', () => {
    const r = rollDay(
      { morning: [d('skip')], morningDrink: [d('md', 0)], lunch: [d('tiny', 350), d('big', 550)], lunchDrink: [d('ld', 50)] },
      () => 0,
    );
    expect(r.lunch.en).toBe('big');
  });

  it('morning stays small: a heavy breakfast is not rolled when a light one exists', () => {
    const pools = { morning: [d('heavy', 390), d('light', 150)], morningDrink: [d('md', 100)], lunch: [d('l', 600)], lunchDrink: [d('ld', 50)] };
    for (const x of [0, 0.3, 0.7, 0.99]) {
      expect(rollDay(pools, () => x).morning.en).toBe('light'); // heavy + drink = 490 is over the cap
    }
  });

  it('with the real lists, morning is at most the cap and lunch food is at least the minimum', () => {
    for (let i = 0; i < 2000; i++) {
      const r = rollDay({ morning: MORNING, morningDrink: MORNING_DRINKS, lunch: LUNCH, lunchDrink: LUNCH_DRINKS });
      expect((r.morning.kcal ?? 0) + (r.morningDrink.kcal ?? 0)).toBeLessThanOrEqual(MORNING_MAX_KCAL);
      expect(r.lunch.kcal ?? 0).toBeGreaterThanOrEqual(MIN_LUNCH_KCAL);
    }
  });
});

describe('edit picker choices', () => {
  const a: Dish = { en: 'A', vi: 'A', kcal: 100 };
  const old: Dish = { en: 'Removed dish', vi: 'x', place: 'Somewhere', kcal: 900 };

  it('keeps a saved dish that is no longer in the list, so an edit round trip loses nothing', () => {
    const entry: Entry = { at: '2026-12-01T05:00:00.000Z', morning: old, lunch: a };
    expect(withCurrent([a], entry.morning)).toEqual([old, a]);
    expect(withCurrent([a], entry.lunch)).toEqual([a]);
    expect(withCurrent([a], entry.morningDrink)).toEqual([a]); // an old entry with no drink
  });

  it('the 1000 kcal rule that blocks Save counts food and drinks', () => {
    const big: Dish = { en: 'Big', vi: 'Big', kcal: 600 };
    expect(dayKcal({ morning: big, lunch: big, lunchDrink: a })).toBeGreaterThan(MAX_KCAL);
    expect(dayKcal({ morning: a, lunch: big })).toBeLessThanOrEqual(MAX_KCAL);
  });
});

describe('edit picker search', () => {
  const d: Dish = { en: 'Malatang bowl', vi: 'x', detail: 'tofu, corn' };
  it('matches the name only, ignores case and spaces around, empty matches all', () => {
    expect(matchDish(d, ' MALA ')).toBe(true);
    expect(matchDish(d, 'corn')).toBe(false); // detail is not shown, so not searched
    expect(matchDish(d, '')).toBe(true);
    expect(matchDish(d, 'pizza')).toBe(false);
    expect(matchDish({ en: 'Pho', vi: 'x' }, 'pho')).toBe(true);
  });
});

describe('search results', () => {
  const list = ['Grilled chicken', 'Pho', 'Chicken rice', 'Thai chicken', 'Chicken chop', 'Chicken rice'].map(en => ({ en, vi: en }));
  const names = (q: string) => searchDishes(list, q).map(d => d.en);

  it('keeps only matches, earliest match first, list order for ties, repeated names included', () => {
    expect(names(' CHICKEN ')).toEqual(['Chicken rice', 'Chicken chop', 'Chicken rice', 'Thai chicken', 'Grilled chicken']);
  });

  it('keeps the original order with an empty query', () => {
    expect(names('  ')).toEqual(list.map(d => d.en));
  });

  it('cuts the name around the match', () => {
    expect(splitMatch('Thai Chicken rice', ' chicken ')).toEqual(['Thai ', 'Chicken', ' rice']);
    expect(splitMatch('Pho', '')).toEqual(['Pho', '', '']);
    expect(splitMatch('Pho', 'rice')).toEqual(['Pho', '', '']);
  });
});

describe('rollDay with a locked heavy lunch', () => {
  it('picks a morning that still fits', () => {
    const d = (kcal: number) => ({ en: `${kcal}`, vi: '', kcal });
    const r = rollDay({ morning: [d(350), d(100)], morningDrink: [d(0)], lunch: [d(800)], lunchDrink: [d(0)] }, () => 0);
    expect(r.morning.kcal).toBe(100);
  });
});

describe('hand typed food', () => {
  const dish = (kcal?: number, en = 'x') => ({ en, vi: en, kcal });
  const old: Entry = { at: '2026-01-01T12:00:00.000Z', morning: dish(100), lunch: dish(500) };

  it('leaves old and empty entries as they were', () => {
    expect(dayKcal(old)).toBe(600);
    expect(dayKcal({})).toBe(0);
    expect(cleanExtras(old.extras)).toEqual([]);
  });

  it('counts extras next to the old fields and keeps them through an edit', () => {
    const e: Entry = { ...old, extras: [dish(50, 'Apple')] };
    expect(dayKcal(e)).toBe(650);
    expect(cleanExtras(e.extras)).toEqual(e.extras);
  });

  it('drops blank rows and refuses calories without a name', () => {
    expect(cleanExtras([dish(undefined, ' '), dish(90, ' Cake ')])).toEqual([dish(90, 'Cake')]);
    expect(cleanExtras([dish(90, '')])).toBeNull();
  });
});

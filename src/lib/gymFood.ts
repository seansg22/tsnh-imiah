// en and vi can hold the same text. `place` and `kcal` are only on history entries saved while the
// page used scraped food data (since removed), so keep reading them: nothing the user saved may vanish.
// `detail` (e.g. the toppings of a malatang bowl) is optional and no longer shown anywhere, but kept so saved entries stay intact.
export type Dish = { en: string; vi: string; place?: string; kcal?: number; detail?: string };

// small line under a dish name: the calories (place and detail are not shown)
export const dishSub = (d: Dish) => (d.kcal ? `~${d.kcal} kcal` : '');

// the drinks are optional: entries saved before drinks existed do not have them
// `extras` is food typed by hand, any number of them. Older entries do not have it
export type Entry = { at: string; morning: Dish; lunch: Dish; morningDrink?: Dish; lunchDrink?: Dish; extras?: Dish[] };

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

// history is newest first and holds one record per day: keep the newest of each day
export function onePerDay(list: Entry[]): Entry[] {
  const seen = new Set<string>();
  return list.filter(e => {
    const k = dayKey(e.at);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// the date input works with YYYY-MM-DD (local time)
const pad = (n: number) => String(n).padStart(2, '0');
export const dateValue = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// the `at` of a new entry for a chosen date: `now` (keeps the time) when it is today, else noon of that day
export const atOfDate = (value: string, now: string) => {
  if (dateValue(now) === value) return now;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toISOString();
};

// is there already a record on the day of `at`?
export const dateTaken = (list: { at: string }[], at: string) => list.some(e => dayKey(e.at) === dayKey(at));

// add a new entry, newest day first (it may be an older date)
export const addEntry = <T extends { at: string }>(list: T[], entry: T) => [entry, ...list].sort((a, b) => b.at.localeCompare(a.at));

// the diet rule: morning + lunch, food and drinks together, stay at or under this
export const MAX_KCAL = 1000;

const kcalOf = (d?: Dish) => d?.kcal ?? 0;

// total of everything in a day's record (entries saved before calories or drinks count what they have)
export const dayKcal = (e: Partial<Omit<Entry, 'at'>>) =>
  kcalOf(e.morning) + kcalOf(e.lunch) + kcalOf(e.morningDrink) + kcalOf(e.lunchDrink) + extrasKcal(e.extras);

export const extrasKcal = (list: Dish[] = []) => list.reduce((sum, d) => sum + kcalOf(d), 0);

// the typed rows as they are saved: blank rows are dropped. null when a row has calories but no name
export function cleanExtras(rows: Dish[] = []): Dish[] | null {
  const filled = rows.filter(d => d.en.trim() || d.kcal);
  if (filled.some(d => !d.en.trim())) return null;
  return filled.map(d => ({ ...d, en: d.en.trim(), vi: d.en.trim() }));
}

// the choices for an edit picker: the list, plus the saved dish when it is not in the list (an old entry
// may hold a dish that was removed later), so opening an edit never loses or changes what the user saved
export const withCurrent = (list: Dish[], cur?: Dish) => (cur && !list.some(d => d.en === cur.en) ? [cur, ...list] : list);

// search box of the edit picker: matches the name, ignoring case
export const matchDish = (d: Dish, q: string) => d.en.toLowerCase().includes(q.trim().toLowerCase());

const matchAt = (name: string, q: string) => name.toLowerCase().indexOf(q.trim().toLowerCase());

// the matches, the earliest match first (so names starting with the query lead). The sort is stable: ties
// and an empty query keep the list order.
export const searchDishes = (list: Dish[], q: string) =>
  list.filter(d => matchDish(d, q)).sort((a, b) => matchAt(a.en, q) - matchAt(b.en, q));

// a name cut into [before, match, after] for highlighting. No query or no match: all in `before`.
export const splitMatch = (name: string, q: string): [string, string, string] => {
  const len = q.trim().length;
  const i = len ? matchAt(name, q) : -1;
  return i < 0 ? [name, '', ''] : [name.slice(0, i), name.slice(i, i + len), name.slice(i + len)];
};

export type Day = { morning: Dish; morningDrink: Dish; lunch: Dish; lunchDrink: Dish };
type Pools = { morning: Dish[]; morningDrink: Dish[]; lunch: Dish[]; lunchDrink: Dish[] };

const pairs = (food: Dish[], drink: Dish[]) => food.flatMap(f => drink.map(d => [f, d] as const));
const pairKcal = ([f, d]: readonly [Dish, Dish]) => kcalOf(f) + kcalOf(d);

// Heuristic: lunch is the big meal (it has to last from 12pm to 7pm), breakfast is small or skipped.
// - Morning: food + drink at most MORNING_MAX_KCAL, so a big lunch always fits under MAX_KCAL. Half the time
//   the food is the "skip" item (the one with no calories) when the list has one, otherwise an even pick.
// - Lunch: the food itself has to be at least MIN_LUNCH_KCAL. Of the food + drink pairs that fit in what is
//   left of MAX_KCAL, only the big ones are candidates (at least BIG_SHARE of the biggest pair), then an even pick.
// If nothing qualifies it falls back to the biggest lunch that fits, then to the lowest calorie lunch.
export const MORNING_MAX_KCAL = 400;
export const MIN_LUNCH_KCAL = 500;
const SKIP_CHANCE = 0.5;
const BIG_SHARE = 0.7;

// `used` is what is already eaten outside these four (the hand typed food)
export function rollDay(p: Pools, rand: () => number = Math.random, used = 0): Day {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  const morningPairs = pairs(p.morning, p.morningDrink);
  const light = morningPairs.filter(m => pairKcal(m) <= MORNING_MAX_KCAL);
  const lunches = pairs(p.lunch, p.lunchDrink);
  // leave room for the lightest lunch (matters when the lunch is locked to a heavy one)
  const lightest = Math.min(...lunches.map(pairKcal));
  const roomy = (light.length > 0 ? light : morningPairs).filter(m => pairKcal(m) + lightest <= MAX_KCAL - used);
  const mornings = roomy.length > 0 ? roomy : morningPairs;
  const skips = mornings.filter(([food]) => !food.kcal);
  const [morning, morningDrink] = skips.length > 0 && rand() < SKIP_CHANCE ? pick(skips) : pick(mornings);
  const left = MAX_KCAL - used - kcalOf(morning) - kcalOf(morningDrink);
  const fits = lunches.filter(l => pairKcal(l) <= left);
  const sizeable = fits.filter(([food]) => kcalOf(food) >= MIN_LUNCH_KCAL);
  const biggest = Math.max(0, ...sizeable.map(pairKcal));
  const big = sizeable.filter(l => pairKcal(l) >= BIG_SHARE * biggest);
  const biggestFit = fits.reduce<readonly [Dish, Dish] | undefined>((a, b) => (!a || pairKcal(b) > pairKcal(a) ? b : a), undefined);
  const [lunch, lunchDrink] =
    big.length > 0 ? pick(big) : biggestFit ?? lunches.reduce((a, b) => (pairKcal(b) < pairKcal(a) ? b : a));
  return { morning, morningDrink, lunch, lunchDrink };
}

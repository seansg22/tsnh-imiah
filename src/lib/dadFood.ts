// en and vi can hold the same text. `place` and `kcal` are only on history entries saved while the
// page used scraped food data (since removed), so keep reading them: nothing the user saved may vanish.
// `detail` (e.g. the toppings of a malatang bowl) is optional, so older entries without it still read fine.
export type Dish = { en: string; vi: string; place?: string; kcal?: number; detail?: string };

// small line under a dish name: the detail if there is one, then calories (place is not shown)
export const dishSub = (d: Dish) => [d.detail, d.kcal ? `~${d.kcal} kcal` : ''].filter(Boolean).join(' · ');

// the drinks are optional: entries saved before drinks existed do not have them
export type Entry = { at: string; morning: Dish; lunch: Dish; morningDrink?: Dish; lunchDrink?: Dish };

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

// a re-roll on the same day replaces that day's record
export const addToday = (list: Entry[], entry: Entry) => onePerDay([entry, ...list]);

// the diet rule: morning + lunch, food and drinks together, stay at or under this
export const MAX_KCAL = 1000;

const kcalOf = (d?: Dish) => d?.kcal ?? 0;

// total of everything in a day's record (entries saved before calories or drinks count what they have)
export const dayKcal = (e: Pick<Entry, 'morning' | 'lunch' | 'morningDrink' | 'lunchDrink'>) =>
  kcalOf(e.morning) + kcalOf(e.lunch) + kcalOf(e.morningDrink) + kcalOf(e.lunchDrink);

// the choices for an edit picker: the list, plus the saved dish when it is not in the list (an old entry
// may hold a dish that was removed later), so opening an edit never loses or changes what the user saved
export const withCurrent = (list: Dish[], cur?: Dish) => (cur && !list.some(d => d.en === cur.en) ? [cur, ...list] : list);

// search box of the edit picker: matches the name or the detail (e.g. toppings), ignoring case
export const matchDish = (d: Dish, q: string) => `${d.en} ${d.detail ?? ''}`.toLowerCase().includes(q.trim().toLowerCase());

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

export function rollDay(p: Pools, rand: () => number = Math.random): Day {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  const morningPairs = pairs(p.morning, p.morningDrink);
  const light = morningPairs.filter(m => pairKcal(m) <= MORNING_MAX_KCAL);
  const mornings = light.length > 0 ? light : morningPairs;
  const skips = mornings.filter(([food]) => !food.kcal);
  const [morning, morningDrink] = skips.length > 0 && rand() < SKIP_CHANCE ? pick(skips) : pick(mornings);
  const left = MAX_KCAL - kcalOf(morning) - kcalOf(morningDrink);
  const lunches = pairs(p.lunch, p.lunchDrink);
  const fits = lunches.filter(l => pairKcal(l) <= left);
  const sizeable = fits.filter(([food]) => kcalOf(food) >= MIN_LUNCH_KCAL);
  const biggest = Math.max(0, ...sizeable.map(pairKcal));
  const big = sizeable.filter(l => pairKcal(l) >= BIG_SHARE * biggest);
  const biggestFit = fits.reduce<readonly [Dish, Dish] | undefined>((a, b) => (!a || pairKcal(b) > pairKcal(a) ? b : a), undefined);
  const [lunch, lunchDrink] =
    big.length > 0 ? pick(big) : biggestFit ?? lunches.reduce((a, b) => (pairKcal(b) < pairKcal(a) ? b : a));
  return { morning, morningDrink, lunch, lunchDrink };
}

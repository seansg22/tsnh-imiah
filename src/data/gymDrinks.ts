import type { Dish } from '../lib/gymFood';

// Drinks. kcal: from HPB's SgFoodID (new drinks too: see the note at the top of gymLunch.ts). Kopi siu dai 150,
// 3 in 1 white coffee less sugar 148, americano 14 per 450g cup, Koi uses HPB "Milk tea (no topping)" 320 for
// 500ml (HPB has no low-fat one). Office latte is an estimate (about 180ml milk, unsweetened). Luckin keeps
// Luckin Singapore's published figures for a medium cup. Great Nanyang kopi is the only Great Nanyang drink
// here because it is the one that gets ordered. The office machine drinks are free (cost 0).
// row: [drink, place, kcal]
type Row = [string, string, number];
const dishes = (rows: Row[]): Dish[] => rows.map(([en, place, kcal]) => ({ en, vi: en, place, kcal }));

// morning: no Luckin
export const MORNING_DRINKS: Dish[] = dishes([
  ['Great Nanyang kopi, less sweet', 'Great Nanyang', 150],
  ['Office latte', 'Office', 120],
  ['Office americano', 'Office', 10],
  ['OldTown less sugar coffee pack', 'Office', 150],
]);

// lunch: everything in the morning list, plus Luckin and Koi
export const LUNCH_DRINKS: Dish[] = [
  ...MORNING_DRINKS,
  ...dishes([
    ['Luckin latte', 'Luckin', 158],
    ['Luckin coconut latte', 'Luckin', 254],
    ['Luckin fizzy pomelo americano', 'Luckin', 158],
    ['Koi low-fat milk tea (no pearl)', 'Koi', 320],
  ]),
];

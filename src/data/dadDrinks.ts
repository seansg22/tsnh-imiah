import type { Dish } from '../lib/dadFood';

// Drinks. Luckin (Geneo): calories are Luckin Singapore's published figures for a medium cup (latte 158,
// coconut latte 254, pomelo americano 158; a large pomelo is 231). Koi low-fat milk tea with no pearl: Koi
// says a regular 500g milk tea is about 300 kcal and low-fat has about 30% less fat, so about 260 at the
// normal sugar level (about 200 at 25% sugar). Great Nanyang kopi, less sweet (kopi siu dai, condensed milk):
// HPB's figure is 150 kcal for a 250ml cup, against 193 for a regular kopi (stalls pour differently). It is the
// only Great Nanyang drink here because it is the one that gets ordered. The office machine drinks are free (cost 0), calories are my estimates. OldTown White Coffee
// 3 in 1 Less Sugar pack: 454 kcal per 100g on the pack, so about 145 for a 31.6g Singapore sachet (159 for
// the 35g one).
// row: [drink, place, kcal]
type Row = [string, string, number];
const dishes = (rows: Row[]): Dish[] => rows.map(([en, place, kcal]) => ({ en, vi: en, place, kcal }));

// morning: no Luckin
export const MORNING_DRINKS: Dish[] = dishes([
  ['Great Nanyang kopi, less sweet', 'Great Nanyang', 150],
  ['Office latte', 'Office', 120],
  ['Office americano', 'Office', 5],
  ['OldTown less sugar coffee pack', 'Office', 145],
]);

// lunch: everything in the morning list, plus Luckin and Koi
export const LUNCH_DRINKS: Dish[] = [
  ...MORNING_DRINKS,
  ...dishes([
    ['Luckin latte', 'Luckin', 158],
    ['Luckin coconut latte', 'Luckin', 254],
    ['Luckin fizzy pomelo americano', 'Luckin', 158],
    ['Koi low-fat milk tea (no pearl)', 'Koi', 260],
  ]),
];

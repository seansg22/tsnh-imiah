import type { Dish } from '../lib/gymFood';

// breakfast = bread at BreadTalk Geneo, finger food at Kent Ridge, or nothing.
// BreadTalk's site has no in-store menu, so these are its well-known buns (not checked against the
// Geneo shelf). kcal: from HPB's SgFoodID (new dishes too: see the note at the top of gymLunch.ts). Garlic
// bread is HPB's 318 per 81g cut to one slice, cheese sausage and nut bread are built from HPB parts, the Kent
// Ridge finger food is an estimate for one small piece.
export const MORNING: Dish[] = [
  { en: 'Garlic bread (1 slice)', vi: 'Bánh mì bơ tỏi (1 lát)', place: 'BreadTalk (Geneo)', kcal: 160 },
  { en: 'Ham and cheese bun', vi: 'Bánh mì giăm bông phô mai', place: 'BreadTalk (Geneo)', kcal: 200 },
  { en: 'Sausage bun', vi: 'Bánh mì xúc xích', place: 'BreadTalk (Geneo)', kcal: 180 },
  { en: 'Cheese sausage bun', vi: 'Bánh mì xúc xích phô mai', place: 'BreadTalk (Geneo)', kcal: 250 },
  { en: 'Cheese bread', vi: 'Bánh mì phô mai', place: 'BreadTalk (Geneo)', kcal: 200 },
  { en: 'Nut bread', vi: 'Bánh mì hạt', place: 'BreadTalk (Geneo)', kcal: 300 },
  { en: 'Flosss bun', vi: 'Bánh mì ruốc Flosss', place: 'BreadTalk (Geneo)', kcal: 260 },
  { en: 'Chicken floss bun', vi: 'Bánh mì ruốc gà', place: 'BreadTalk (Geneo)', kcal: 260 },
  { en: 'Yam cake (1 piece)', vi: 'Bánh khoai môn (1 miếng)', place: 'Kent Ridge', kcal: 125 },
  { en: 'Carrot cake, steamed (1 piece)', vi: 'Bánh củ cải hấp (1 miếng)', place: 'Kent Ridge', kcal: 100 },
  { en: 'Nothing, skip breakfast', vi: 'Bỏ bữa sáng' },
];

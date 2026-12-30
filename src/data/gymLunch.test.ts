import { describe, expect, it } from 'vitest';
import { MIN_LUNCH_KCAL } from '../lib/gymFood';
import { LUNCH, MAX_SGD } from './gymLunch';

const MEAT = /chicken|beef|pork|duck|mutton|fish|salmon|prawn|tuna|saba|ham|salami|pepperoni|bacon|brisket|meat|seafood|sausage|turkey|eel|clam|steak/i;

describe('lunch list', () => {
  it('has real entries: a name and calories on every one (general dishes have no place)', () => {
    expect(LUNCH.length).toBeGreaterThan(60);
    for (const d of LUNCH) {
      expect(d.en.trim()).not.toBe('');
      expect(d.kcal).toBeGreaterThan(0);
    }
  });

  it('names are unique (they are React keys), with steamed and grilled chicken rice', () => {
    const names = LUNCH.map(d => d.en);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(expect.arrayContaining(['Steamed chicken rice', 'Grilled chicken rice']));
  });

  it('every dish has meat or fish (nothing meat-free)', () => {
    const meatless = LUNCH.filter(d => !MEAT.test(`${d.en} ${d.detail ?? ''}`)).map(d => d.en);
    expect(meatless).toEqual([]);
  });

  it('keeps the S$12 limit and drops the dishes that were taken out', () => {
    expect(MAX_SGD).toBe(12);
    const names = LUNCH.map(d => d.en);
    expect(names).not.toContain('Kitsune udon');
    expect(names).not.toContain('Kake udon');
    expect(names).toContain('Niku udon: chicken steak');
    expect(names).not.toContain('Pork kimchi udon'); // S$12.90
    expect(names).not.toContain('Classic curry udon'); // no meat
  });

  it('Yang Guo Fu and Salad Crunch have several healthy bowls, each with its toppings', () => {
    for (const [prefix, min] of [['Malatang', 5], ['Salad:', 4]] as const) {
      const bowls = LUNCH.filter(d => d.en.startsWith(prefix));
      expect(bowls.length).toBeGreaterThanOrEqual(min);
      for (const b of bowls) {
        expect(b.detail?.trim()).toBeTruthy();
        expect(b.kcal).toBeLessThanOrEqual(850);
      }
      expect(new Set(bowls.map(b => b.en)).size).toBe(bowls.length);
    }
  });

  it('Salad Crunch suggestions use different proteins and different dressings', () => {
    const salads = LUNCH.filter(d => d.en.startsWith('Salad:')).map(d => d.en.replace('Salad: ', '').split(' + '));
    expect(new Set(salads.map(([protein]) => protein)).size).toBe(salads.length);
    expect(new Set(salads.map(([, dressing]) => dressing)).size).toBe(salads.length);
  });

  it('has Poke Theory, Pasta Express, WOK HEY and Subway dishes, and Pho Lotus has many', () => {
    const count = (place: string) => LUNCH.filter(d => d.place === place).length;
    expect(count('Poke Theory')).toBeGreaterThanOrEqual(3);
    expect(count('Pasta Express')).toBeGreaterThanOrEqual(3);
    expect(count('WOK HEY')).toBeGreaterThanOrEqual(8);
    expect(count('Subway')).toBeGreaterThanOrEqual(8);
    expect(count('Hawkerlab (Pho Lotus)')).toBeGreaterThanOrEqual(8);
  });

  it('enough dishes are big enough for lunch (the roll skips the small ones)', () => {
    const big = LUNCH.filter(d => (d.kcal ?? 0) >= MIN_LUNCH_KCAL);
    expect(big.length).toBeGreaterThan(40);
    // every shop except the pure small-portion ones has at least one dish that can be rolled
    for (const place of new Set(LUNCH.map(d => d.place))) {
      if (['Subway', 'Hugabo'].includes(place ?? '')) continue; // Subway 6-inch subs are mostly small
      expect(big.some(d => d.place === place)).toBe(true);
    }
  });

  it('Crave has its 4 one-person nasi lemak plates, no buckets or sides', () => {
    const crave = LUNCH.filter(d => d.place === 'Crave Nasi Lemak');
    expect(crave.length).toBe(4);
    expect(crave.every(d => d.en.startsWith('Nasi lemak'))).toBe(true);
  });

  it('no dish has tuna', () => {
    expect(LUNCH.filter(d => /tuna/i.test(`${d.en} ${d.detail ?? ''}`)).map(d => d.en)).toEqual([]);
  });

  it('no dish has prawn or shrimp as its only protein', () => {
    expect(LUNCH.filter(d => /prawn|shrimp/i.test(`${d.en} ${d.detail ?? ''}`)).map(d => d.en)).toEqual([]);
  });

  it('Idaten matches its menu board: niku udon at S$10.90 and two dons, no meat-free or fried bowls', () => {
    const idaten = LUNCH.filter(d => d.place === 'Idaten Udon');
    expect(idaten.map(d => d.en)).toEqual(['Niku udon: chicken steak', 'Niku udon: beef', 'Niku udon: pork', 'Beef sukiyaki don', 'Pork kimchi don']);
  });
});

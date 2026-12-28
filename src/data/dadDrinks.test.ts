import { describe, expect, it } from 'vitest';
import { LUNCH_DRINKS, MORNING_DRINKS } from './dadDrinks';

describe('drinks', () => {
  it('lunch has the Luckin, Great Nanyang, office and Koi drinks, each with calories', () => {
    const names = LUNCH_DRINKS.map(d => d.en);
    expect(names).toEqual(expect.arrayContaining([
      'Luckin latte', 'Luckin coconut latte', 'Luckin fizzy pomelo americano', 'Great Nanyang kopi, less sweet',
      'Office latte', 'Office americano', 'OldTown less sugar coffee pack', 'Koi low-fat milk tea (no pearl)',
    ]));
    for (const d of LUNCH_DRINKS) expect(d.kcal).toBeGreaterThan(0);
  });

  it('morning has no Luckin and no Koi', () => {
    const names = MORNING_DRINKS.map(d => d.en);
    expect(names).toEqual(['Great Nanyang kopi, less sweet', 'Office latte', 'Office americano', 'OldTown less sugar coffee pack']);
    expect(names.some(n => n.includes('Luckin') || n.includes('Koi'))).toBe(false);
  });

  it('Great Nanyang has only the less sweet kopi, at HPB 150 kcal', () => {
    const gn = LUNCH_DRINKS.filter(d => d.place === 'Great Nanyang');
    expect(gn.map(d => [d.en, d.kcal])).toEqual([['Great Nanyang kopi, less sweet', 150]]);
  });
});

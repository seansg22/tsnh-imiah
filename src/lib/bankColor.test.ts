import { describe, expect, it } from 'vitest';
import { BANK_COLORS, BANKS } from '../data/banks';
import { cardVars, luminance } from './bankColor';

describe('cardVars', () => {
  it('always uses white text, on a background deep enough to read it', () => {
    for (const color of Object.values(BANK_COLORS)) {
      const vars = cardVars(color)!;
      expect(vars['--c-appText']).toBe('255 255 255');
      expect(luminance(vars['--c-surface'].split(' ').map(Number))).toBeLessThanOrEqual(0.25);
    }
  });
  it('keeps the theme card without a color', () => expect(cardVars(undefined)).toBeUndefined());
  it('only has colors for known banks', () => {
    const ids = new Set(BANKS.map(b => b.id));
    expect(Object.keys(BANK_COLORS).filter(id => !ids.has(id))).toEqual([]);
  });
});

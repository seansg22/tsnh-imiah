import { describe, expect, it } from 'vitest';
import { dropIndex, moved, shiftOf } from './sortDrag';

// heights 100, 200, 100 with a gap of 20
const boxes = [{ top: 0, height: 100 }, { top: 120, height: 200 }, { top: 340, height: 100 }];

describe('sortDrag', () => {
  it('moves a slot once the leading edge passes a middle', () => {
    expect(dropIndex(boxes, 0, 120)).toBe(0);
    expect(dropIndex(boxes, 0, 121)).toBe(1);
    expect(dropIndex(boxes, 0, 999)).toBe(2);
    expect(dropIndex(boxes, 2, -999)).toBe(0);
  });

  it('slides the others and lands the dragged card in the gap', () => {
    expect([0, 1, 2].map(i => shiftOf(boxes, 0, 2, i))).toEqual([340, -120, -120]);
    expect([0, 1, 2].map(i => shiftOf(boxes, 2, 0, i))).toEqual([120, 120, -340]);
  });

  it('reorders the list', () => {
    expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  });
});

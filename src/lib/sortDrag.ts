// the math of drag to reorder, for cards of different heights
export type Box = { top: number; height: number };

// the slot the dragged card lands in: its leading edge must pass the middle of the other card
export function dropIndex(boxes: Box[], from: number, dy: number): number {
  const top = boxes[from].top + dy;
  const bottom = top + boxes[from].height;
  let to = from;
  boxes.forEach((b, i) => {
    const mid = b.top + b.height / 2;
    if (i > from && bottom > mid) to = Math.max(to, i);
    if (i < from && top < mid) to = Math.min(to, i);
  });
  return to;
}

// how far card i slides while card `from` hovers over slot `to`
export function shiftOf(boxes: Box[], from: number, to: number, i: number): number {
  if (i === from) {
    const end = (j: number) => boxes[j].top + boxes[j].height;
    return to > from ? end(to) - end(from) : boxes[to].top - boxes[from].top;
  }
  const gap = boxes.length > 1 ? boxes[1].top - boxes[0].top - boxes[0].height : 0;
  const step = boxes[from].height + gap;
  if (i > from && i <= to) return -step;
  if (i < from && i >= to) return step;
  return 0;
}

export function moved<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

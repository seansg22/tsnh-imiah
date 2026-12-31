import { useEffect, useRef, useState, type ReactNode } from 'react';
import { dropIndex, shiftOf, type Box } from '../../lib/sortDrag';

const HOLD_MS = 250; // touch: hold this long to pick a card up, so a swipe still scrolls
const SLOP = 8; // px of movement that means "scrolling" (touch) or "dragging" (mouse)
const SETTLE_MS = 220; // the slide animation
const EDGE = 90; // px from the screen edge where the page scrolls by itself

type Drag = { from: number; to: number; dy: number; boxes: Box[]; dropping?: boolean };

// a vertical list reordered by drag and drop: long press on touch, plain drag with a mouse
export function SortableList<T extends { id: string }>({ items, onMove, render, className }: { items: T[]; onMove: (from: number, to: number) => void; render: (item: T) => ReactNode; className?: string }) {
  const listRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const stop = useRef<(() => void) | null>(null); // ends the gesture in progress
  const dragged = useRef(false); // swallows the click that follows a drag

  useEffect(() => () => stop.current?.(), []);

  function start(e: React.PointerEvent, from: number) {
    if (stop.current || !e.isPrimary || e.button !== 0 || items.length < 2) return;
    dragged.current = false;
    const mouse = e.pointerType === 'mouse';
    const x0 = e.clientX;
    const y0 = e.clientY;
    let y = y0;
    let scroll0 = 0;
    let boxes: Box[] | null = null; // set once the card is picked up
    let to = from;
    let frame = 0;
    let settle = 0;

    const paint = () => {
      if (!boxes) return;
      const dy = y - y0 + window.scrollY - scroll0;
      to = dropIndex(boxes, from, dy);
      setDrag({ from, to, dy, boxes });
    };
    // one loop per drag: scrolls the page while the finger rests near an edge
    const autoScroll = () => {
      const speed = y < EDGE ? (y - EDGE) / 6 : y > window.innerHeight - EDGE ? (y - window.innerHeight + EDGE) / 6 : 0;
      const before = window.scrollY;
      if (speed) window.scrollBy(0, speed);
      if (window.scrollY !== before) paint();
      frame = requestAnimationFrame(autoScroll);
    };
    const pickUp = () => {
      boxes = Array.from(listRef.current!.children, el => ({ top: (el as HTMLElement).offsetTop, height: (el as HTMLElement).offsetHeight }));
      scroll0 = window.scrollY;
      dragged.current = true;
      navigator.vibrate?.(10);
      paint();
      frame = requestAnimationFrame(autoScroll);
    };
    const hold = mouse ? 0 : window.setTimeout(pickUp, HOLD_MS);

    const unlisten = () => {
      clearTimeout(hold);
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('touchmove', block);
    };
    const finish = () => {
      unlisten();
      clearTimeout(settle);
      stop.current = null;
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      y = ev.clientY;
      if (boxes) return paint();
      if (Math.hypot(ev.clientX - x0, y - y0) < SLOP) return;
      if (mouse) pickUp();
      else finish(); // moved before the hold ended: it is a scroll
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!boxes) return finish();
      unlisten();
      if (ev.type === 'pointercancel') to = from;
      // glide into the slot first, then save the new order
      setDrag({ from, to, dy: shiftOf(boxes, from, to, from), boxes, dropping: true });
      settle = window.setTimeout(() => {
        finish();
        setDrag(null);
        if (to !== from) onMove(from, to);
      }, SETTLE_MS);
    };
    // the page must not scroll under a picked up card; added now, iOS ignores it if added mid touch
    const block = (ev: TouchEvent) => { if (boxes) ev.preventDefault(); };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('touchmove', block, { passive: false });
    stop.current = finish;
  }

  return (
    // relative: offsetTop of the cards is measured from here
    <div ref={listRef} className={`relative ${className ?? ''}`}>
      {items.map((item, i) => {
        const active = drag?.from === i;
        const shift = !drag ? 0 : active ? drag.dy : shiftOf(drag.boxes, drag.from, drag.to, i);
        const lifted = active && !drag?.dropping;
        return (
          <div
            key={item.id}
            onPointerDown={e => start(e, i)}
            onClickCapture={e => { if (dragged.current) { e.stopPropagation(); e.preventDefault(); dragged.current = false; } }}
            onContextMenu={e => e.preventDefault()}
            onDragStart={e => e.preventDefault()}
            className={`select-none [-webkit-touch-callout:none] ${active ? 'relative z-10' : ''}`}
            style={drag ? {
              transform: `translate3d(0, ${shift}px, 0)`,
              scale: lifted ? '1.03' : '1',
              // the lifted card follows the finger with no delay; only its lift and drop are eased
              transition: lifted ? 'scale 0.2s' : `transform ${SETTLE_MS}ms cubic-bezier(0.2, 0, 0, 1), scale ${SETTLE_MS}ms`,
              willChange: 'transform',
            } : undefined}
          >
            {render(item)}
          </div>
        );
      })}
    </div>
  );
}

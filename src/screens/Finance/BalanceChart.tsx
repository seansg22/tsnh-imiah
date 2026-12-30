import { useRef, useState } from 'react';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { Circle, Square } from 'lucide-react';
import { useLang } from '../../i18n/langContext';

// the one line chart of the Finance pages: money or a price over time.
// marks: buys (circle) and sales (square) on a stock
// Nothing to touch: the highest, lowest, first and last numbers are written on it.
// stock: a stock price, one point a day. It shows 30 days (dragged sideways for older ones), with the
// high and low of those days by name
const WINDOW = 31; // days, both ends counted
export function BalanceChart({ title, points: every, format, marks = [], stock }: { title: string; points: { date: string; value: number }[]; format: (n: number) => string; marks?: { date: string; price: number; sell?: boolean }[]; stock?: boolean }) {
  const { lang, t } = useLang();
  const [back, setBack] = useState(0); // days dragged into the past
  const drag = useRef<{ x: number; back: number }>(undefined);
  const dragged = useRef(false); // the end of a drag must not open the card around the chart
  const oldest = stock ? Math.max(0, every.length - WINDOW) : 0;
  const to = every.length - Math.min(back, oldest);
  const points = stock ? every.slice(Math.max(0, to - WINDOW), to) : every;
  if (points.length < 2) return null; // one day of data is no line

  const values = points.map(p => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const shown = marks.filter(m => !stock || (m.date >= points[0].date && m.date <= points[points.length - 1].date));
  // the picture also has room for the marks
  const all = [...values, ...shown.map(m => m.price)];
  const low = Math.min(...all);
  const span = Math.max(...all) - low || 1;
  const first = points[0];
  const last = points[points.length - 1];
  const start = parseISO(first.date);
  const days = differenceInCalendarDays(parseISO(last.date), start) || 1;
  const x = (date: string) => 6 + (Math.max(0, differenceInCalendarDays(parseISO(date), start)) / days) * 308;
  const y = (v: number) => 18 + (1 - (v - low) / span) * 74; // room above and below for a number
  const xs = points.map(p => x(p.date));
  const ys = points.map(p => y(p.value));
  const line = `M${xs[0]},${ys[0]}` + xs.slice(1).map((px, i) => `L${px},${ys[i + 1]}`).join('');
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  const change = last.value - first.value;

  // the number stays inside the picture: near an edge it grows toward the middle
  const mark = (value: number, dy: number, name?: string) => {
    const i = values.lastIndexOf(value);
    return (
      <>
        <circle cx={xs[i]} cy={ys[i]} r="3.5" className="fill-peachDark stroke-surface" strokeWidth="1.5" />
        <text x={xs[i]} y={ys[i] + dy} textAnchor={xs[i] < 107 ? 'start' : xs[i] > 213 ? 'end' : 'middle'} className="fill-app-text text-[11px] font-extrabold tabular-nums">{name && `${name} `}{format(value)}</text>
      </>
    );
  };
  const end = (p: { date: string; value: number }, side: string) => (
    <div className={side}>
      <p className="text-[10px] text-textMuted">{day(p.date)}</p>
      {!stock && <p className="text-xs font-extrabold tabular-nums text-app-text">{format(p.value)}</p>}
    </div>
  );

  return (
    <figure className="mt-3">
      <figcaption className="flex justify-between gap-2 text-[11px]">
        <span className="text-textMuted">{title}</span>
        {!stock && <span className={`font-extrabold tabular-nums ${change < 0 ? 'text-red-500' : 'text-peachDark'}`}>{change < 0 ? '-' : '+'}{format(Math.abs(change))}</span>}
      </figcaption>
      <svg viewBox="0 0 320 110" role="img" aria-label={title} className={`mt-1 w-full text-peachDark ${stock ? 'cursor-grab touch-pan-y select-none' : ''}`}
        {...(stock && {
          onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => {
            drag.current = { x: e.clientX, back: Math.min(back, oldest) };
            dragged.current = false;
            e.currentTarget.setPointerCapture(e.pointerId);
          },
          onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => {
            if (!drag.current) return;
            const dx = e.clientX - drag.current.x;
            if (Math.abs(dx) > 4) dragged.current = true;
            const days = Math.round((dx / e.currentTarget.clientWidth) * (WINDOW - 1));
            setBack(Math.max(0, Math.min(oldest, drag.current.back + days)));
          },
          onPointerUp: () => { drag.current = undefined; },
          onPointerCancel: () => { drag.current = undefined; },
          onClick: (e: React.MouseEvent) => { if (dragged.current) e.stopPropagation(); },
        })}>
        <path d={`${line}V110H${xs[0]}Z`} fill="currentColor" opacity="0.1" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        {shown.map((m, i) => (m.sell
          ? <rect key={i} x={x(m.date) - 4} y={y(m.price) - 4} width="8" height="8" className="fill-app-text stroke-surface" strokeWidth="1.5" />
          : <circle key={i} cx={x(m.date)} cy={y(m.price)} r="4.5" className="fill-chart3 stroke-surface" strokeWidth="1.5" />))}
        {/* the first and last numbers are already written below */}
        {(stock || (max !== first.value && max !== last.value)) && mark(max, -7, stock ? t('stock.high') : undefined)}
        {(stock || (min !== first.value && min !== last.value)) && mark(min, 14, stock ? t('stock.low') : undefined)}
      </svg>
      <div className="flex justify-between gap-2">
        {end(first, 'text-left')}
        {end(last, 'text-right')}
      </div>
      {stock && (
        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-textMuted">
          <div className="flex gap-3 font-bold">
            <span className="flex items-center gap-1"><Circle size={9} fill="currentColor" className="text-chart3" />{t('stock.bought')}</span>
            {marks.some(m => m.sell) && <span className="flex items-center gap-1"><Square size={9} fill="currentColor" className="text-app-text" />{t('stock.sold')}</span>}
          </div>
          {oldest > 0 && <span>{t('stock.drag')}</span>}
        </div>
      )}
    </figure>
  );
}

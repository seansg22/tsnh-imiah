import { differenceInCalendarDays, parseISO } from 'date-fns';
import { useLang } from '../../i18n/langContext';

// money over time, as steps: it holds until the next point.
// Nothing to touch: the highest, lowest, first and last numbers are written on it
export function BalanceChart({ title, points, format }: { title: string; points: { date: string; value: number }[]; format: (n: number) => string }) {
  const { lang } = useLang();
  if (points.length < 2) return null; // one day of data is no line

  const values = points.map(p => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const first = points[0];
  const last = points[points.length - 1];
  const start = parseISO(first.date);
  const days = differenceInCalendarDays(parseISO(last.date), start) || 1;
  const xs = points.map(p => 6 + (differenceInCalendarDays(parseISO(p.date), start) / days) * 308);
  const ys = points.map(p => 18 + (1 - (p.value - min) / span) * 74); // room above and below for a number
  const line = `M${xs[0]},${ys[0]}` + xs.slice(1).map((x, i) => `H${x}V${ys[i + 1]}`).join('');
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  const change = last.value - first.value;

  // the number stays inside the picture: near an edge it grows toward the middle
  const mark = (value: number, dy: number) => {
    const i = values.lastIndexOf(value);
    return (
      <>
        <circle cx={xs[i]} cy={ys[i]} r="3.5" className="fill-peachDark stroke-surface" strokeWidth="1.5" />
        <text x={xs[i]} y={ys[i] + dy} textAnchor={xs[i] < 107 ? 'start' : xs[i] > 213 ? 'end' : 'middle'} className="fill-app-text text-[11px] font-extrabold tabular-nums">{format(value)}</text>
      </>
    );
  };
  const end = (p: { date: string; value: number }, side: string) => (
    <div className={side}>
      <p className="text-[10px] text-textMuted">{day(p.date)}</p>
      <p className="text-xs font-extrabold tabular-nums text-app-text">{format(p.value)}</p>
    </div>
  );

  return (
    <figure className="mt-3">
      <figcaption className="flex justify-between gap-2 text-[11px]">
        <span className="text-textMuted">{title}</span>
        <span className={`font-extrabold tabular-nums ${change < 0 ? 'text-red-500' : 'text-peachDark'}`}>{change < 0 ? '-' : '+'}{format(Math.abs(change))}</span>
      </figcaption>
      <svg viewBox="0 0 320 110" role="img" aria-label={title} className="mt-1 w-full text-peachDark">
        <path d={`${line}V110H${xs[0]}Z`} fill="currentColor" opacity="0.1" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        {/* the first and last numbers are already written below */}
        {max !== first.value && max !== last.value && mark(max, -7)}
        {min !== first.value && min !== last.value && mark(min, 14)}
      </svg>
      <div className="flex justify-between gap-2">
        {end(first, 'text-left')}
        {end(last, 'text-right')}
      </div>
    </figure>
  );
}

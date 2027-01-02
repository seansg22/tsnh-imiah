import { useEffect, useRef, useState, type ReactNode } from 'react';

// a filter row that stays at the top. Tinted only while stuck, so in its normal place it has no band
export function StickyBar({ className = '', children }: { className?: string; children: ReactNode }) {
  const mark = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    // the mark sits just above the bar: once it scrolls out over the top, the bar is stuck
    const seen = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < window.innerHeight / 2));
    seen.observe(mark.current!);
    return () => seen.disconnect();
  }, []);
  return (
    <>
      <div ref={mark} className="h-px -mb-px" />
      <div className={`sticky top-0 z-10 -mx-4 border-b px-4 py-2 ${stuck ? 'border-peachDark/40 bg-pageBottom/30 backdrop-blur-[120px]' : 'border-transparent'} ${className}`}>{children}</div>
    </>
  );
}

// a man's and a woman's face in the lucide style (lucide has none)
import type { ReactNode } from 'react';

type Props = { size?: number; strokeWidth?: number };

const svg = (size: number, strokeWidth: number, children: ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
    {/* eyes and smile */}
    <path d="M9.5 12.5h.01 M14.5 12.5h.01 M10 16a3 3 0 0 0 4 0" />
  </svg>
);

// short hair
export const ManIcon = ({ size = 24, strokeWidth = 2 }: Props) =>
  svg(size, strokeWidth, <>
    <circle cx="12" cy="12" r="9" />
    <path d="M3.6 9c3 .5 6.5-.5 8.400-3 1.500 2.500 4.800 3.500 8.400 3" />
  </>);

// long hair down both sides
export const WomanIcon = ({ size = 24, strokeWidth = 2 }: Props) =>
  svg(size, strokeWidth, <>
    <path d="M7 11v1.5a5 5 0 0 0 10 0V11c-3 0-5.500-1.500-6.500-3.500C9.800 9.500 8.500 10.700 7 11Z" />
    <path d="M7 19c-2 .5-3.500 0-4-1 1.500-1 1.500-3 1.500-7a7.500 7.500 0 0 1 15 0c0 4 0 6 1.500 7-.5 1-2 1.500-4 1" />
  </>);

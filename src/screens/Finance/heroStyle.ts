// the page's main total: tinted, glowing and centred, so it never reads as one more card
export const heroCard = 'rounded-3xl border-2 border-peachDark bg-surface bg-gradient-to-b from-peachDark/15 to-transparent px-4 py-4 text-center shadow-lg shadow-[rgb(var(--c-peachDark)/0.12)]';
export const heroPill = (down: boolean) => `mt-2 inline-block rounded-full px-3 py-1 text-sm font-extrabold tabular-nums ${down ? 'bg-red-500 text-white' : 'bg-peachDark text-pageBottom'}`;

// relative luminance (WCAG)
export function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map(c => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// theme variables for one card, so everything inside follows the bank color without new classes
export function cardVars(hex?: string): Record<string, string> | undefined {
  if (!hex) return undefined;
  // muted: 35% of the way to grey. Less bold without getting darker.
  const brand = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const grey = 0.3 * brand[0] + 0.59 * brand[1] + 0.11 * brand[2];
  let bg = brand.map(c => Math.round(c + (grey - c) * 0.35 + 12));
  // text is always white: deepen light colors (yellow) until it reads
  while (luminance(bg) > 0.25) bg = bg.map(c => Math.floor(c * 0.95));
  const fg = [255, 255, 255];
  const mix = (n: number) => bg.map((c, i) => Math.round(c + (fg[i] - c) * n)).join(' ');
  const shade = (to: number, n: number) => bg.map(c => Math.round(c + (to - c) * n)).join(' ');
  return {
    // glow in the top right corner, then light to deep across the card
    backgroundImage: `radial-gradient(110% 70% at 100% 0%, rgb(255 255 255 / 0.25), transparent 60%), linear-gradient(135deg, rgb(${shade(255, 0.18)}), rgb(${mix(0)}) 50%, rgb(${shade(0, 0.22)}))`,
    '--c-surface': mix(0),
    '--c-pageBottom': mix(0), // text on the filled button
    '--c-appText': mix(1),
    '--c-textMuted': mix(0.8),
    '--c-peachDark': mix(1),
    '--c-peachMid': mix(0.9),
    '--c-peach': mix(1),
    '--c-peachLight': mix(0.3),
    '--c-cream': mix(0.12),
  };
}

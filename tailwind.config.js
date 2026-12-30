/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // colors are CSS variables (src/index.css) so the Gym sub app can swap the palette
        cream: 'rgb(var(--c-cream) / <alpha-value>)',
        peach: 'rgb(var(--c-peach) / <alpha-value>)',
        peachLight: 'rgb(var(--c-peachLight) / <alpha-value>)',
        peachDark: 'rgb(var(--c-peachDark) / <alpha-value>)',
        peachMid: 'rgb(var(--c-peachMid) / <alpha-value>)',
        peachSoft: 'rgb(var(--c-peachSoft) / <alpha-value>)',
        pageTop: 'rgb(var(--c-pageTop) / <alpha-value>)',
        pageBottom: 'rgb(var(--c-pageBottom) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        warm: 'rgb(var(--c-warm) / <alpha-value>)',
        'app-text': 'rgb(var(--c-appText) / <alpha-value>)',
        textMuted: 'rgb(var(--c-textMuted) / <alpha-value>)',
        track: 'rgb(var(--c-track) / <alpha-value>)',
        chart1: 'rgb(var(--c-chart1) / <alpha-value>)',
        chart2: 'rgb(var(--c-chart2) / <alpha-value>)',
        chart3: 'rgb(var(--c-chart3) / <alpha-value>)',
        chart4: 'rgb(var(--c-chart4) / <alpha-value>)',
        chart5: 'rgb(var(--c-chart5) / <alpha-value>)',
        success: '#82C785',
      },
      fontFamily: {
        sans: ['Nunito', 'sans-serif'],
      },
    },
  },
  plugins: [require('@tailwindcss/typography')],
}


/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Channels, so opacity modifiers (bg-brand/40) work with colours chosen at run time.
        brand: 'rgb(var(--brand-rgb) / <alpha-value>)',
        'brand-ink': 'rgb(var(--brand-ink-rgb) / <alpha-value>)',
        'brand-soft': 'rgb(var(--brand-soft-rgb) / <alpha-value>)',
        'brand-line': 'rgb(var(--brand-line-rgb) / <alpha-value>)',
        'brand-deep': 'rgb(var(--brand-deep-rgb) / <alpha-value>)',
        page: 'rgb(var(--page-rgb) / <alpha-value>)',
        sand: 'rgb(var(--sand-rgb) / <alpha-value>)',
        ink: '#2a1a1d',
        muted: '#7d6b63',
        line: '#e7dccd',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        display: ['"Playfair Display"', '"El Messiri"', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(60,20,25,.05), 0 6px 22px rgba(60,20,25,.06)',
        pop: '0 24px 70px rgba(40,10,15,.28)',
      },
    },
  },
  plugins: [],
};

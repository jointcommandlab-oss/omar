/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: 'var(--brand)',
        'brand-ink': 'var(--brand-ink)',
        'brand-soft': 'var(--brand-soft)',
        'brand-line': 'var(--brand-line)',
        page: 'var(--page)',
        ink: '#1d1d1b',
        muted: '#6f6d66',
        line: '#e4e2dc',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        display: ['Fraunces', '"Noto Naskh Arabic"', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(0,0,0,.04), 0 4px 18px rgba(0,0,0,.05)',
        pop: '0 20px 60px rgba(0,0,0,.25)',
      },
    },
  },
  plugins: [],
};

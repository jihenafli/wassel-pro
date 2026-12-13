import type { Config } from 'tailwindcss'

// Les couleurs de marque viennent de variables CSS : chaque société charge SES couleurs à l'exécution
// (--brand-primary / --brand-secondary). Aucune couleur de société n'est codée dans les composants.
const rgb = (name: string) => `rgb(var(${name}) / <alpha-value>)`

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: rgb('--brand-primary-rgb'), accent: rgb('--brand-secondary-rgb') },
        ink: rgb('--ink-rgb'),
        paper: rgb('--paper-rgb'),
        line: rgb('--line-rgb'),
        mute: rgb('--mute-rgb'),
        signal: rgb('--amber-rgb'),
      },
      fontFamily: {
        sans: ['"Instrument Sans Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque Variable"', '"Instrument Sans Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      fontSize: { xs: ['0.8125rem', '1.15rem'], sm: ['0.875rem', '1.35rem'], base: ['0.9375rem', '1.5rem'] },
      boxShadow: { sheet: '0 1px 0 rgb(16 29 53 / 0.04), 0 8px 24px -12px rgb(16 29 53 / 0.12)', pop: '0 24px 64px -16px rgb(16 29 53 / 0.35)' },
      keyframes: { rise: { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } }, slide: { from: { transform: 'translateX(100%)' }, to: { transform: 'none' } } },
      animation: { rise: 'rise .22s ease-out', slide: 'slide .24s cubic-bezier(.2,.8,.2,1)' },
    },
  },
  plugins: [],
} satisfies Config

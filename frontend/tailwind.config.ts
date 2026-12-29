import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        resolvedesk: {
          cloud: '#F4F6FB',
          border: '#E2E8F0',
          navy: '#0F2942',
          sky: '#0EA5E9',
          'sky-bg': '#E0F2FE',
          'sky-text': '#0369A1',
          emerald: '#10B981',
          'emerald-bg': '#DCFCE7',
          'emerald-text': '#15803D',
          crimson: '#DC2626',
          'crimson-bg': '#FEE2E2',
          'crimson-text': '#B91C1C',
          amber: '#F59E0B',
          'amber-bg': '#FEF3C7',
          'amber-text': '#B45309',
          coral: '#E76F51',
        },
        'dark-canvas': '#0B1218',
        'dark-surface': '#111A22',
        'dark-elevated': '#16222C',
        'dark-border': '#263442',
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        body: ['"Instrument Sans"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Red Hat Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;

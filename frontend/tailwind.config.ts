import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Figtree', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      colors: {
        surface: {
          DEFAULT: '#ffffff',
          subtle: '#f7f7f5',
          muted: '#efefeb',
        },
        line: {
          DEFAULT: '#e6e6e2',
          strong: '#d1d1cb',
        },
        ink: {
          DEFAULT: '#141413',
          muted: '#666660',
          subtle: '#8b8b84',
        },
        karinderya: {
          50: '#fdf4ee',
          100: '#fae5d5',
          600: '#b84a14',
          700: '#9a3b0f',
        },
        sarisari: {
          50: '#effaf8',
          100: '#d7f2ed',
          600: '#0d7367',
          700: '#0a5c52',
        },
      },
    },
  },
  plugins: [],
} satisfies Config;

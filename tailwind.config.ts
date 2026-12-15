import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Photoshop Studio Neutral Light-Gray & Dark-Gray System
        ps: {
          bar: '#C8C8C8',
          panel: '#E2E2E2',
          canvas: '#D4D4D4',
          surface: '#EDEDED',
          elevated: '#F5F5F5',
          border: '#B4B4B4',
          borderStrong: '#969696',
          text: '#242424',
          muted: '#5A5A5A',
          darkBar: '#262626',
          darkPanel: '#323232',
          darkCanvas: '#2B2B2B',
          darkSurface: '#3A3A3A',
          darkBorder: '#4A4A4A',
        },
        // Adobe / Photoshop Fokus-Blau (sparsam als Akzent eingesetzt)
        brand: {
          50: '#eef5fe',
          100: '#d8e8fd',
          200: '#b6d5fb',
          300: '#84b8f8',
          400: '#4b95f2',
          500: '#2680eb',
          600: '#1473e6',
          700: '#0d66d0',
          800: '#0f53a6',
          900: '#124684',
        },
      },
    },
  },
  plugins: [],
};

export default config;

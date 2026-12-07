/** @type {import('tailwindcss').Config} */
// Leftly theme: deep teal surfaces and a mint-green accent (LFT-033).
// The app was written with "cyan" for its accent and "slate" for its surfaces, so
// remapping those two palettes here re-themes every screen at once.
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cyan: {
          50: '#ecfff7',
          100: '#cdfbe8',
          200: '#9af4d0',
          300: '#62e9b8',
          400: '#2fd89c',
          500: '#17b982',
          600: '#0f9a6c',
        },
        slate: {
          50: '#f4f8f8',
          100: '#e6eef0',
          200: '#cfdde0',
          300: '#b0c4c9',
          400: '#8ba5ac',
          500: '#84a0a8',
          600: '#3b5560',
          700: '#2a424b',
          800: '#1b3039',
          900: '#0f2128',
          950: '#08151a',
        },
      },
    },
  },
  plugins: [],
}

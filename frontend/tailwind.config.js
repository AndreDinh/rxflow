/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Same token names used everywhere in the app ("pine" etc.) —
        // only the underlying hex values changed, so every component
        // that references these tokens picks up the new palette
        // automatically without needing its own class names touched.
        pine: {
          DEFAULT: '#1450A3',
          700: '#0F3D80',
          900: '#0A2A5C',
        },
        paper: '#FFFFFF',
        ink: '#151B26',
        amber: {
          DEFAULT: '#C97B2E',
          100: '#F4E3C8',
        },
        clay: '#A8412F',
        sage: {
          200: '#E2E8F0',
          400: '#CBD5E1',
        },
      },
      fontFamily: {
        display: ['"Fraunces"', 'serif'],
        body: ['"IBM Plex Sans"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};

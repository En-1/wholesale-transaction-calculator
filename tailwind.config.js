/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      scale: {
        // Используется в src/shared.tsx (TRANSITION_CLASSES.popover).
        98: '0.98',
      },
    },
  },
  plugins: [],
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#F8F5F0',
        sand: '#EAE2D8',
        rose: '#D8B7B0',
        terracotta: '#8B6255',
        gold: '#D3B77D',
        espresso: '#352D2B',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px rgba(53, 45, 43, 0.06)',
        card: '0 4px 20px rgba(53, 45, 43, 0.04)',
      },
    },
  },
  plugins: [],
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#DFCFF3',
        sand: '#CEB7EC',
        rose: '#C6A9E8',
        terracotta: '#5D3B86',
        gold: '#D3B77D',
        espresso: '#2B2038',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px rgba(43, 32, 56, 0.08)',
        card: '0 4px 20px rgba(43, 32, 56, 0.05)',
      },
    },
  },
  plugins: [],
};

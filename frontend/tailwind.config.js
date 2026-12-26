/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FFFFFF',
        sand: '#F5F0FA',
        rose: '#DFCFF3',
        terracotta: '#673B96',
        gold: '#D3B77D',
        espresso: '#3B1F58',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px rgba(59, 31, 88, 0.08)',
        card: '0 4px 20px rgba(59, 31, 88, 0.05)',
      },
    },
  },
  plugins: [],
};

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './client/app/**/*.{js,ts,jsx,tsx,mdx}',
    './client/components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Li Ador Noirrit',
          'var(--font-baloo-da-2)',
          'var(--font-hind-siliguri)',
          'var(--font-geist-sans)',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        bengali: [
          'Li Ador Noirrit',
          'var(--font-baloo-da-2)',
          'var(--font-hind-siliguri)',
          'sans-serif',
        ],
      },
      colors: {
        brand: {
          DEFAULT: '#0E8A44',
          hover: '#0A6E36',
          soft: '#E4F3EA',
        },
      },
    },
  },
  corePlugins: {
    preflight: false,
  },
  plugins: [],
};

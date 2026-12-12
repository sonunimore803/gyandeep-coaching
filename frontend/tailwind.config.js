/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Noto Sans Devanagari"', "system-ui", "sans-serif"],
        display: ['"Cinzel"', '"Noto Sans Devanagari"', "serif"],
      },
      colors: {
        obsidian: {
          950: "#09090B",
          900: "#111116",
          800: "#18181F",
          700: "#23232D",
        },
        gold: {
          50: "#FDF9E8",
          100: "#FAF0C8",
          200: "#F4DF90",
          300: "#ECCC5C",
          400: "#E4BA39",
          500: "#D4AF37",
          600: "#B3871E",
          700: "#8F6816",
          800: "#6E4F14",
        },
        ivory: {
          50: "#FAF8F2",
          100: "#F4EFE2",
          200: "#E7DFC8",
        },
      },
      boxShadow: {
        gold: "0 10px 30px -10px rgba(212, 175, 55, 0.25)",
        card: "0 8px 32px rgba(0, 0, 0, 0.25)",
      },
    },
  },
  plugins: [],
};

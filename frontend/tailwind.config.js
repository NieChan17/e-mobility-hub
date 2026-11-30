/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#0F5B39",
          dark: "#0A442A",
          hover: "#0A442A",
          subtle: "#F0FDF4",
          border: "#DCFCE7",
        },
        surface: "#FAFAFA",
        card: "#FFFFFF",
        borderline: "#E5E7EB",
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        display: ["Space Grotesk", "Inter", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
    },
  },
  plugins: [],
}

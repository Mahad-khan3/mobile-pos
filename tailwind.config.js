/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#fbf4f5",
          100: "#f5e6e8",
          200: "#e9cfd3",
          500: "#6d1f2d",
          600: "#5a1824",
          700: "#47121c"
        },
        ink: "#111111",
        surface: "#f5f5f5"
      },
      boxShadow: {
        soft: "0 8px 24px rgba(17, 17, 17, 0.06)"
      }
    }
  },
  plugins: []
};

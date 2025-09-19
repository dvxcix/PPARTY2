/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { 500: "#4f46e5", 600: "#4338ca" }
      },
      borderRadius: { xl: "1rem", "2xl": "1.5rem" }
    },
  },
  plugins: [],
};

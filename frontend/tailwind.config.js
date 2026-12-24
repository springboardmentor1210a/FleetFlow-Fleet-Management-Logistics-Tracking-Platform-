/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', "system-ui", "sans-serif"],
      },
      colors: {
        lavender: {
          50: "#F5F0FF",
          100: "#EFE7FF",
          200: "#E9DCFF",
          300: "#D5BCFF",
          400: "#BC95FA",
          500: "#A879F5",
          600: "#955DF0",
          700: "#8547E8",
          800: "#5424A8",
          900: "#251044",
        },
        ink: {
          DEFAULT: "#251044",
          muted: "#5A467A",
          subtle: "#8470A6",
        },
      },
      boxShadow: {
        lavender: "0 12px 32px -12px rgba(84, 36, 168, 0.16)",
        "lavender-lg": "0 24px 54px -16px rgba(84, 36, 168, 0.24)",
        glass: "0 8px 32px 0 rgba(133, 71, 232, 0.12)",
      },
      animation: {
        float: "float 5s ease-in-out infinite",
        "float-slow": "float 7.5s ease-in-out infinite",
        "pulse-soft": "pulseSoft 3s ease-in-out infinite",
      },
      keyframes: {
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-8px)" },
        },
        pulseSoft: {
          "0%, 100%": { opacity: "0.75", transform: "scale(1)" },
          "50%": { opacity: "1", transform: "scale(1.06)" },
        },
      },
    },
  },
  plugins: [],
};

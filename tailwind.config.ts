import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border) / <alpha-value>)",
        input: "hsl(var(--input) / <alpha-value>)",
        ring: "hsl(var(--ring) / <alpha-value>)",
        background: "hsl(var(--background) / <alpha-value>)",
        foreground: "hsl(var(--foreground) / <alpha-value>)",
        primary: {
          DEFAULT: "hsl(var(--primary) / <alpha-value>)",
          hover: "hsl(var(--primario-hover) / <alpha-value>)",
          foreground: "hsl(var(--primary-foreground) / <alpha-value>)",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary) / <alpha-value>)",
          foreground: "hsl(var(--secondary-foreground) / <alpha-value>)",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive) / <alpha-value>)",
          foreground: "hsl(var(--destructive-foreground) / <alpha-value>)",
        },
        muted: {
          DEFAULT: "hsl(var(--muted) / <alpha-value>)",
          foreground: "hsl(var(--muted-foreground) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "hsl(var(--accent) / <alpha-value>)",
          foreground: "hsl(var(--accent-foreground) / <alpha-value>)",
        },
        popover: {
          DEFAULT: "hsl(var(--popover) / <alpha-value>)",
          foreground: "hsl(var(--popover-foreground) / <alpha-value>)",
        },
        card: {
          DEFAULT: "hsl(var(--card) / <alpha-value>)",
          foreground: "hsl(var(--card-foreground) / <alpha-value>)",
        },
        ornament: "hsl(var(--ornamento) / <alpha-value>)",
        link: "hsl(var(--enlace) / <alpha-value>)",
        success: "hsl(var(--exito) / <alpha-value>)",
        offer: { DEFAULT: "hsl(var(--acento) / <alpha-value>)", foreground: "hsl(var(--sobre-acento) / <alpha-value>)" },
        brand: { gold: "#E2B860", lavender: "#C7A6F2", night: "#140B2E", plum: "#793F62", parchment: "#FDF5FE", purple: "#5F397E" },
        copper: "hsl(var(--copper) / <alpha-value>)",
        teal: "hsl(var(--teal) / <alpha-value>)",
        parchment: "hsl(var(--parchment) / <alpha-value>)",
      },
      borderRadius: {
        xl: "var(--radio-lg)",
        lg: "var(--radio-md)",
        md: "var(--radio-md)",
        sm: "var(--radio-sm)",
      },
      fontFamily: {
        sans: ["var(--font-texto)"],
        display: ["var(--font-display)"],
        heading: ["var(--font-texto)"],
      },
      boxShadow: {
        ember: "var(--sombra-tarjeta)",
      },
    },
  },
  plugins: [],
};

export default config;

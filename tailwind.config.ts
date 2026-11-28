import type { Config } from "tailwindcss";

/**
 * SIAGA TIARA — High-Craft Enterprise Design System
 * Inspired by Tessera (Carbon Dark) & Stripe/Intercom (Crisp Light).
 *
 *  canvas      → primary workspace backdrop (#111113 dark / #F7F7F8 light)
 *  rail        → far-left slim icon rail    (#0B0B0D dark / #0F172A light)
 *  surface     → elevated panels & cards    (#17171A dark / #FFFFFF light)
 *  surface-2   → recessed controls & pills  (#1F1F23 dark / #F2F2F4 light)
 *  surface-3   → hover / active states      (#27272C dark / #E7E7EC light)
 *  fg          → high-contrast primary text
 *  line        → razor-sharp 1px hairlines
 *  primary     → refined PDAM ocean-cyan accent (#38BDF8 / #0284C7)
 *  solid       → monochrome high-contrast primary CTA (white in dark / obsidian in light)
 */
const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/hooks/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--c-canvas) / <alpha-value>)",
        rail: "rgb(var(--c-rail) / <alpha-value>)",
        surface: {
          DEFAULT: "rgb(var(--c-surface) / <alpha-value>)",
          2: "rgb(var(--c-surface-2) / <alpha-value>)",
          3: "rgb(var(--c-surface-3) / <alpha-value>)",
        },
        fg: {
          DEFAULT: "rgb(var(--c-fg) / <alpha-value>)",
          2: "rgb(var(--c-fg-2) / <alpha-value>)",
          3: "rgb(var(--c-fg-3) / <alpha-value>)",
        },
        line: {
          DEFAULT: "var(--c-line)",
          strong: "var(--c-line-strong)",
        },
        primary: {
          DEFAULT: "rgb(var(--c-primary) / <alpha-value>)",
          fg: "rgb(var(--c-primary-fg) / <alpha-value>)",
        },
        solid: {
          DEFAULT: "rgb(var(--c-solid) / <alpha-value>)",
          fg: "rgb(var(--c-solid-fg) / <alpha-value>)",
        },
        brand: {
          50: "#f0f9ff",
          100: "#e0f2fe",
          200: "#bae6fd",
          300: "#7dd3fc",
          400: "#38bdf8",
          500: "#0ea5e9",
          600: "#0284c7",
          700: "#0369a1",
          800: "#075985",
          900: "#0c4a6e",
          950: "#082f49",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "JetBrains Mono", "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
        pop: "var(--shadow-pop)",
        float: "var(--shadow-pop)",
        subtle: "var(--shadow-card)",
        btn: "var(--shadow-btn)",
      },
      borderRadius: {
        lg: "0.5rem",
        xl: "0.75rem",
        "2xl": "1rem",
        "3xl": "1.25rem",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        shimmer: "shimmer 1.6s linear infinite",
        "fade-up": "fade-up 0.24s cubic-bezier(0.16, 1, 0.3, 1) both",
      },
    },
  },
  plugins: [],
};

export default config;

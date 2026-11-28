import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Premium Dark Graphite SaaS tokens (Tessera / Linear inspired)
        graphite: {
          canvas: "#0D0E11",
          rail: "#111216",
          sidebar: "#131418",
          card: "#17181D",
          elevated: "#1E2027",
          hover: "#23252E",
          border: "#252730",
          "border-strong": "#343746",
          text: "#F3F4F6",
          secondary: "#9CA3AF",
          muted: "#6B7280",
        },
        // Keep dark.* aliases for backward compatibility with /crm and /tv
        dark: {
          bg: "#0D0E11",
          card: "#17181D",
          elevated: "#1E2027",
          border: "#252730",
          hover: "#23252E",
          muted: "#6B7280",
          text: "#F3F4F6",
        },
        brand: {
          50: "#eff6ff",
          100: "#dbeafe",
          200: "#bfdbfe",
          300: "#93c5fd",
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
          800: "#1e40af",
          900: "#1e3a8a",
          950: "#172554",
        },
        accent: {
          cyan: "#06b6d4",
          emerald: "#22c55e",
          amber: "#f59e0b",
          rose: "#ef4444",
          indigo: "#6366f1",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "JetBrains Mono", "ui-monospace", "monospace"],
      },
      boxShadow: {
        subtle: "0 1px 2px 0 rgba(0, 0, 0, 0.25)",
        card: "0 1px 2px 0 rgba(0, 0, 0, 0.35)",
        float: "0 12px 32px -8px rgba(0, 0, 0, 0.55)",
        darkCard: "0 1px 2px 0 rgba(0, 0, 0, 0.4)",
      },
      borderRadius: {
        lg: "0.5rem",
        xl: "0.625rem",
      },
    },
  },
  plugins: [],
};

export default config;

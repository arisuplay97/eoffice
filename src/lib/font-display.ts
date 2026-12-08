import localFont from "next/font/local";

// Plus Jakarta Sans (OFL) disimpan lokal agar build tidak bergantung pada Google Fonts.
export const display = localFont({
  src: "../fonts/PlusJakartaSans-latin.woff2",
  weight: "600 800",
  variable: "--font-display",
  display: "swap",
});

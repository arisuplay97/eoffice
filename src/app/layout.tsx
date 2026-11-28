import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import { ToastProvider } from "@/components/ui/Toast";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SIAGA TIARA — Omnichannel CRM & Monitoring Gangguan PDAM",
  description:
    "Enterprise Omnichannel CRM, Call Center & Monitoring Layanan Gangguan Air — PERUMDAM Tirta Ardhia Rinjani Lombok Tengah",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`dark ${inter.variable}`} suppressHydrationWarning>
      <body className="min-h-screen bg-[#0D0E11] text-[#F3F4F6] font-sans antialiased selection:bg-blue-500/25 selection:text-blue-100">
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
        <Script src="/vendor/lottie.min.js" strategy="lazyOnload" />
      </body>
    </html>
  );
}

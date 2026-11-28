"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Droplets,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";

const ACCOUNT_OPTIONS = [
  {
    group: "Kantor Pusat",
    items: [
      { value: "admin", label: "Admin Pusat — Command Center" },
      { value: "direksi", label: "Direksi — Monitoring Eksekutif" },
    ],
  },
  {
    group: "Unit Pelayanan Cabang",
    items: [
      { value: "cabang_pry", label: "Cabang Praya" },
      { value: "cabang_pte", label: "Cabang Praya Tengah" },
      { value: "cabang_prb", label: "Cabang Praya Barat" },
      { value: "cabang_pbd", label: "Cabang Praya Barat Daya" },
      { value: "cabang_prt", label: "Cabang Praya Timur" },
      { value: "cabang_pjt", label: "Cabang Pujut" },
      { value: "cabang_jgt", label: "Cabang Jonggat" },
      { value: "cabang_btk", label: "Cabang Batukliang" },
      { value: "cabang_bku", label: "Cabang Batukliang Utara" },
      { value: "cabang_kpg", label: "Cabang Kopang" },
      { value: "cabang_jnp", label: "Cabang Janapria" },
      { value: "cabang_pgr", label: "Cabang Pringgarata" },
    ],
  },
];

export default function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/dashboard";
  const { theme, toggleTheme } = useTheme();

  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!username.trim() || !password.trim()) {
      setError("Pilih unit kerja dan masukkan PIN atau kata sandi.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "Autentikasi gagal. Periksa kembali kredensial Anda.");
        setLoading(false);
        return;
      }

      const safeNext =
        nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/dashboard";
      router.push(safeNext);
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-canvas text-fg flex flex-col justify-between relative overflow-hidden">
      {/* Subtle architectural dot backdrop */}
      <div className="pointer-events-none absolute inset-0 dot-grid opacity-70" />

      {/* Top Strip */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary text-primary-fg flex items-center justify-center shadow-card">
            <Droplets className="w-5 h-5" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold tracking-tight text-fg">SIAGA TIARA</span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-surface text-fg-2 shadow-card">
              v2.5
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-fg-2">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface shadow-card">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="font-medium">PERUMDAM Tirta Ardhia Rinjani</span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "dark" ? "Beralih ke Mode Terang" : "Beralih ke Mode Gelap"}
            className="h-9 w-9 rounded-xl bg-surface hover:bg-surface-2 text-fg-2 hover:text-fg flex items-center justify-center shadow-card transition-colors"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Centered Auth Panel */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[420px]"
        >
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-fg">
              Masuk ke SIAGA TIARA
            </h1>
            <p className="mt-1.5 text-sm text-fg-2">
              Pusat Layanan Pengaduan &amp; Pemantauan Gangguan PDAM Lombok Tengah
            </p>
          </div>

          <div className="card p-6 sm:p-7">
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/12 text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </motion.div>
              )}

              <div>
                <label htmlFor="login-account" className="label">
                  Unit Kerja / Akun Operator
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="login-account"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={loading}
                    className="field pl-10 h-11"
                  >
                    {ACCOUNT_OPTIONS.map((grp) => (
                      <optgroup key={grp.group} label={grp.group}>
                        {grp.items.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="login-secret" className="label">
                  PIN Akses atau Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-secret"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan PIN atau kata sandi"
                    autoComplete="current-password"
                    disabled={loading}
                    className="field pl-10 pr-10 h-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    tabIndex={-1}
                    aria-label={showPassword ? "Sembunyikan sandi" : "Tampilkan sandi"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-fg-3 hover:text-fg transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-card disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 pt-4 border-t border-line flex items-center justify-between text-xs text-fg-3">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                Sesi terenkripsi HTTP-Only
              </span>
              <span>12 Unit Cabang</span>
            </div>
          </div>
        </motion.div>
      </main>

      <footer className="relative z-10 w-full py-5 text-center text-xs text-fg-3">
        © {new Date().getFullYear()} PERUMDAM Tirta Ardhia Rinjani — SIAGA TIARA
      </footer>
    </div>
  );
}

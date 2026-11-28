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
  { group: "Kantor Pusat", items: [
    { value: "admin", label: "Admin Pusat — Command Center" },
    { value: "direksi", label: "Direksi — Executive Monitoring" },
  ]},
  { group: "Unit Pelayanan Cabang", items: [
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
  ]},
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

      const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/dashboard";
      router.push(safeNext);
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#0D0E11] text-[#F3F4F6] flex flex-col justify-between relative overflow-hidden">
      {/* Subtle architectural hairline grid — flat, no neon glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.035]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Minimal top strip */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-[#3B82F6] flex items-center justify-center">
            <Droplets className="w-4 h-4 text-white" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight text-[#F3F4F6]">SIAGA TIARA</span>
            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#1E2027] text-[#9CA3AF] border border-[#252730]">
              v2.5
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#9CA3AF]">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-live-dot" />
            <span className="hidden sm:inline">PERUMDAM Tirta Ardhia Rinjani</span>
            <span className="sm:hidden">Sistem Aktif</span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "dark" ? "Beralih ke Light Mode" : "Beralih ke Dark Mode"}
            className="h-7 w-7 rounded-md bg-[#17181D] hover:bg-[#1E2027] border border-[#252730] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center transition-colors"
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Main Centered Enterprise Auth Panel */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[410px]"
        >
          <div className="mb-6 text-center sm:text-left">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#F3F4F6]">
              Masuk ke Workspace
            </h1>
            <p className="mt-1.5 text-sm text-[#9CA3AF]">
              Omnichannel CRM &amp; Monitoring Layanan Gangguan PDAM Lombok Tengah.
            </p>
          </div>

          <div className="bg-[#17181D] border border-[#252730] rounded-lg p-5 sm:p-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="flex items-start gap-2.5 p-3 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-red-300"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </motion.div>
              )}

              <div>
                <label
                  htmlFor="login-account"
                  className="block text-xs font-medium text-[#9CA3AF] mb-1.5"
                >
                  Unit Kerja / Akun Operator
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="login-account"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={loading}
                    className="enterprise-input pl-9 pr-8 h-10 appearance-none cursor-pointer"
                  >
                    {ACCOUNT_OPTIONS.map((grp) => (
                      <optgroup key={grp.group} label={grp.group} className="bg-[#17181D] text-[#9CA3AF]">
                        {grp.items.map((opt) => (
                          <option key={opt.value} value={opt.value} className="bg-[#17181D] text-[#F3F4F6]">
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-secret"
                  className="block text-xs font-medium text-[#9CA3AF] mb-1.5"
                >
                  PIN Akses atau Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-secret"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan PIN atau kata sandi"
                    autoComplete="current-password"
                    disabled={loading}
                    className="enterprise-input pl-9 pr-10 h-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    tabIndex={-1}
                    aria-label={showPassword ? "Sembunyikan sandi" : "Tampilkan sandi"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#F3F4F6] transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 mt-2 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] font-medium text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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

            <div className="mt-5 pt-4 border-t border-[#252730] flex items-center justify-between text-[11px] text-[#6B7280]">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                Sesi terenkripsi HTTP-Only
              </span>
              <span>12 Unit Cabang</span>
            </div>
          </div>
        </motion.div>
      </main>

      <footer className="relative z-10 w-full py-4 text-center text-[11px] text-[#6B7280]">
        © {new Date().getFullYear()} PERUMDAM Tirta Ardhia Rinjani — SIAGA TIARA Enterprise
      </footer>
    </div>
  );
}

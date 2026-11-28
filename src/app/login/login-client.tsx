"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Droplets,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";

interface AccountOption {
  value: string;
  label: string;
  short: string;
  group: "Kantor Pusat" | "Unit Pelayanan Cabang";
  roleTag: string;
}

const ACCOUNT_LIST: AccountOption[] = [
  {
    value: "admin",
    label: "Admin Pusat",
    short: "Admin Pusat",
    group: "Kantor Pusat",
    roleTag: "Pusat",
  },
  {
    value: "direksi",
    label: "Direksi",
    short: "Direksi",
    group: "Kantor Pusat",
    roleTag: "Direksi",
  },
  { value: "cabang_pry", label: "Cabang Praya", short: "Praya", group: "Unit Pelayanan Cabang", roleTag: "PRY" },
  { value: "cabang_pte", label: "Cabang Praya Tengah", short: "Praya Tengah", group: "Unit Pelayanan Cabang", roleTag: "PTE" },
  { value: "cabang_prb", label: "Cabang Praya Barat", short: "Praya Barat", group: "Unit Pelayanan Cabang", roleTag: "PRB" },
  { value: "cabang_pbd", label: "Cabang Praya Barat Daya", short: "Praya Barat Daya", group: "Unit Pelayanan Cabang", roleTag: "PBD" },
  { value: "cabang_prt", label: "Cabang Praya Timur", short: "Praya Timur", group: "Unit Pelayanan Cabang", roleTag: "PRT" },
  { value: "cabang_pjt", label: "Cabang Pujut", short: "Pujut", group: "Unit Pelayanan Cabang", roleTag: "PJT" },
  { value: "cabang_jgt", label: "Cabang Jonggat", short: "Jonggat", group: "Unit Pelayanan Cabang", roleTag: "JGT" },
  { value: "cabang_btk", label: "Cabang Batukliang", short: "Batukliang", group: "Unit Pelayanan Cabang", roleTag: "BTK" },
  { value: "cabang_bku", label: "Cabang Batukliang Utara", short: "Batukliang Utara", group: "Unit Pelayanan Cabang", roleTag: "BKU" },
  { value: "cabang_kpg", label: "Cabang Kopang", short: "Kopang", group: "Unit Pelayanan Cabang", roleTag: "KPG" },
  { value: "cabang_jnp", label: "Cabang Janapria", short: "Janapria", group: "Unit Pelayanan Cabang", roleTag: "JNP" },
  { value: "cabang_pgr", label: "Cabang Pringgarata", short: "Pringgarata", group: "Unit Pelayanan Cabang", roleTag: "PGR" },
];

const REMEMBER_STORAGE_KEY = "siaga_remember_account";

export default function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/dashboard";
  const { theme, toggleTheme } = useTheme();

  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Searchable unit selector
  const [pickerOpen, setPickerOpen] = useState(false);
  const [accountQuery, setAccountQuery] = useState("");
  const pickerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.username && ACCOUNT_LIST.some((a) => a.value === parsed.username)) {
          setUsername(parsed.username);
        }
        if (typeof parsed?.rememberMe === "boolean") {
          setRememberMe(parsed.rememberMe);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const selectedAccount = useMemo(
    () => ACCOUNT_LIST.find((a) => a.value === username) || ACCOUNT_LIST[0],
    [username]
  );

  const filteredAccounts = useMemo(() => {
    const q = accountQuery.trim().toLowerCase();
    if (!q) return ACCOUNT_LIST;
    return ACCOUNT_LIST.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.roleTag.toLowerCase().includes(q) ||
        a.value.toLowerCase().includes(q)
    );
  }, [accountQuery]);

  const groupedAccounts = useMemo(() => {
    const pusat = filteredAccounts.filter((a) => a.group === "Kantor Pusat");
    const cabang = filteredAccounts.filter((a) => a.group === "Unit Pelayanan Cabang");
    return [
      ...(pusat.length ? [{ label: "Kantor Pusat", items: pusat }] : []),
      ...(cabang.length ? [{ label: "Unit Pelayanan Cabang", items: cabang }] : []),
    ];
  }, [filteredAccounts]);

  useEffect(() => {
    if (pickerOpen) {
      setTimeout(() => searchRef.current?.focus(), 40);
    } else {
      setAccountQuery("");
    }
  }, [pickerOpen]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerOpen(false);
    };
    if (pickerOpen) {
      document.addEventListener("mousedown", handleOutside);
      window.addEventListener("keydown", handleKey);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [pickerOpen]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!username.trim() || !password.trim()) {
      setError("Pilih unit kerja dan masukkan kata sandi.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, rememberMe }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "Autentikasi gagal. Periksa kembali akun dan kata sandi Anda.");
        setLoading(false);
        return;
      }

      try {
        if (rememberMe) {
          localStorage.setItem(
            REMEMBER_STORAGE_KEY,
            JSON.stringify({ username, rememberMe: true })
          );
        } else {
          localStorage.removeItem(REMEMBER_STORAGE_KEY);
        }
      } catch {
        // ignore storage errors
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
    <div
      className={`relative min-h-screen w-full overflow-hidden flex flex-col justify-between select-none transition-colors duration-500 ${
        theme === "dark"
          ? "bg-gradient-to-br from-[#040B18] via-[#081A38] to-[#051024] text-white"
          : "bg-gradient-to-br from-[#0B2559] via-[#0F3878] to-[#081D47] text-white"
      }`}
    >
      {/* ================= AMBIENT SAAS FLUID LIGHT & WAVE ANIMATION ================= */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {/* Slow Drifting Luminous Aurora Orbs */}
        <motion.div
          animate={{
            x: [0, 48, -24, 0],
            y: [0, -36, 28, 0],
            scale: [1, 1.08, 0.96, 1],
          }}
          transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-40 -left-24 w-[640px] h-[640px] rounded-full blur-[120px] opacity-40"
          style={{
            background:
              "radial-gradient(circle, rgba(56,189,248,0.55) 0%, rgba(37,99,235,0.25) 50%, transparent 72%)",
          }}
        />
        <motion.div
          animate={{
            x: [0, -52, 30, 0],
            y: [0, 40, -30, 0],
            scale: [1, 0.94, 1.1, 1],
          }}
          transition={{ duration: 24, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -bottom-48 right-0 w-[680px] h-[680px] rounded-full blur-[130px] opacity-35"
          style={{
            background:
              "radial-gradient(circle, rgba(14,165,233,0.5) 0%, rgba(99,102,241,0.28) 48%, transparent 72%)",
          }}
        />

        {/* Animated Hydrodynamic Silk Wave Ribbons (Stripe / Linear SaaS Grade) */}
        <svg
          viewBox="0 0 1440 900"
          fill="none"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full opacity-55"
        >
          <defs>
            <linearGradient id="ribbon-a" x1="0%" y1="20%" x2="100%" y2="80%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
              <stop offset="35%" stopColor="#38BDF8" stopOpacity="0.26" />
              <stop offset="70%" stopColor="#818CF8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="ribbon-b" x1="100%" y1="10%" x2="0%" y2="90%">
              <stop offset="0%" stopColor="#22D3EE" stopOpacity="0" />
              <stop offset="45%" stopColor="#38BDF8" stopOpacity="0.2" />
              <stop offset="80%" stopColor="#2563EB" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="stroke-glow" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0" />
              <stop offset="50%" stopColor="#BAE6FD" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0" />
            </linearGradient>
          </defs>

          <motion.path
            animate={{
              d: [
                "M-120 560 C 260 410, 620 710, 1040 500 C 1260 390, 1420 450, 1600 380 L 1600 960 L -120 960 Z",
                "M-120 520 C 300 640, 680 380, 1080 540 C 1290 620, 1440 420, 1600 440 L 1600 960 L -120 960 Z",
                "M-120 560 C 260 410, 620 710, 1040 500 C 1260 390, 1420 450, 1600 380 L 1600 960 L -120 960 Z",
              ],
            }}
            transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
            fill="url(#ribbon-a)"
          />

          <motion.path
            animate={{
              d: [
                "M-120 670 C 340 540, 740 780, 1140 600 C 1320 520, 1460 580, 1600 520 L 1600 960 L -120 960 Z",
                "M-120 630 C 290 740, 710 510, 1110 660 C 1310 730, 1460 540, 1600 570 L 1600 960 L -120 960 Z",
                "M-120 670 C 340 540, 740 780, 1140 600 C 1320 520, 1460 580, 1600 520 L 1600 960 L -120 960 Z",
              ],
            }}
            transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
            fill="url(#ribbon-b)"
          />

          <motion.path
            animate={{
              d: [
                "M-100 540 C 280 390, 640 690, 1060 480 C 1280 370, 1430 430, 1580 360",
                "M-100 500 C 320 620, 700 360, 1100 520 C 1300 600, 1450 400, 1580 420",
                "M-100 540 C 280 390, 640 690, 1060 480 C 1280 370, 1430 430, 1580 360",
              ],
            }}
            transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
            stroke="url(#stroke-glow)"
            strokeWidth="1.5"
            fill="none"
          />
        </svg>

        {/* Subtle Architectural Dot Matrix Vignette */}
        <div
          className="absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage: "radial-gradient(rgba(255,255,255,0.55) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
            maskImage: "radial-gradient(ellipse at center, black 35%, transparent 80%)",
            WebkitMaskImage: "radial-gradient(ellipse at center, black 35%, transparent 80%)",
          }}
        />
      </div>

      {/* ================= TOP BAR ================= */}
      <header className="relative z-20 w-full max-w-7xl mx-auto px-6 sm:px-10 pt-6 sm:pt-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/12 backdrop-blur-md border border-white/20 text-sky-300 flex items-center justify-center shadow-[0_8px_28px_rgba(14,165,233,0.28)]">
            <Droplets className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[15px] font-bold tracking-tight text-white leading-tight">
              SIAGA TIARA
            </div>
            <div className="text-[11.5px] text-sky-100/75 leading-tight mt-0.5">
              PERUMDAM Tirta Ardhia Rinjani
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Nuansa Terang" : "Nuansa Gelap"}
          className="h-9 w-9 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-white/90 flex items-center justify-center backdrop-blur-md transition-colors"
        >
          {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      {/* ================= MAIN SAAS STAGE ================= */}
      <main className="relative z-20 w-full max-w-7xl mx-auto px-6 sm:px-10 py-8 lg:py-12 my-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left Editorial Brand Headline — Pure Typography, ZERO Cards, ZERO Slop */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-7 space-y-5 text-left"
        >
          <h1 className="text-3xl sm:text-4xl xl:text-[46px] font-bold tracking-tight leading-[1.14] text-white max-w-xl">
            SIAGA TIARA —{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-200 via-white to-cyan-200">
              Layanan Pengaduan Terpadu
            </span>
          </h1>
          <p className="text-sm sm:text-[15.5px] text-sky-100/80 leading-relaxed max-w-md font-normal">
            Portal kerja resmi penanganan gangguan air minum dan tindak lanjut pelayanan cabang PERUMDAM Tirta Ardhia Rinjani.
          </p>
        </motion.div>

        {/* Right Elevated SaaS Sign-In Card */}
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.42, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5 w-full max-w-[420px] mx-auto lg:ml-auto lg:mr-0"
        >
          <div
            className={`relative rounded-2xl p-7 sm:p-8 transition-colors select-text ${
              theme === "dark"
                ? "bg-[#0B1526]/88 text-slate-100 border border-white/12 shadow-[0_28px_80px_rgba(0,0,0,0.65)] backdrop-blur-2xl"
                : "bg-white text-slate-900 border border-white/60 shadow-[0_28px_80px_rgba(4,12,32,0.42)]"
            }`}
          >
            {/* Subtle Top Edge Specular Highlight */}
            <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/50 to-transparent" />

            <div className="space-y-1.5 mb-6">
              <h2
                className={`text-[21px] font-semibold tracking-tight ${
                  theme === "dark" ? "text-white" : "text-slate-900"
                }`}
              >
                Masuk ke Akun
              </h2>
              <p
                className={`text-[13px] ${
                  theme === "dark" ? "text-slate-400" : "text-slate-500"
                }`}
              >
                Pilih unit kerja Anda untuk melanjutkan ke dashboard.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/12 border border-rose-500/25 text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </motion.div>
              )}

              {/* Searchable Unit Kerja Selector */}
              <div ref={pickerRef} className="relative">
                <label
                  className={`block text-xs font-medium mb-1.5 ${
                    theme === "dark" ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  Unit Kerja
                </label>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setPickerOpen((v) => !v)}
                  aria-expanded={pickerOpen}
                  aria-haspopup="listbox"
                  className={`w-full h-11 px-3.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all ${
                    theme === "dark"
                      ? pickerOpen
                        ? "bg-slate-900/90 border-sky-400/60 ring-2 ring-sky-400/20 text-white"
                        : "bg-slate-900/65 border-white/12 hover:border-white/25 text-white"
                      : pickerOpen
                      ? "bg-white border-sky-500 ring-2 ring-sky-500/15 text-slate-900"
                      : "bg-slate-50/80 border-slate-200 hover:border-slate-300 text-slate-900"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Building2
                      className={`w-4 h-4 shrink-0 ${
                        theme === "dark" ? "text-sky-400" : "text-sky-600"
                      }`}
                    />
                    <span className="text-[13.5px] font-medium truncate">
                      {selectedAccount.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-semibold ${
                        theme === "dark"
                          ? "bg-white/10 text-slate-300"
                          : "bg-slate-200/80 text-slate-600"
                      }`}
                    >
                      {selectedAccount.roleTag}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 opacity-60 transition-transform duration-150 ${
                        pickerOpen ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                <AnimatePresence>
                  {pickerOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.99 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.99 }}
                      transition={{ duration: 0.14 }}
                      className={`absolute left-0 right-0 mt-1.5 rounded-xl border shadow-2xl z-40 overflow-hidden ${
                        theme === "dark"
                          ? "bg-[#0F1B30] border-white/15 text-slate-100"
                          : "bg-white border-slate-200 text-slate-900"
                      }`}
                    >
                      <div
                        className={`p-2 border-b ${
                          theme === "dark" ? "border-white/10" : "border-slate-100"
                        }`}
                      >
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 opacity-45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            ref={searchRef}
                            type="text"
                            value={accountQuery}
                            onChange={(e) => setAccountQuery(e.target.value)}
                            placeholder="Cari unit atau cabang..."
                            className={`w-full h-8 pl-8 pr-2.5 rounded-lg text-xs outline-none ${
                              theme === "dark"
                                ? "bg-white/8 text-white placeholder:text-slate-400"
                                : "bg-slate-100 text-slate-900 placeholder:text-slate-400"
                            }`}
                          />
                        </div>
                      </div>

                      <div className="max-h-56 overflow-y-auto p-1.5 space-y-2" role="listbox">
                        {groupedAccounts.length === 0 ? (
                          <div className="py-6 text-center text-xs opacity-60">
                            Unit kerja tidak ditemukan.
                          </div>
                        ) : (
                          groupedAccounts.map((grp) => (
                            <div key={grp.label}>
                              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider opacity-50">
                                {grp.label}
                              </div>
                              <div className="space-y-0.5">
                                {grp.items.map((opt) => {
                                  const isSel = opt.value === username;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      role="option"
                                      aria-selected={isSel}
                                      onClick={() => {
                                        setUsername(opt.value);
                                        setPickerOpen(false);
                                      }}
                                      className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                                        isSel
                                          ? theme === "dark"
                                            ? "bg-sky-500/20 text-sky-300 font-semibold"
                                            : "bg-sky-50 text-sky-700 font-semibold"
                                          : theme === "dark"
                                          ? "text-slate-300 hover:bg-white/8 hover:text-white"
                                          : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                                      }`}
                                    >
                                      <span className="truncate">{opt.label}</span>
                                      <span className="flex items-center gap-1.5 shrink-0">
                                        <span className="font-mono text-[10px] opacity-60">
                                          {opt.roleTag}
                                        </span>
                                        {isSel && <Check className="w-3.5 h-3.5 text-sky-500" />}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Discreet Password Field (Zero mention of PIN!) */}
              <div>
                <label
                  htmlFor="login-secret"
                  className={`block text-xs font-medium mb-1.5 ${
                    theme === "dark" ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 opacity-45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-secret"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    autoComplete="current-password"
                    disabled={loading}
                    className={`w-full h-11 pl-10 pr-10 rounded-xl border text-[13.5px] outline-none transition-all ${
                      theme === "dark"
                        ? "bg-slate-900/65 border-white/12 focus:border-sky-400/60 focus:ring-2 focus:ring-sky-400/20 text-white placeholder:text-slate-500"
                        : "bg-slate-50/80 border-slate-200 focus:bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 text-slate-900 placeholder:text-slate-400"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    tabIndex={-1}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 opacity-55 hover:opacity-100 transition-opacity"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Ingat Saya Checkbox */}
              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none group">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    className={`w-4 h-4 rounded-[5px] border flex items-center justify-center transition-all ${
                      rememberMe
                        ? "bg-sky-500 border-sky-500 text-white shadow-[0_2px_8px_rgba(14,165,233,0.4)]"
                        : theme === "dark"
                        ? "bg-slate-900/70 border-white/20 group-hover:border-white/40"
                        : "bg-white border-slate-300 group-hover:border-slate-400"
                    }`}
                  >
                    {rememberMe && <Check className="w-3 h-3 stroke-[2.6]" />}
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      theme === "dark" ? "text-slate-300" : "text-slate-600"
                    }`}
                  >
                    Ingat saya
                  </span>
                </label>
              </div>

              {/* Primary SaaS Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="group relative w-full h-11 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 active:scale-[0.99] text-white text-[13.5px] font-semibold shadow-[0_10px_24px_-6px_rgba(14,165,233,0.5)] flex items-center justify-center gap-2 transition-all disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>
          </div>
        </motion.div>
      </main>

      {/* ================= MINIMAL FOOTER ================= */}
      <footer className="relative z-20 w-full max-w-7xl mx-auto px-6 sm:px-10 pb-6 text-xs text-sky-100/55 flex items-center justify-between">
        <span>© {new Date().getFullYear()} PERUMDAM Tirta Ardhia Rinjani</span>
        <span>SIAGA TIARA</span>
      </footer>
    </div>
  );
}

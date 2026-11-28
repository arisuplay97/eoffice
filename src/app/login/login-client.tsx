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
  Clock,
  Droplets,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MessageSquare,
  Moon,
  Search,
  ShieldCheck,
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
    label: "Admin Pusat — Command Center",
    short: "Admin Pusat",
    group: "Kantor Pusat",
    roleTag: "Pusat",
  },
  {
    value: "direksi",
    label: "Direksi — Monitoring Eksekutif",
    short: "Direksi",
    group: "Kantor Pusat",
    roleTag: "Eksekutif",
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

  // Interactive searchable account selector
  const [pickerOpen, setPickerOpen] = useState(false);
  const [accountQuery, setAccountQuery] = useState("");
  const pickerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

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
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-canvas text-fg">
      {/* ================= LEFT: EXECUTIVE DARK CARBON SHOWCASE ================= */}
      <section className="hidden lg:flex lg:col-span-7 relative flex-col justify-between bg-[#0B0B0D] text-white p-10 xl:p-14 overflow-hidden border-r border-white/[0.08]">
        {/* Refined Ambient Aura */}
        <div
          className="pointer-events-none absolute -top-32 -right-32 w-[540px] h-[540px] rounded-full opacity-30 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(56,189,248,0.42) 0%, rgba(99,102,241,0.22) 45%, transparent 72%)",
          }}
        />
        <div
          className="pointer-events-none absolute -bottom-40 -left-24 w-[420px] h-[420px] rounded-full opacity-20 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(16,185,129,0.4) 0%, transparent 70%)",
          }}
        />
        <div className="pointer-events-none absolute inset-0 hatch-grid opacity-55" />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shadow-[0_0_24px_rgba(56,189,248,0.35)]">
              <Droplets className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-white">SIAGA TIARA</div>
              <div className="text-[11px] text-zinc-400">PERUMDAM Tirta Ardhia Rinjani</div>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/[0.08] text-[11px] font-medium text-zinc-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Lombok Tengah • WITA
          </span>
        </div>

        {/* Center Editorial Pitch + Live-Style Miniature Preview */}
        <div className="relative z-10 max-w-xl space-y-8 my-auto py-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-white/[0.05] border border-white/[0.08] text-[11px] font-medium text-sky-300">
              Pusat Komando Operasional &amp; Omnichannel
            </div>
            <h1 className="text-3xl xl:text-[40px] font-semibold tracking-tight leading-[1.15] text-white">
              Pantau, tugaskan, dan tuntaskan pengaduan layanan air secara real-time.
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-lg">
              Terintegrasi penuh dengan 12 unit cabang pelayanan, WhatsApp Bot, Meta Omnichannel, aplikasi Tiara Mobile, dan kontrol kepatuhan SLA 24 jam.
            </p>
          </div>

          {/* Crisp Tessera-Style Mini Telemetry Preview */}
          <div className="rounded-xl bg-[#141417]/90 border border-white/[0.08] p-4 space-y-3.5 backdrop-blur-md">
            <div className="flex items-center justify-between text-[11px] text-zinc-400 pb-2.5 border-b border-white/[0.06]">
              <span className="font-medium text-zinc-200">Arsitektur Layanan Terpadu</span>
              <span className="font-mono text-[10px] text-emerald-400">AES-256-GCM • SLA 24J</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-lg bg-[#1B1B1F] border border-white/[0.06] p-3">
                <div className="flex items-center justify-between text-zinc-400">
                  <span className="text-[11px]">Unit Cabang</span>
                  <Building2 className="w-3.5 h-3.5 text-sky-400" />
                </div>
                <div className="mt-2 text-xl font-semibold text-white tabular">12</div>
                <div className="text-[10px] text-emerald-400 mt-0.5">Terpantau live</div>
              </div>

              <div className="rounded-lg bg-[#1B1B1F] border border-white/[0.06] p-3">
                <div className="flex items-center justify-between text-zinc-400">
                  <span className="text-[11px]">Target SLA</span>
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                </div>
                <div className="mt-2 text-xl font-semibold text-white tabular">24 Jam</div>
                <div className="text-[10px] text-zinc-400 mt-0.5">Kunci respons otomatis</div>
              </div>

              <div className="rounded-lg bg-[#1B1B1F] border border-white/[0.06] p-3">
                <div className="flex items-center justify-between text-zinc-400">
                  <span className="text-[11px]">Kanal Masuk</span>
                  <MessageSquare className="w-3.5 h-3.5 text-violet-400" />
                </div>
                <div className="mt-2 text-xl font-semibold text-white tabular">4 Kanal</div>
                <div className="text-[10px] text-zinc-400 mt-0.5">WA • IG • FB • Mobile</div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-zinc-500 border-t border-white/[0.06] pt-5">
          <span>© {new Date().getFullYear()} PERUMDAM Tirta Ardhia Rinjani</span>
          <span className="flex items-center gap-1.5 text-zinc-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Sesi HTTP-Only &amp; RBAC Cabang
          </span>
        </div>
      </section>

      {/* ================= RIGHT: CLEAN AUTH WORKSPACE ================= */}
      <section className="lg:col-span-5 flex flex-col justify-between bg-surface p-6 sm:p-10 xl:p-12 relative">
        {/* Top Row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center">
              <Droplets className="w-4 h-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-fg">SIAGA TIARA</span>
          </div>
          <div className="hidden lg:block text-xs text-fg-3">Portal Operator Internal</div>

          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "dark" ? "Beralih ke Mode Terang" : "Beralih ke Mode Gelap"}
            className="btn-outline h-8 w-8 p-0"
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Auth Form Container */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[380px] mx-auto my-auto py-10 space-y-7"
        >
          <div className="space-y-1.5">
            <h2 className="text-2xl font-semibold tracking-tight text-fg">Masuk ke Workspace</h2>
            <p className="text-[13px] text-fg-2">
              Pilih akun kantor pusat atau unit cabang Anda untuk mengakses dashboard operasional.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-500/12 border border-rose-500/20 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </motion.div>
            )}

            {/* Custom Searchable Unit Kerja Selector (Zero Native <select>) */}
            <div ref={pickerRef} className="relative">
              <label className="label">Unit Kerja / Akun Operator</label>
              <button
                type="button"
                disabled={loading}
                onClick={() => setPickerOpen((v) => !v)}
                aria-expanded={pickerOpen}
                aria-haspopup="listbox"
                className={`w-full h-10 px-3 rounded-lg bg-surface-2/70 border text-left flex items-center justify-between gap-2 transition-all ${
                  pickerOpen
                    ? "border-primary/60 ring-2 ring-primary/20 bg-surface"
                    : "border-line hover:border-line-strong"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Building2 className="w-4 h-4 text-fg-3 shrink-0" />
                  <span className="text-[13px] font-medium text-fg truncate">
                    {selectedAccount.label}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-1.5 py-0.5 rounded bg-surface-3/80 font-mono text-[10px] font-semibold text-fg-2">
                    {selectedAccount.roleTag}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-fg-3 transition-transform duration-150 ${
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
                    className="absolute left-0 right-0 mt-1.5 rounded-xl bg-surface border border-line-strong shadow-pop z-40 overflow-hidden"
                  >
                    <div className="p-2 border-b border-line">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-fg-3 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          ref={searchRef}
                          type="text"
                          value={accountQuery}
                          onChange={(e) => setAccountQuery(e.target.value)}
                          placeholder="Cari cabang atau kode (mis. Praya, PRY)..."
                          className="w-full h-8 pl-8 pr-2.5 rounded-md bg-surface-2 text-xs text-fg placeholder:text-fg-3 outline-none"
                        />
                      </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto p-1.5 space-y-2" role="listbox">
                      {groupedAccounts.length === 0 ? (
                        <div className="py-6 text-center text-xs text-fg-3">
                          Akun tidak ditemukan.
                        </div>
                      ) : (
                        groupedAccounts.map((grp) => (
                          <div key={grp.label}>
                            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-fg-3">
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
                                        ? "bg-surface-2 text-fg font-semibold"
                                        : "text-fg-2 hover:bg-surface-2/70 hover:text-fg"
                                    }`}
                                  >
                                    <span className="truncate">{opt.label}</span>
                                    <span className="flex items-center gap-1.5 shrink-0">
                                      <span className="font-mono text-[10px] text-fg-3">
                                        {opt.roleTag}
                                      </span>
                                      {isSel && <Check className="w-3.5 h-3.5 text-primary" />}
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

            {/* PIN / Password Field */}
            <div>
              <label htmlFor="login-secret" className="label">
                PIN Akses atau Kata Sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-secret"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan PIN atau kata sandi"
                  autoComplete="current-password"
                  disabled={loading}
                  className="field pl-9 pr-9 h-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  tabIndex={-1}
                  aria-label={showPassword ? "Sembunyikan sandi" : "Tampilkan sandi"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-fg-3 hover:text-fg transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-solid w-full h-10 text-[13px] mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memverifikasi Sesi...</span>
                </>
              ) : (
                <>
                  <span>Masuk ke Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="pt-5 border-t border-line flex items-center justify-between text-[11px] text-fg-3">
            <span>Akses terbatas operator resmi</span>
            <span className="font-mono">SIAGA TIARA</span>
          </div>
        </motion.div>

        <div className="text-center lg:text-left text-[11px] text-fg-3">
          Lupa PIN cabang? Hubungi Administrator Pusat untuk reset aman.
        </div>
      </section>
    </div>
  );
}

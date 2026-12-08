"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Search,
} from "lucide-react";
import { LoginScene } from "./login-scene";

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
    <div className="lg-root relative min-h-[100dvh] w-full overflow-hidden">
      <LoginScene />

      <div className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1240px] flex-col px-5 sm:px-10">
        <header className="lg-rise flex items-center gap-3 pt-6 sm:pt-8">
          <Image src="/logo.png" alt="" width={40} height={40} className="h-10 w-10 object-contain" priority />
          <div className="leading-tight">
            <div className="lg-display text-[16px] font-extrabold">SIAGA TIARA</div>
            <div className="text-[12px] text-[#5b6b7d]">PERUMDAM Tirta Ardhia Rinjani</div>
          </div>
        </header>

        <div className="flex flex-1 flex-col items-center gap-7 pb-[176px] pt-6 sm:pb-[240px] lg:flex-row lg:justify-between lg:gap-14 lg:pb-[clamp(150px,14vw,220px)] lg:pt-4">
          {/* Judul + alur layanan */}
          <div className="w-full max-w-[400px] lg:max-w-[620px]">
            <div className="lg-rise" style={{ ["--i" as string]: 1 }}>
              <h1 className="lg-display text-[28px] font-extrabold leading-[1.1] text-[#0b1f33] sm:text-[34px] lg:max-w-[560px] lg:text-[46px]">
                Setiap laporan pelanggan ditangani sampai <span className="text-[#0b5cab]">tuntas</span>.
              </h1>
              <p className="mt-4 hidden max-w-[460px] text-[15.5px] leading-relaxed text-[#40505f] lg:block">
                Satu tempat untuk menerima aduan, meneruskannya ke cabang, dan memantau perbaikan di kantor pusat dan 12 cabang
                Lombok Tengah.
              </p>
            </div>
          </div>

          {/* Form masuk */}
          <div className="lg-card lg-rise w-full max-w-[400px] shrink-0 p-6 sm:p-8" style={{ ["--i" as string]: 2 }}>
            <h2 className="lg-display text-[22px] font-bold text-[#0b1f33]">Masuk ke dashboard</h2>
            <p className="mt-1.5 text-[13.5px] text-[#5b6b7d]">Pilih unit kerja, lalu masukkan kata sandi.</p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-[12.5px] font-medium text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div ref={pickerRef} className="relative">
                <label className="mb-1.5 block text-[12.5px] font-medium text-slate-700">Unit kerja</label>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setPickerOpen((v) => !v)}
                  aria-expanded={pickerOpen}
                  aria-haspopup="listbox"
                  className={`flex h-12 w-full items-center justify-between gap-2 rounded-xl border bg-white px-3.5 text-left transition-colors ${
                    pickerOpen
                      ? "border-[#0B5CAB] ring-2 ring-[#0B5CAB]/15"
                      : "border-slate-300 hover:border-slate-400"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="truncate text-[14px] font-medium text-slate-900">{selectedAccount.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-400">{selectedAccount.roleTag}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${
                        pickerOpen ? "rotate-180" : ""
                      }`}
                    />
                  </span>
                </button>

                {pickerOpen && (
                  <div className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_16px_40px_-12px_rgba(15,23,42,0.25)]">
                    <div className="border-b border-slate-100 p-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          ref={searchRef}
                          type="text"
                          value={accountQuery}
                          onChange={(e) => setAccountQuery(e.target.value)}
                          placeholder="Cari unit atau cabang"
                          className="h-8 w-full rounded-md bg-slate-100 pl-8 pr-2.5 text-[12.5px] text-slate-900 outline-none placeholder:text-slate-400"
                        />
                      </div>
                    </div>
                    <div className="max-h-56 space-y-2 overflow-y-auto p-1.5" role="listbox">
                      {groupedAccounts.length === 0 ? (
                        <div className="py-6 text-center text-[12.5px] text-slate-500">Unit kerja tidak ditemukan.</div>
                      ) : (
                        groupedAccounts.map((grp) => (
                          <div key={grp.label}>
                            <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                              {grp.label}
                            </div>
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
                                  className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors ${
                                    isSel
                                      ? "bg-slate-100 font-semibold text-slate-900"
                                      : "text-slate-700 hover:bg-slate-50"
                                  }`}
                                >
                                  <span className="truncate">{opt.label}</span>
                                  <span className="flex shrink-0 items-center gap-1.5">
                                    <span className="font-mono text-[10.5px] text-slate-400">{opt.roleTag}</span>
                                    {isSel && <Check className="h-3.5 w-3.5 text-[#0B5CAB]" />}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="login-secret" className="mb-1.5 block text-[12.5px] font-medium text-slate-700">
                  Kata sandi
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-secret"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    autoComplete="current-password"
                    disabled={loading}
                    className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-10 text-[16px] sm:text-[14px] text-slate-900 outline-none transition-colors placeholder:text-slate-400 hover:border-slate-400 focus:border-[#0B5CAB] focus:ring-2 focus:ring-[#0B5CAB]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition-colors hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <label className="flex cursor-pointer select-none items-center gap-2.5 text-[13px] text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#0B5CAB]"
                />
                Ingat saya selama 60 hari
              </label>

              <button
                type="submit"
                disabled={loading}
                className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0B5CAB] text-[14px] font-semibold text-white transition-colors hover:bg-[#094C8E] active:bg-[#083F77] disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memproses
                  </>
                ) : (
                  <>
                    Masuk
                    <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-6 border-t border-slate-100 pt-4 text-[12px] leading-relaxed text-slate-500">
              Lupa kata sandi? Hubungi Admin Pusat untuk mengatur ulang.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}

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
  ShieldCheck,
} from "lucide-react";
import { LoginScene } from "./login-scene";

interface AccountOption {
  value: string;
  label: string;
  short: string;
  group: "Kantor Pusat" | "Unit Pelayanan Cabang";
  roleTag: string;
}

const BASE_ACCOUNT_LIST: AccountOption[] = [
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

export interface LoginAccount {
  value: string;
  label: string;
  cabang: boolean;
  roleTag: string;
}

export default function LoginClient({ accounts = [] }: { accounts?: LoginAccount[] }) {
  const ACCOUNT_LIST = useMemo<AccountOption[]>(() => {
    const known = new Set(BASE_ACCOUNT_LIST.map((a) => a.value));
    const extra = accounts
      .filter((a) => !known.has(a.value))
      .map<AccountOption>((a) => ({
        value: a.value,
        label: a.label,
        short: a.label,
        group: a.cabang ? "Unit Pelayanan Cabang" : "Kantor Pusat",
        roleTag: a.roleTag,
      }));
    return [...BASE_ACCOUNT_LIST, ...extra];
  }, [accounts]);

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
  }, [ACCOUNT_LIST]);

  const selectedAccount = useMemo(
    () => ACCOUNT_LIST.find((a) => a.value === username) || ACCOUNT_LIST[0],
    [username, ACCOUNT_LIST]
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
  }, [accountQuery, ACCOUNT_LIST]);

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
    <div className="lg-shell flex w-full flex-col">
      <LoginScene />
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[1320px] flex-1 flex-col px-5 py-6 sm:px-9 sm:py-8 lg:px-8 xl:px-12">
        <header className="lg-enter relative z-10 flex items-center gap-3">
          <Image
            src="/logo.png"
            alt="Logo PERUMDAM Tirta Ardhia Rinjani"
            width={42}
            height={42}
            className="h-11 w-11 rounded-xl bg-white p-1 object-contain shadow-[0_6px_16px_-8px_rgba(12,53,71,0.5)]"
            priority
          />
          <div className="leading-tight">
            <div className="lg-display text-[16px] font-extrabold text-[#0C3547]">PERUMDAM</div>
            <div className="text-[12px] font-medium text-[#0C3547]/70">Tirta Ardhia Rinjani</div>
          </div>
        </header>

        <div className="grid w-full flex-1 grid-cols-1 content-start gap-5 pt-5 lg:content-stretch lg:grid-cols-[1fr_auto] lg:gap-10 lg:pt-[5vh]">
          {/* Judul; ilustrasi jadi latar penuh di desktop dan banner di HP */}
          <section className="flex flex-col gap-2 lg:self-start">
            <div className="lg-enter lg-copy relative z-10 max-w-[560px]" style={{ ["--i" as string]: 1 }}>
              <div className="lg-display text-[30px] font-extrabold leading-none text-[#1977B8] sm:text-[38px] xl:text-[46px]">
                SIAGA TIARA
              </div>
              <h1 className="lg-display mt-2.5 text-[21px] font-bold leading-[1.2] text-[#0C3547] sm:text-[26px] xl:text-[30px]">
                Langkah Digital Menuju Pelayanan yang Lebih Baik.
              </h1>
              <p className="mt-2.5 max-w-[480px] text-[13.5px] font-medium leading-relaxed text-[#0C3547]/90 sm:text-[15px]">
                Mengintegrasikan pelaporan, koordinasi petugas, dan pemantauan penyelesaian gangguan air dalam satu sistem informasi
              </p>
            </div>
          </section>

          <main
            className="lg-enter relative z-10 flex w-full justify-center self-start pb-[30vh] lg:w-[350px] lg:self-center lg:pb-[6vh] xl:w-[372px]"
            style={{ ["--i" as string]: 2 }}
          >
            <div className="lg-form-card w-full max-w-[372px]">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-700/20 bg-sky-600/10 px-2.5 py-1 text-[11px] font-semibold text-sky-800">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Akses Internal
                </span>
                <h2 className="lg-display mt-3 text-[21px] font-extrabold text-slate-900">
                  Masuk akun unit
                </h2>
                <p className="mt-1 text-[13px] text-slate-600">
                  Gunakan akun kantor pusat atau cabang Anda.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[12.5px] font-medium text-rose-700"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Unit Kerja Picker */}
                <div ref={pickerRef} className="relative">
                  <label className="mb-1.5 block text-[11.5px] font-semibold uppercase tracking-[0.08em] text-slate-600">
                    Unit kerja
                  </label>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => setPickerOpen((v) => !v)}
                    aria-expanded={pickerOpen}
                    aria-haspopup="listbox"
                    className={`lg-input flex items-center justify-between gap-2 px-3.5 text-left ${
                      pickerOpen ? "lg-input-open" : ""
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-600/10 text-sky-700">
                        <Building2 className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate text-[14px] font-semibold text-slate-900">
                        {selectedAccount.label}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="rounded-md bg-slate-900/[0.06] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-slate-600">
                        {selectedAccount.roleTag}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${
                          pickerOpen ? "rotate-180 text-sky-700" : ""
                        }`}
                      />
                    </span>
                  </button>

                  {pickerOpen && (
                    <div className="absolute left-0 right-0 z-40 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_26px_60px_-18px_rgba(12,53,71,0.5)]">
                      <div className="border-b border-slate-200 p-2.5">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            ref={searchRef}
                            type="text"
                            value={accountQuery}
                            onChange={(e) => setAccountQuery(e.target.value)}
                            placeholder="Cari unit atau kode cabang..."
                            className="h-9 w-full rounded-lg bg-slate-100 pl-9 pr-3 text-[12.5px] text-slate-900 outline-none placeholder:text-slate-400 focus:bg-slate-50"
                          />
                        </div>
                      </div>
                      <div className="max-h-56 space-y-2 overflow-y-auto p-1.5" role="listbox">
                        {groupedAccounts.length === 0 ? (
                          <div className="py-6 text-center text-[12.5px] text-slate-400">
                            Unit kerja tidak ditemukan.
                          </div>
                        ) : (
                          groupedAccounts.map((grp) => (
                            <div key={grp.label}>
                              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">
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
                                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors ${
                                      isSel
                                        ? "bg-sky-50 font-semibold text-sky-800"
                                        : "text-slate-700 hover:bg-slate-100"
                                    }`}
                                  >
                                    <span className="truncate">{opt.label}</span>
                                    <span className="flex shrink-0 items-center gap-1.5">
                                      <span className="font-mono text-[10.5px] text-slate-500">
                                        {opt.roleTag}
                                      </span>
                                      {isSel && <Check className="h-3.5 w-3.5 text-sky-700" />}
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

                {/* Password */}
                <div className="pt-1">
                  <label
                    htmlFor="login-secret"
                    className="mb-1.5 block text-[11.5px] font-semibold uppercase tracking-[0.08em] text-slate-600"
                  >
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
                      className="lg-input pl-10 pr-11 text-[15px] sm:text-[14px] placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-900/5 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Ingat saya (tanpa 60 hari) */}
                <div className="pt-1">
                  <label className="group inline-flex cursor-pointer select-none items-center gap-2.5 text-[13.5px] font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="sr-only"
                    />
                    <span className="lg-check-box" data-checked={rememberMe ? "true" : "false"}>
                      {rememberMe && <Check className="h-3 w-3 stroke-[3] text-white" />}
                    </span>
                    <span className="transition-colors group-hover:text-slate-900">Ingat saya</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="lg-submit group mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-[13px] text-[14px] font-bold disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memproses...
                    </>
                  ) : (
                    <>
                      Masuk
                      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-5 border-t border-slate-900/10 pt-3.5 text-[12px] leading-relaxed text-slate-500">
                Kendala akses akun? Hubungi Admin Kantor Pusat.
              </p>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

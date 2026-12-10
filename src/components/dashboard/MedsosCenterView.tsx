"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  ExternalLink,
  EyeOff,
  Loader2,
  Newspaper,
  UserRound,
  Megaphone,
  RefreshCw,
  Send,
  Settings2,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { ToggleSwitch } from "@/components/ui/Controls";
import { CreateTicketDrawer, SourceLogo } from "./CreateTicketDrawer";

type Sentimen = "POSITIF" | "NETRAL" | "NEGATIF";

interface Mention {
  id: string;
  sumber: "BERITA" | "IG_KOMENTAR" | "FB_KOMENTAR" | "IG_TAG" | "FB_TAG";
  penulis: string | null;
  judul: string | null;
  isi: string;
  url: string | null;
  konteks: string | null;
  gambar: string | null;
  tentangDireksi: boolean;
  publishedAt: string;
  sentimen: Sentimen;
  sentimenOleh: string;
  topik: string | null;
  wilayah: string | null;
  mendesak: boolean;
  status: "BARU" | "SELESAI" | "DIABAIKAN";
  balasan: string | null;
}

interface SyncResult {
  sumber: string;
  ok: boolean;
  baru: number;
  error?: string;
}

interface Payload {
  items: Mention[];
  stats: {
    total: number;
    positif: number;
    netral: number;
    negatif: number;
    lalu: { positif: number; netral: number; negatif: number };
    perluTindak: number;
    perSumber: { berita: number; instagram: number; facebook: number };
    direksi: number;
    topik: Array<{ nama: string; jumlah: number }>;
    wilayah: Array<{ nama: string; jumlah: number }>;
    harian: Array<{ tanggal: string; positif: number; netral: number; negatif: number }>;
  };
  ringkasan: { at: string; text: string } | null;
  sorotan: Mention[];
  direksi: Mention[];
  vokal: Array<{ nama: string; platform: string; jumlah: number; positif: number; netral: number; negatif: number; terakhir: string; terakhirAt: string; url: string | null }>;
  vokalTanpaNama?: number;
  belumAi: number;
  settings: {
    kataKunci: string[];
    namaDireksi: string[];
    beritaEnabled: boolean;
    igKomentarEnabled: boolean;
    fbKomentarEnabled: boolean;
    igTagEnabled: boolean;
    fbTagEnabled: boolean;
    aiEnabled: boolean;
    aiSiap: boolean;
    lastSync: { at: string; hasil: SyncResult[] } | null;
  };
}

interface MedsosCenterViewProps {
  user?: { cabangId?: string | null; cabangNama?: string | null; canSeeAll?: boolean };
  onChanged?: () => void;
}

const SUMBER_LABEL: Record<string, string> = {
  BERITA: "Berita",
  IG_KOMENTAR: "Komentar Instagram",
  FB_KOMENTAR: "Komentar Facebook",
  IG_TAG: "Tag Instagram",
  FB_TAG: "Tag Facebook",
};

const SENTIMEN_STYLE: Record<Sentimen, { label: string; chip: string; dot: string; color: string }> = {
  POSITIF: { label: "Positif", chip: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400", dot: "bg-emerald-500", color: "#10b981" },
  NETRAL: { label: "Netral", chip: "bg-slate-500/10 text-fg-2", dot: "bg-slate-400", color: "#94a3b8" },
  NEGATIF: { label: "Negatif", chip: "bg-rose-500/10 text-rose-600 dark:text-rose-400", dot: "bg-rose-500", color: "#f43f5e" },
};

function SumberIcon({ sumber }: { sumber: string }) {
  if (sumber === "BERITA") return <Newspaper className="h-4 w-4 text-sky-500" />;
  return <SourceLogo value={sumber.startsWith("IG") ? "INSTAGRAM" : "FACEBOOK"} />;
}

function waktuRelatif(iso: string) {
  const menit = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (menit < 1) return "baru saja";
  if (menit < 60) return `${menit} menit lalu`;
  if (menit < 1440) return `${Math.floor(menit / 60)} jam lalu`;
  if (menit < 1440 * 7) return `${Math.floor(menit / 1440)} hari lalu`;
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Makassar" });
}

function selisih(kini: number, lalu: number) {
  const d = kini - lalu;
  if (d === 0) return "sama dgn periode lalu";
  return `${d > 0 ? "+" : "−"}${Math.abs(d)} dari periode lalu`;
}

const EASE = [0.22, 1, 0.36, 1] as const;

/** Angka yang naik dari nol saat pertama tampil. */
function Angka({ value }: { value: number }) {
  const [n, setN] = useState(0);
  const dari = useRef(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setN(value);
      return;
    }
    const awal = dari.current;
    const mulai = performance.now();
    let raf = 0;
    const langkah = (t: number) => {
      const p = Math.min(1, (t - mulai) / 900);
      const v = Math.round(awal + (value - awal) * (1 - Math.pow(1 - p, 3)));
      setN(v);
      if (p < 1) raf = requestAnimationFrame(langkah);
      else dari.current = value;
    };
    raf = requestAnimationFrame(langkah);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="tabular">{n}</span>;
}

/** Meter setengah lingkaran: 0 = semua negatif, 100 = semua positif. */
function MeterSentimen({ skor }: { skor: number | null }) {
  const R = 84;
  const L = Math.PI * R;
  const v = skor ?? 0;
  const sudut = Math.PI * (1 - v / 100);
  const x = 100 + R * Math.cos(sudut);
  const y = 100 - R * Math.sin(sudut);
  const label = skor === null ? "Belum ada data" : skor >= 65 ? "Citra baik" : skor >= 40 ? "Netral" : "Perlu perhatian";
  const warna = skor === null ? "text-fg-3" : skor >= 65 ? "text-emerald-500" : skor >= 40 ? "text-amber-500" : "text-rose-500";
  return (
    <div className="relative mx-auto w-[220px]">
      <svg viewBox="0 0 200 116" className="w-full" role="img" aria-label={`Skor sentimen publik ${skor ?? "belum ada"}`}>
        <defs>
          <linearGradient id="ms-meter" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#f43f5e" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>
        <path d="M16 100 A84 84 0 0 1 184 100" fill="none" stroke="currentColor" strokeWidth="12" strokeLinecap="round" className="text-fg/10" />
        <motion.path
          d="M16 100 A84 84 0 0 1 184 100"
          fill="none"
          stroke="url(#ms-meter)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={L}
          initial={{ strokeDashoffset: L }}
          animate={{ strokeDashoffset: L * (1 - v / 100) }}
          transition={{ duration: 1.3, ease: EASE }}
        />
        {skor !== null && (
          <motion.circle
            r="7"
            fill="#fff"
            stroke="rgba(15,23,42,0.25)"
            strokeWidth="2"
            initial={{ cx: 16, cy: 100, opacity: 0 }}
            animate={{ cx: x, cy: y, opacity: 1 }}
            transition={{ duration: 1.3, ease: EASE }}
          />
        )}
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <div className="text-[40px] font-semibold leading-none tracking-tight text-fg">{skor === null ? "–" : <Angka value={skor} />}</div>
        <div className={`mt-1 text-[12px] font-semibold ${warna}`}>{label}</div>
      </div>
    </div>
  );
}

/** Foto dengan cadangan: bila gagal dimuat, tampil kotak berinisial. */
function Foto({ src, alt, className }: { src: string | null; alt: string; className: string }) {
  const [gagal, setGagal] = useState(false);
  if (!src || gagal) {
    return (
      <div className={`flex items-center justify-center bg-gradient-to-br from-sky-500/20 to-violet-500/20 ${className}`} aria-hidden="true">
        <Newspaper className="h-5 w-5 text-fg-3" />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setGagal(true)} className={`object-cover ${className}`} />
  );
}

const PER_HALAMAN = 10;

/** Nomor halaman yang ditampilkan; 0 berarti jeda "…". */
function nomorHalaman(aktif: number, total: number): number[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const inti = [1, aktif - 1, aktif, aktif + 1, total].filter((h) => h >= 1 && h <= total);
  const unik = Array.from(new Set(inti)).sort((a, b) => a - b);
  return unik.flatMap((h, i) => (i > 0 && h - unik[i - 1] > 1 ? [0, h] : [h]));
}

const pill = (aktif: boolean) =>
  `flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11.5px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-40 ${
    aktif ? "border-transparent bg-solid text-solid-fg" : "border-line text-fg-2 hover:text-fg"
  }`;

export function MedsosCenterView({ user, onChanged }: MedsosCenterViewProps) {
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sumber, setSumber] = useState("SEMUA");
  const [sentimen, setSentimen] = useState("SEMUA");
  const [status, setStatus] = useState("BARU");
  const [periode, setPeriode] = useState("90");
  const [halaman, setHalaman] = useState(1);
  const daftarRef = useRef<HTMLElement | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [kataKunci, setKataKunci] = useState("");
  const [namaDireksi, setNamaDireksi] = useState("");
  const [ringkasanBusy, setRingkasanBusy] = useState(false);
  const [nilaiBusy, setNilaiBusy] = useState(false);
  const [replyFor, setReplyFor] = useState("");
  const [replyText, setReplyText] = useState("");
  const [ticketFor, setTicketFor] = useState<Mention | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (sumber !== "SEMUA") qs.set("sumber", sumber);
      if (sentimen !== "SEMUA") qs.set("sentimen", sentimen);
      qs.set("hari", periode);
      if (status !== "SEMUA") qs.set("status", status);
      const res = await fetch(`/api/medsos?${qs.toString()}`, { cache: "no-store" });
      const d = await res.json();
      if (!d.ok) throw new Error(d.error || "Gagal memuat data.");
      setData(d);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, [sumber, sentimen, status, periode]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (data && !kataKunci) setKataKunci(data.settings.kataKunci.join(", "));
    if (data && !namaDireksi) setNamaDireksi(data.settings.namaDireksi.join(", "));
    // hanya mengisi nilai awal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const post = useCallback(async (body: Record<string, unknown>) => {
    const res = await fetch("/api/medsos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.json().catch(() => ({ ok: false, error: "Server tidak menjawab." }));
  }, []);

  const act = async (id: string, body: Record<string, unknown>) => {
    setBusyId(id);
    setError("");
    const d = await post({ id, ...body });
    setBusyId("");
    if (!d.ok) {
      setError(d.error || "Gagal menyimpan.");
      return d;
    }
    await load();
    onChanged?.();
    return d;
  };

  const sync = async () => {
    setSyncing(true);
    setError("");
    setNotice("");
    const d = await post({ action: "sync" });
    setSyncing(false);
    if (!d.ok) {
      setError(d.error || "Gagal mengambil sebutan.");
      return;
    }
    const total = (d.hasil as SyncResult[]).reduce((n, h) => n + h.baru, 0);
    setNotice(total > 0 ? `${total} sebutan baru ditambahkan.` : "Tidak ada sebutan baru.");
    await load();
    onChanged?.();
  };

  // Ambil otomatis saat halaman dibuka bila data terakhir sudah lebih dari 3 jam.
  const [autoDone, setAutoDone] = useState(false);
  useEffect(() => {
    setHalaman(1);
  }, [sumber, sentimen, status, periode]);
  useEffect(() => {
    if (!data || autoDone) return;
    setAutoDone(true);
    const last = data.settings.lastSync?.at;
    if (!last || Date.now() - new Date(last).getTime() > 3 * 3600000) sync();
    // sengaja sekali saja setelah data pertama tiba
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const saveSetting = async (body: Record<string, unknown>) => {
    const d = await post({ action: "settings", ...body });
    if (!d.ok) setError(d.error || "Gagal menyimpan pengaturan.");
    else setData((prev) => (prev ? { ...prev, settings: d.settings } : prev));
  };

  const buatRingkasan = async () => {
    setRingkasanBusy(true);
    setError("");
    const d = await post({ action: "ringkasan" });
    setRingkasanBusy(false);
    if (!d.ok) setError(d.error || "Gagal membuat ringkasan.");
    else await load();
  };

  const nilaiUlang = async () => {
    setNilaiBusy(true);
    setError("");
    setNotice("");
    const d = await post({ action: "nilaiUlang" });
    setNilaiBusy(false);
    if (!d.ok) {
      setError(d.error || "Gagal menilai ulang.");
      return;
    }
    setNotice(
      d.sisa > 0
        ? `${d.dinilai} sebutan dinilai ulang oleh AI. Masih ${d.sisa} lagi; tekan Nilai Ulang sekali lagi.`
        : `${d.dinilai} sebutan dinilai ulang oleh AI.`
    );
    await load();
    onChanged?.();
  };

  const bukaBalas = (m: Mention) => {
    setReplyFor(replyFor === m.id ? "" : m.id);
    setReplyText("");
  };

  const drafAi = async (m: Mention) => {
    setBusyId(m.id);
    setError("");
    const d = await post({ action: "draf", id: m.id });
    setBusyId("");
    if (!d.ok) setError(d.error || "Gagal membuat draf.");
    else setReplyText(d.text || "");
  };

  const kirimBalasan = async (m: Mention) => {
    const d = await act(m.id, { action: "balas", pesan: replyText });
    if (d.ok) {
      setReplyFor("");
      setReplyText("");
    }
  };

  if (loading && !data) return <div className="h-64 skeleton rounded-xl" />;
  if (!data) return <div className="card px-5 py-6 text-[13px] text-rose-500">{error || "Gagal memuat data."}</div>;

  const { stats, settings, items, ringkasan, sorotan, direksi } = data;
  const vokal = data.vokal || [];
  const belumAi = data.belumAi || 0;
  const jumlahHalaman = Math.max(1, Math.ceil(items.length / PER_HALAMAN));
  const halamanAktif = Math.min(halaman, jumlahHalaman);
  const itemsHalaman = items.slice((halamanAktif - 1) * PER_HALAMAN, halamanAktif * PER_HALAMAN);
  const pindahHalaman = (h: number) => {
    setHalaman(h);
    daftarRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const berpihak = stats.positif + stats.negatif;
  const skor = stats.total === 0 ? null : Math.round(50 + (50 * (stats.positif - stats.negatif)) / Math.max(berpihak, stats.total));
  const aiAktif = settings.aiEnabled && settings.aiSiap;
  const gagal = (settings.lastSync?.hasil || []).filter((h) => !h.ok);

  const kartu = [
    { label: "Positif", value: stats.positif, lalu: stats.lalu.positif, tone: "text-emerald-500", bar: "bg-emerald-500" },
    { label: "Netral", value: stats.netral, lalu: stats.lalu.netral, tone: "text-fg", bar: "bg-slate-400" },
    { label: "Negatif", value: stats.negatif, lalu: stats.lalu.negatif, tone: "text-rose-500", bar: "bg-rose-500" },
  ];
  const sumberList = [
    { label: "Berita", value: stats.perSumber.berita },
    { label: "Instagram", value: stats.perSumber.instagram },
    { label: "Facebook", value: stats.perSumber.facebook },
    { label: "Tentang Direksi", value: stats.direksi },
  ];

  return (
    <div className="space-y-4">
      {/* Bilah aksi */}
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[12px] text-fg-3">
          {settings.lastSync
            ? `Terakhir diambil ${waktuRelatif(settings.lastSync.at)}`
            : "Belum pernah diambil. Tekan Ambil Terbaru untuk memulai."}
        </p>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => setShowSettings((v) => !v)} className="btn-outline h-8 px-3" aria-expanded={showSettings}>
            <Settings2 className="h-3.5 w-3.5" />
            Pengaturan
          </button>
          <button type="button" onClick={sync} disabled={syncing} className="btn-solid h-8 px-3">
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {syncing ? "Mengambil…" : "Ambil Terbaru"}
          </button>
        </div>
      </div>

      {(error || notice) && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-2.5 text-[12.5px] ${
            error ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          }`}
        >
          {error || notice}
        </div>
      )}

      {gagal.length > 0 && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[12.5px] text-amber-700 dark:text-amber-300">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5" />
            Sumber yang belum bisa diambil
          </div>
          <ul className="mt-1.5 space-y-0.5">
            {Array.from(new Set(gagal.map((h) => h.error || ""))).map((pesan) => (
              <li key={pesan}>
                <span className="font-medium">
                  {gagal
                    .filter((h) => (h.error || "") === pesan)
                    .map((h) => SUMBER_LABEL[h.sumber] || h.sumber)
                    .join(", ")}
                  :
                </span>{" "}
                {pesan}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Pengaturan sumber */}
      <AnimatePresence initial={false}>
        {showSettings && (
          <motion.section
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="card grid gap-x-8 gap-y-4 p-5 lg:grid-cols-2">
              <div>
                <label className="label" htmlFor="medsos-kata-kunci">
                  Kata kunci berita
                </label>
                <div className="flex gap-2">
                  <input
                    id="medsos-kata-kunci"
                    className="field"
                    value={kataKunci}
                    onChange={(e) => setKataKunci(e.target.value)}
                    placeholder="PDAM Loteng, Tirta Ardhia Rinjani"
                  />
                  <button type="button" className="btn-outline h-9 shrink-0 px-3" onClick={() => saveSetting({ kataKunci })}>
                    Simpan
                  </button>
                </div>
                <p className="mt-1.5 text-[11.5px] text-fg-3">
                  Pisahkan dengan koma, paling banyak 8. Dipakai untuk mencari berita 30 hari terakhir di Google Berita.
                </p>
                <label className="label mt-4" htmlFor="medsos-nama-direksi">
                  Nama Direksi yang dipantau
                </label>
                <div className="flex gap-2">
                  <input
                    id="medsos-nama-direksi"
                    className="field"
                    value={namaDireksi}
                    onChange={(e) => setNamaDireksi(e.target.value)}
                    placeholder="Bambang Supratomo"
                  />
                  <button type="button" className="btn-outline h-9 shrink-0 px-3" onClick={() => saveSetting({ namaDireksi })}>
                    Simpan
                  </button>
                </div>
                <p className="mt-1.5 text-[11.5px] text-fg-3">Berita yang menyebut nama ini masuk ke tab Direksi.</p>
              </div>
              <div className="space-y-3.5">
                <ToggleSwitch
                  checked={settings.beritaEnabled}
                  onChange={(v) => saveSetting({ beritaEnabled: v })}
                  label="Berita daring (Google Berita)"
                  description="Judul, nama media, tanggal, dan link ke berita aslinya."
                />
                <ToggleSwitch
                  checked={settings.igKomentarEnabled}
                  onChange={(v) => saveSetting({ igKomentarEnabled: v })}
                  label="Komentar Instagram"
                  description="Komentar pada 15 postingan terbaru akun Instagram PDAM."
                />
                <ToggleSwitch
                  checked={settings.igTagEnabled}
                  onChange={(v) => saveSetting({ igTagEnabled: v })}
                  label="Tag Instagram"
                  description="Postingan publik yang men-tag akun Instagram PDAM."
                />
                <ToggleSwitch
                  checked={settings.fbKomentarEnabled}
                  onChange={(v) => saveSetting({ fbKomentarEnabled: v })}
                  label="Komentar Facebook"
                  description="Komentar pada 15 postingan terbaru Halaman Facebook PDAM."
                />
                <ToggleSwitch
                  checked={settings.fbTagEnabled}
                  onChange={(v) => saveSetting({ fbTagEnabled: v })}
                  label="Tag Facebook"
                  description="Postingan publik yang men-tag Halaman Facebook PDAM."
                />
                <ToggleSwitch
                  checked={settings.aiEnabled}
                  onChange={(v) => saveSetting({ aiEnabled: v })}
                  label="Fitur AI"
                  description={
                    settings.aiSiap
                      ? "Label sentimen, draf balasan, dan ringkasan. Menambah biaya pemakaian AI."
                      : "API AI belum diatur di Integrasi API; sentimen dinilai dengan kata kunci."
                  }
                />
                <div className="flex flex-wrap items-center gap-3 rounded-lg bg-surface-2/60 px-3 py-2.5">
                  <p className="min-w-0 flex-1 text-[12px] leading-relaxed text-fg-3">
                    {belumAi > 0
                      ? `${belumAi} sebutan masih berlabel kata kunci dan belum dinilai AI.`
                      : "Semua sebutan sudah dinilai AI atau dikoreksi admin."}
                  </p>
                  <button type="button" onClick={nilaiUlang} disabled={!aiAktif || nilaiBusy || belumAi === 0} className="btn-outline h-8 shrink-0 px-3">
                    {nilaiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    Nilai Ulang dengan AI
                  </button>
                </div>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Hero: skor sentimen dan angka utama */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE }}
        className="card relative overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_120%_at_0%_0%,rgba(56,189,248,0.16),transparent_60%),radial-gradient(50%_120%_at_100%_100%,rgba(139,92,246,0.14),transparent_60%)]"
        />
        <div className="relative grid gap-6 p-6 lg:grid-cols-[260px_1fr] lg:items-center lg:gap-8">
          <div>
            <div className="text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-fg-3">Skor Sentimen Publik</div>
            <div className="mt-3">
              <MeterSentimen skor={skor} />
            </div>
            <p className="mt-3 text-center text-[11px] leading-relaxed text-fg-3">
              Dari {stats.total} sebutan 30 hari terakhir. 100 berarti semuanya positif.
            </p>
          </div>

          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              {kartu.map((k) => (
                <div key={k.label} className="rounded-xl border border-line bg-surface/70 px-4 py-3.5 backdrop-blur">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-fg-3">
                    <span className={`h-1.5 w-1.5 rounded-full ${k.bar}`} />
                    {k.label}
                  </div>
                  <div className={`mt-2 text-[30px] font-semibold leading-none tracking-tight ${k.tone}`}>
                    <Angka value={k.value} />
                  </div>
                  <div className="mt-2 truncate text-[11px] text-fg-3">{selisih(k.value, k.lalu)}</div>
                </div>
              ))}
            </div>

            {stats.total > 0 && (
              <div className="flex h-2 overflow-hidden rounded-full bg-fg/10" role="img" aria-label="Perbandingan sentimen">
                {kartu.map((k) => (
                  <motion.span
                    key={k.label}
                    className={k.bar}
                    initial={{ width: 0 }}
                    animate={{ width: `${(k.value / stats.total) * 100}%` }}
                    transition={{ duration: 1, ease: EASE, delay: 0.15 }}
                  />
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] text-fg-3">
              {sumberList.map((x) => (
                <span key={x.label}>
                  {x.label} <span className="ml-0.5 font-semibold text-fg tabular">{x.value}</span>
                </span>
              ))}
              {stats.perluTindak > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSentimen("NEGATIF");
                    setStatus("BARU");
                    setSumber("SEMUA");
                  }}
                  className="ml-auto flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 font-semibold text-amber-600 transition-colors hover:bg-amber-500/25 dark:text-amber-400"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {stats.perluTindak} perlu ditindaklanjuti
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.section>

      {/* Sorotan berita */}
      {sorotan.length > 0 && (
        <section>
          <h3 className="mb-2.5 text-[13px] font-semibold text-fg">Sorotan berita</h3>
          <div className="grid gap-4 md:grid-cols-3">
            {sorotan.map((m, i) => {
              const st = SENTIMEN_STYLE[m.sentimen] || SENTIMEN_STYLE.NETRAL;
              return (
                <motion.a
                  key={m.id}
                  href={m.url || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: EASE, delay: 0.08 * i }}
                  className="card-interactive group flex flex-col overflow-hidden"
                >
                  <div className="relative aspect-[16/9] overflow-hidden bg-surface-2">
                    <Foto src={m.gambar} alt="" className="h-full w-full transition-transform duration-500 group-hover:scale-[1.04]" />
                    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                    <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                      <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                      {st.label}
                    </span>
                    <span className="absolute bottom-2.5 left-3 right-3 truncate text-[11.5px] font-medium text-white/90">
                      {m.penulis} · {waktuRelatif(m.publishedAt)}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <h4 className="line-clamp-2 text-[14px] font-semibold leading-snug text-fg">{m.judul || m.isi}</h4>
                    {m.judul && m.isi !== m.judul && <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-fg-3">{m.isi}</p>}
                  </div>
                </motion.a>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h3 className="text-[13px] font-semibold text-fg">Sentimen 30 hari terakhir</h3>
            <div className="ml-auto flex items-center gap-3 text-[11px] text-fg-3">
              {(["POSITIF", "NETRAL", "NEGATIF"] as const).map((x) => (
                <span key={x} className="flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-full ${SENTIMEN_STYLE[x].dot}`} />
                  {SENTIMEN_STYLE[x].label}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-4 h-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.harian} margin={{ top: 6, right: 6, left: 6, bottom: 0 }} barCategoryGap="24%">
                <XAxis
                  dataKey="tanggal"
                  interval={4}
                  tickFormatter={(t: string) => `${Number(t.slice(8))}/${Number(t.slice(5, 7))}`}
                  tick={{ fontSize: 10.5, fill: "#94a3b8" }}
                  axisLine={{ stroke: "rgba(148,163,184,0.25)" }}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(148,163,184,0.12)" }}
                  contentStyle={{ borderRadius: 10, fontSize: 12, border: "1px solid rgba(148,163,184,0.3)", background: "rgba(15,23,42,0.92)", color: "#fff" }}
                  labelStyle={{ color: "#cbd5e1" }}
                  itemStyle={{ color: "#fff" }}
                  labelFormatter={(t) =>
                    new Date(`${t}T00:00:00+08:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", timeZone: "Asia/Makassar" })
                  }
                />
                <Bar dataKey="positif" name="Positif" stackId="s" fill={SENTIMEN_STYLE.POSITIF.color} maxBarSize={18} />
                <Bar dataKey="netral" name="Netral" stackId="s" fill={SENTIMEN_STYLE.NETRAL.color} maxBarSize={18} />
                <Bar dataKey="negatif" name="Negatif" stackId="s" fill={SENTIMEN_STYLE.NEGATIF.color} maxBarSize={18} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card p-5">
          <h3 className="text-[13px] font-semibold text-fg">Topik terbanyak</h3>
          {stats.topik.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-fg-3">Belum ada topik yang terbaca.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {stats.topik.map((t, i) => (
                <li key={t.nama} className="flex items-center gap-3 text-[12.5px]">
                  <span className="w-24 shrink-0 truncate text-fg-2">{t.nama}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-fg/10">
                    <motion.span
                      className="block h-full rounded-full bg-gradient-to-r from-sky-500 to-violet-500"
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(8, (t.jumlah / stats.topik[0].jumlah) * 100)}%` }}
                      transition={{ duration: 0.8, ease: EASE, delay: 0.06 * i }}
                    />
                  </span>
                  <span className="w-5 text-right font-semibold text-fg tabular">{t.jumlah}</span>
                </li>
              ))}
            </ul>
          )}
          {stats.wilayah.length > 0 && (
            <>
              <h3 className="mt-5 text-[13px] font-semibold text-fg">Wilayah disebut</h3>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {stats.wilayah.map((w) => (
                  <span key={w.nama} className="rounded-md bg-surface-2 px-2 py-1 text-[11.5px] text-fg-2">
                    {w.nama} <span className="font-semibold text-fg tabular">{w.jumlah}</span>
                  </span>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Direksi dalam berita */}
      {direksi.length > 0 && (
        <section className="card overflow-hidden">
          <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5">
            <UserRound className="h-4 w-4 text-sky-500" />
            <h3 className="text-[13px] font-semibold text-fg">Direksi dalam berita</h3>
            <span className="text-[11.5px] text-fg-3">{settings.namaDireksi.join(", ")}</span>
            <button type="button" onClick={() => setSumber("DIREKSI")} className="btn-ghost ml-auto h-7 px-2">
              Lihat semua
            </button>
          </header>
          <ul className={`grid gap-px bg-[color:var(--c-line)] ${direksi.length > 1 ? "sm:grid-cols-2" : ""}`}>
            {direksi.map((m) => {
              const st = SENTIMEN_STYLE[m.sentimen] || SENTIMEN_STYLE.NETRAL;
              return (
                <li key={m.id} className="bg-surface">
                  <a href={m.url || "#"} target="_blank" rel="noopener noreferrer" className="group flex h-full gap-3.5 px-5 py-4 transition-colors hover:bg-surface-2/60">
                    <Foto src={m.gambar} alt="" className="h-16 w-24 shrink-0 rounded-lg" />
                    <div className="min-w-0">
                      <h4 className="line-clamp-2 text-[13px] font-semibold leading-snug text-fg">{m.judul || m.isi}</h4>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-fg-3">
                        <span className={`flex items-center gap-1 font-semibold ${st.chip} rounded px-1.5 py-0.5`}>{st.label}</span>
                        <span className="truncate">{m.penulis}</span>
                        <span>·</span>
                        <span>{waktuRelatif(m.publishedAt)}</span>
                      </div>
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Akun paling vokal */}
      {vokal.length > 0 && (
        <section className="card overflow-hidden">
          <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-5 py-3.5">
            <Megaphone className="h-4 w-4 text-sky-500" />
            <h3 className="text-[13px] font-semibold text-fg">Akun paling vokal</h3>
            <span className="text-[11.5px] text-fg-3">Minimal 2 komentar atau tag dalam 30 hari terakhir</span>
          </header>
          <ul className="grid gap-px bg-[color:var(--c-line)] sm:grid-cols-2 xl:grid-cols-3">
            {vokal.map((a, i) => {
              const cap =
                a.negatif >= 2 && a.negatif > a.positif
                  ? { label: "Sering mengeluh", chip: SENTIMEN_STYLE.NEGATIF.chip }
                  : a.positif >= 2 && a.positif > a.negatif
                    ? { label: "Sering membela", chip: SENTIMEN_STYLE.POSITIF.chip }
                    : null;
              return (
                <li key={`${a.platform}:${a.nama}`} className="flex flex-col gap-2.5 bg-surface px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11.5px] font-semibold text-fg-2 tabular">{i + 1}</span>
                    <SourceLogo value={a.platform} />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-fg">{a.nama}</span>
                    <span className="shrink-0 text-[12px] text-fg-3">
                      <span className="font-semibold text-fg tabular">{a.jumlah}</span> sebutan
                    </span>
                  </div>
                  <div className="flex h-1.5 overflow-hidden rounded-full bg-fg/10">
                    {(["positif", "netral", "negatif"] as const).map((k) =>
                      a[k] > 0 ? (
                        <span key={k} className={SENTIMEN_STYLE[k.toUpperCase() as Sentimen].dot} style={{ width: `${(a[k] / a.jumlah) * 100}%` }} />
                      ) : null
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-fg-3">
                    <span><span className="font-semibold text-emerald-500 tabular">{a.positif}</span> positif</span>
                    <span><span className="font-semibold text-fg-2 tabular">{a.netral}</span> netral</span>
                    <span><span className="font-semibold text-rose-500 tabular">{a.negatif}</span> negatif</span>
                    {cap && <span className={`ml-auto rounded px-1.5 py-0.5 font-semibold ${cap.chip}`}>{cap.label}</span>}
                  </div>
                  <p className="line-clamp-2 text-[12.5px] leading-relaxed text-fg-2">
                    “{a.terakhir}”
                    <span className="text-fg-3"> · {waktuRelatif(a.terakhirAt)}</span>
                  </p>
                </li>
              );
            })}
            {vokal.length % 2 === 1 && <li aria-hidden="true" className="hidden bg-surface sm:block xl:hidden" />}
            {Array.from({ length: (3 - (vokal.length % 3)) % 3 }, (_, i) => (
              <li key={`kosong-${i}`} aria-hidden="true" className="hidden bg-surface xl:block" />
            ))}
          </ul>
        </section>
      )}

      {vokal.length === 0 && (data.vokalTanpaNama || 0) > 0 && (
        <section className="card flex items-start gap-3 px-5 py-4">
          <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
          <div>
            <h3 className="text-[13px] font-semibold text-fg">Akun paling vokal</h3>
            <p className="mt-1 text-[12px] leading-relaxed text-fg-3">
              {data.vokalTanpaNama} komentar tersimpan tanpa nama akun, karena Meta belum mengizinkan SIAGA membaca nama
              pengirim. Tambahkan izin instagram_manage_comments pada token di Integrasi API, lalu tekan Ambil Terbaru.
            </p>
          </div>
        </section>
      )}

      {/* Ringkasan AI */}
      <section className="card relative overflow-hidden p-5">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-violet-500 to-sky-500" />
        <div className="flex flex-wrap items-center gap-3">
          <Sparkles className="h-4 w-4 text-violet-500" />
          <h3 className="text-[13px] font-semibold text-fg">Apa kata publik 30 hari terakhir</h3>
          {ringkasan && <span className="text-[11px] text-fg-3">dibuat {waktuRelatif(ringkasan.at)}</span>}
          <button type="button" onClick={buatRingkasan} disabled={!aiAktif || ringkasanBusy} className="btn-outline ml-auto h-8 px-3">
            {ringkasanBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {ringkasan ? "Perbarui Ringkasan" : "Buat Ringkasan"}
          </button>
        </div>
        <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-fg-2">
          {ringkasan?.text ||
            (aiAktif
              ? "Belum ada ringkasan. Tekan Buat Ringkasan untuk merangkum sebutan 30 hari terakhir."
              : "Ringkasan memerlukan fitur AI. Nyalakan di Pengaturan halaman ini, dan pastikan API AI sudah diatur di Integrasi API.")}
        </p>
      </section>

      {/* Daftar sebutan */}
      <section ref={daftarRef} className="card overflow-hidden">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-line px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ["SEMUA", "Semua"],
              ["BERITA", "Berita"],
              ["DIREKSI", "Direksi"],
              ["INSTAGRAM", "Instagram"],
              ["FACEBOOK", "Facebook"],
            ].map(([v, l]) => (
              <button key={v} type="button" onClick={() => setSumber(v)} className={pill(sumber === v)}>
                {l}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select aria-label="Saring periode" className="field h-8 w-auto py-0 text-[12px]" value={periode} onChange={(e) => setPeriode(e.target.value)}>
              <option value="7">7 hari terakhir</option>
              <option value="30">30 hari terakhir</option>
              <option value="90">90 hari terakhir</option>
            </select>
            <select aria-label="Saring sentimen" className="field h-8 w-auto py-0 text-[12px]" value={sentimen} onChange={(e) => setSentimen(e.target.value)}>
              <option value="SEMUA">Semua sentimen</option>
              <option value="NEGATIF">Negatif</option>
              <option value="NETRAL">Netral</option>
              <option value="POSITIF">Positif</option>
            </select>
            <select aria-label="Saring status" className="field h-8 w-auto py-0 text-[12px]" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="BARU">Belum ditangani</option>
              <option value="SELESAI">Selesai</option>
              <option value="DIABAIKAN">Diabaikan</option>
              <option value="SEMUA">Semua status</option>
            </select>
          </div>
        </header>

        {items.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-[13.5px] font-medium text-fg">Tidak ada sebutan di saringan ini</p>
            <p className="mt-1 text-[12.5px] text-fg-3">Tekan Ambil Terbaru, atau ubah saringan di atas.</p>
          </div>
        ) : (
          <>
          <ul className="divide-y divide-[color:var(--c-line)]">
            {itemsHalaman.map((m) => {
              const st = SENTIMEN_STYLE[m.sentimen] || SENTIMEN_STYLE.NETRAL;
              const bisaBalas = m.sumber === "IG_KOMENTAR" || m.sumber === "FB_KOMENTAR";
              const sibuk = busyId === m.id;
              return (
                <li key={m.id} className={`px-5 py-4 ${m.status !== "BARU" ? "opacity-70" : ""}`}>
                  <div className="flex gap-3.5">
                    {m.gambar || m.sumber === "BERITA" ? (
                      <Foto src={m.gambar} alt="" className="mt-0.5 h-[68px] w-[104px] shrink-0 rounded-lg max-sm:h-14 max-sm:w-20" />
                    ) : (
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2">
                        <SumberIcon sumber={m.sumber} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-fg-3">
                        <span className="font-semibold text-fg">{m.penulis || "Tanpa nama"}</span>
                        <span>·</span>
                        <span>{SUMBER_LABEL[m.sumber]}</span>
                        <span>·</span>
                        <time dateTime={m.publishedAt}>{waktuRelatif(m.publishedAt)}</time>
                        {m.mendesak && (
                          <span className="flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="h-3 w-3" />
                            Mendesak
                          </span>
                        )}
                        {m.tentangDireksi && (
                          <span className="rounded-md bg-sky-500/10 px-1.5 py-0.5 font-medium text-sky-600 dark:text-sky-400">Direksi</span>
                        )}
                        {m.status === "SELESAI" && (
                          <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">Selesai</span>
                        )}
                      </div>
                      {m.judul && m.judul !== m.isi ? (
                        <>
                          <h4 className="mt-1.5 text-[14px] font-semibold leading-snug text-fg">{m.judul}</h4>
                          <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-fg-3">{m.isi}</p>
                        </>
                      ) : (
                        <p className="mt-1.5 whitespace-pre-line break-words text-[13.5px] leading-relaxed text-fg">{m.isi}</p>
                      )}
                      {m.konteks && <p className="mt-1 truncate text-[11.5px] text-fg-3">Pada postingan: {m.konteks}</p>}
                      {m.balasan && (
                        <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-[12.5px] text-fg-2">
                          <span className="font-semibold text-fg">Balasan PDAM:</span> {m.balasan}
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <label className={`relative flex h-6 items-center gap-1.5 rounded-md pl-2 pr-1 text-[11.5px] font-semibold ${st.chip}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                          <select
                            aria-label="Ubah label sentimen"
                            className="cursor-pointer appearance-none bg-transparent pr-1 font-semibold outline-none"
                            value={m.sentimen}
                            disabled={sibuk}
                            onChange={(e) => act(m.id, { action: "sentimen", sentimen: e.target.value })}
                          >
                            <option value="POSITIF">Positif</option>
                            <option value="NETRAL">Netral</option>
                            <option value="NEGATIF">Negatif</option>
                          </select>
                        </label>
                        {m.sentimenOleh === "AI" && (
                          <span className="flex h-6 items-center gap-1 rounded-md bg-violet-500/10 px-1.5 text-[11px] font-medium text-violet-600 dark:text-violet-400">
                            <Sparkles className="h-3 w-3" />
                            AI
                          </span>
                        )}
                        {m.topik && <span className="flex h-6 items-center rounded-md bg-surface-2 px-2 text-[11.5px] text-fg-2">{m.topik}</span>}
                        {m.wilayah && <span className="flex h-6 items-center rounded-md bg-surface-2 px-2 text-[11.5px] text-fg-2">{m.wilayah}</span>}

                        <div className="ml-auto flex flex-wrap items-center gap-1">
                          {m.url && (
                            <a href={m.url} target="_blank" rel="noopener noreferrer" className="btn-ghost h-7 px-2">
                              <ExternalLink className="h-3.5 w-3.5" />
                              Buka sumber
                            </a>
                          )}
                          {m.status === "BARU" ? (
                            <>
                              {bisaBalas && (
                                <button type="button" onClick={() => bukaBalas(m)} className="btn-ghost h-7 px-2" aria-expanded={replyFor === m.id}>
                                  <Send className="h-3.5 w-3.5" />
                                  Balas
                                </button>
                              )}
                              {m.sumber !== "BERITA" && (
                                <button type="button" onClick={() => setTicketFor(m)} className="btn-ghost h-7 px-2">
                                  <Ticket className="h-3.5 w-3.5" />
                                  Jadikan Tiket
                                </button>
                              )}
                              <button type="button" disabled={sibuk} onClick={() => act(m.id, { action: "status", status: "SELESAI" })} className="btn-ghost h-7 px-2">
                                <Check className="h-3.5 w-3.5" />
                                Selesai
                              </button>
                              <button type="button" disabled={sibuk} onClick={() => act(m.id, { action: "status", status: "DIABAIKAN" })} className="btn-ghost h-7 px-2">
                                <EyeOff className="h-3.5 w-3.5" />
                                Abaikan
                              </button>
                            </>
                          ) : (
                            <button type="button" disabled={sibuk} onClick={() => act(m.id, { action: "status", status: "BARU" })} className="btn-ghost h-7 px-2">
                              Buka lagi
                            </button>
                          )}
                        </div>
                      </div>

                      {replyFor === m.id && (
                        <div className="mt-3 rounded-lg border border-line p-3">
                          <textarea
                            aria-label="Balasan komentar"
                            className="field min-h-[72px] resize-y"
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder="Tulis balasan. Balasan tampil di kolom komentar publik."
                            maxLength={1000}
                          />
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <button type="button" onClick={() => drafAi(m)} disabled={!aiAktif || sibuk} className="btn-outline h-8 px-3">
                              {sibuk ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-violet-500" />}
                              Draf AI
                            </button>
                            <button type="button" onClick={() => setReplyFor("")} className="btn-ghost ml-auto h-8 px-3">
                              <X className="h-3.5 w-3.5" />
                              Batal
                            </button>
                            <button type="button" onClick={() => kirimBalasan(m)} disabled={!replyText.trim() || sibuk} className="btn-solid h-8 px-3">
                              <Send className="h-3.5 w-3.5" />
                              Kirim Balasan
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {jumlahHalaman > 1 && (
            <nav aria-label="Halaman daftar sebutan" className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
              <span className="text-[12px] text-fg-3">
                {(halamanAktif - 1) * PER_HALAMAN + 1}–{Math.min(halamanAktif * PER_HALAMAN, items.length)} dari {items.length} sebutan
              </span>
              <div className="ml-auto flex items-center gap-1">
                <button type="button" className={pill(false)} disabled={halamanAktif === 1} onClick={() => pindahHalaman(halamanAktif - 1)}>
                  Sebelumnya
                </button>
                {nomorHalaman(halamanAktif, jumlahHalaman).map((h, i) =>
                  h === 0 ? (
                    <span key={`jeda-${i}`} className="px-1 text-[12px] text-fg-3">…</span>
                  ) : (
                    <button
                      key={h}
                      type="button"
                      aria-current={h === halamanAktif ? "page" : undefined}
                      className={`${pill(h === halamanAktif)} min-w-7 justify-center tabular-nums`}
                      onClick={() => pindahHalaman(h)}
                    >
                      {h}
                    </button>
                  )
                )}
                <button type="button" className={pill(false)} disabled={halamanAktif === jumlahHalaman} onClick={() => pindahHalaman(halamanAktif + 1)}>
                  Berikutnya
                </button>
              </div>
            </nav>
          )}
          </>
        )}
      </section>

      <CreateTicketDrawer
        isOpen={Boolean(ticketFor)}
        onClose={() => setTicketFor(null)}
        onSuccess={() => {
          if (ticketFor) act(ticketFor.id, { action: "status", status: "SELESAI" });
        }}
        userCabangId={user?.cabangId}
        userCabangNama={user?.cabangNama}
        canSeeAll={user?.canSeeAll ?? true}
        prefill={
          ticketFor
            ? {
                namaPelanggan: ticketFor.sumber === "BERITA" ? "" : (ticketFor.penulis || "").replace(/^@/, ""),
                sumberAduan: ticketFor.sumber.startsWith("IG") ? "INSTAGRAM" : ticketFor.sumber.startsWith("FB") ? "FACEBOOK" : "LANGSUNG",
                keterangan: `${ticketFor.isi.slice(0, 400)}${ticketFor.url ? `\nSumber: ${ticketFor.url}` : ""}`,
              }
            : null
        }
      />
    </div>
  );
}

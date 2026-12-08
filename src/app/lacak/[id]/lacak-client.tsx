"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Copy,
  Inbox,
  Loader2,
  MapPin,
  PauseCircle,
  ShieldCheck,
  Star,
  Timer,
  UserCheck,
  Wrench,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import "./lacak.css";

interface TimelineItem {
  status: string;
  label: string;
  waktu: string;
  keterangan: string | null;
}

interface Foto {
  id: string;
  url: string;
  tipe: string;
  caption: string | null;
  waktu: string;
}

interface TrackedAduan {
  id: string;
  cabang: string;
  nama: string;
  jenis: string;
  keterangan: string | null;
  status: string;
  statusLabel: string;
  waktuMasuk: string;
  waktuSelesai: string | null;
  waktuRespons: string | null;
  slaJam: number;
  wilayah: string;
  sumber: string;
  rating: number | null;
  ratingKomentar: string | null;
  timeline: TimelineItem[];
  foto: Foto[];
}

const POLL_MS = 15_000;
const TZ = "Asia/Makassar";

const STAGES: { label: string; icon: LucideIcon; statuses: string[] }[] = [
  { label: "Diterima", icon: Inbox, statuses: ["BARU"] },
  { label: "Direspons", icon: UserCheck, statuses: ["DIRESPONS"] },
  { label: "Dikerjakan", icon: Wrench, statuses: ["PROSES", "DALAM_PENGERJAAN", "KENDALA", "DITUNDA"] },
  { label: "Selesai", icon: CheckCircle2, statuses: ["SELESAI"] },
];

const STATUS_COPY: Record<string, { title: string; body: string }> = {
  BARU: {
    title: "Laporan Anda sudah kami terima",
    body: "Aduan tercatat di sistem dan sedang diteruskan ke petugas cabang terdekat.",
  },
  DIRESPONS: {
    title: "Petugas sudah merespons laporan Anda",
    body: "Tim cabang telah menerima tugas dan menyiapkan pengecekan ke lokasi.",
  },
  PROSES: {
    title: "Gangguan sedang ditangani",
    body: "Petugas sedang melakukan pengecekan dan penanganan di lapangan.",
  },
  DALAM_PENGERJAAN: {
    title: "Perbaikan sedang dikerjakan",
    body: "Tim teknis sedang mengerjakan perbaikan di lokasi gangguan.",
  },
  KENDALA: {
    title: "Pengerjaan menemui kendala",
    body: "Petugas menemukan kendala di lapangan. Penanganan tetap dilanjutkan secepatnya.",
  },
  DITUNDA: {
    title: "Pengerjaan ditunda sementara",
    body: "Penanganan dijadwalkan ulang. Lihat catatan petugas pada riwayat di bawah.",
  },
  SELESAI: {
    title: "Aduan selesai ditangani",
    body: "Terima kasih atas kesabaran Anda. Semoga layanan air kembali lancar.",
  },
  BATAL: {
    title: "Aduan dibatalkan",
    body: "Aduan ini tidak dilanjutkan. Lihat catatan pada riwayat di bawah.",
  },
};

const TIMELINE_ICON: Record<string, LucideIcon> = {
  BARU: Inbox,
  DIRESPONS: UserCheck,
  PROSES: Wrench,
  DALAM_PENGERJAAN: Wrench,
  KENDALA: AlertTriangle,
  DITUNDA: PauseCircle,
  SELESAI: CheckCircle2,
  BATAL: XCircle,
};

const FOTO_LABEL: Record<string, string> = {
  FOTO_RESPONS: "Tiba di lokasi",
  FOTO_SEBELUM: "Sebelum",
  FOTO_PROSES: "Proses",
  FOTO_SELESAI: "Selesai",
};

const SUMBER_LABEL: Record<string, string> = {
  WHATSAPP: "WhatsApp",
  APLIKASI: "Tiara Mobile",
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  DASHBOARD: "Call center",
  TELEPON: "Telepon",
  LANGSUNG: "Datang langsung",
};

const RATING_COLOR = ["#94a3b8", "#ef4444", "#f97316", "#eab308", "#65b82e", "#16a34a"];
const RATING_TEXT = ["", "Sangat kurang", "Kurang", "Cukup", "Baik", "Sangat baik"];
const SURVEY_TAGS = ["Respons cepat", "Petugas ramah", "Hasil perbaikan baik", "Informasi jelas"];

function fmt(iso: string, opts: Intl.DateTimeFormatOptions) {
  return new Date(iso).toLocaleString("id-ID", { timeZone: TZ, ...opts });
}
const fmtJam = (iso: string) => fmt(iso, { hour: "2-digit", minute: "2-digit" });
const fmtTanggal = (iso: string) => fmt(iso, { day: "numeric", month: "short" });
const fmtLengkap = (iso: string) => `${fmt(iso, { day: "numeric", month: "long", year: "numeric" })}, ${fmtJam(iso)} WITA`;

function durasi(ms: number): string {
  const menit = Math.max(0, Math.floor(ms / 60_000));
  if (menit < 1) return "< 1 mnt";
  if (menit < 60) return `${menit} mnt`;
  const jam = Math.floor(menit / 60);
  if (jam < 24) return `${jam} j ${menit % 60} mnt`;
  return `${Math.floor(jam / 24)} hr ${jam % 24} j`;
}

function sejak(ms: number): string {
  const detik = Math.max(0, Math.round(ms / 1000));
  if (detik < 8) return "baru saja";
  if (detik < 60) return `${detik} dtk lalu`;
  return `${Math.floor(detik / 60)} mnt lalu`;
}

export default function LacakClient({ id, k }: { id: string; k: string }) {
  const [aduan, setAduan] = useState<TrackedAduan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [syncedAt, setSyncedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [komentar, setKomentar] = useState("");
  const [sending, setSending] = useState(false);
  const [justSent, setJustSent] = useState(false);
  const [surveyError, setSurveyError] = useState<string | null>(null);
  const lastStatus = useRef<string | null>(null);
  const lastFotoCount = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/lacak?id=${encodeURIComponent(id)}&k=${encodeURIComponent(k)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "Link pantau tidak valid.");
        return;
      }
      const next = json.aduan as TrackedAduan;
      if (lastStatus.current && lastStatus.current !== next.status) {
        setToast(`Status diperbarui: ${next.statusLabel}`);
      } else if (lastStatus.current && next.foto.length > lastFotoCount.current) {
        setToast("Petugas menambahkan foto baru");
      }
      lastStatus.current = next.status;
      lastFotoCount.current = next.foto.length;
      setError(null);
      setOffline(false);
      setAduan(next);
      setSyncedAt(Date.now());
      setNow(Date.now());
    } catch {
      setOffline(true);
    }
  }, [id, k]);

  useEffect(() => {
    load();
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 5000);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const fotoTampil = useMemo(() => (aduan ? aduan.foto : []), [aduan]);

  useEffect(() => {
    if (viewer === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewer(null);
      if (e.key === "ArrowRight") setViewer((v) => (v === null ? v : (v + 1) % fotoTampil.length));
      if (e.key === "ArrowLeft") setViewer((v) => (v === null ? v : (v - 1 + fotoTampil.length) % fotoTampil.length));
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [viewer, fotoTampil.length]);

  const submitSurvey = async () => {
    if (!rating || sending) return;
    setSending(true);
    setSurveyError(null);
    try {
      const gabung = [tags.join(", "), komentar.trim()].filter(Boolean).join(" — ");
      const res = await fetch("/api/lacak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, k, rating, komentar: gabung }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Penilaian gagal dikirim.");
      setJustSent(true);
      await load();
    } catch (e) {
      setSurveyError(e instanceof Error ? e.message : "Penilaian gagal dikirim.");
    } finally {
      setSending(false);
    }
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard tidak tersedia */
    }
  };

  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const stageIndexNow = aduan ? STAGES.findIndex((s) => s.statuses.includes(aduan.status)) : -1;
  const percentTarget = !aduan || aduan.status === "BATAL" ? 0 : Math.round(((stageIndexNow + 1) / STAGES.length) * 100);
  const percent = useCountUp(percentTarget);
  const swipeX = useRef<number | null>(null);

  const Topbar = (
    <header className="lk-topbar" data-scrolled={scrolled}>
      <div className="mx-auto flex h-[52px] w-full max-w-[960px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <Image src="/logo.png" alt="" width={34} height={34} className="h-[34px] w-[34px] shrink-0 object-contain" />
          <div className="min-w-0 leading-tight">
            <div className="lk-display text-[15px] font-extrabold">SIAGA TIARA</div>
            <div className="truncate text-[11.5px] text-[#5b6b7d]">PERUMDAM Tirta Ardhia Rinjani</div>
          </div>
        </div>
        {aduan && (
          <div
            className="flex shrink-0 items-center gap-2 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-[#5b6b7d] shadow-[0_0_0_1px_rgba(11,31,51,0.08)]"
            aria-live="polite"
          >
            {offline ? (
              <>
                <span className="h-[7px] w-[7px] rounded-full bg-amber-500" />
                Menyambung ulang
              </>
            ) : (
              <>
                <span className="lk-live-dot" />
                <span className="font-semibold text-emerald-700">Live</span>
                <span className="hidden text-[#8a97a6] sm:inline">· diperbarui {sejak(now - syncedAt)}</span>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );

  if (error && !aduan) {
    return (
      <div className="lk-root min-h-[100dvh]">
        {Topbar}
        <div className="mx-auto w-full max-w-[520px] px-4 py-10">
          <div className="lk-panel lk-rise px-6 py-9 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <XCircle className="h-6 w-6" />
            </span>
            <h1 className="lk-display mt-4 text-[19px] font-bold">Link pantau tidak dapat dibuka</h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[#5b6b7d]">
              {error} Buka kembali link dari pesan WhatsApp konfirmasi aduan Anda.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!aduan) {
    return (
      <div className="lk-root min-h-[100dvh]">
        {Topbar}
        <div className="mx-auto w-full max-w-[960px] px-4 pb-10 pt-2 sm:px-6">
          <div className="lk-skeleton h-[460px] rounded-[24px]" />
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="lk-skeleton h-64 rounded-[24px]" />
            <div className="lk-skeleton h-64 rounded-[24px]" />
          </div>
        </div>
      </div>
    );
  }

  const cancelled = aduan.status === "BATAL";
  const done = aduan.status === "SELESAI";
  const hold = aduan.status === "KENDALA" || aduan.status === "DITUNDA";
  const tone = done ? "done" : cancelled ? "off" : hold ? "hold" : "live";
  const stageIndex = stageIndexNow;
  const copy = STATUS_COPY[aduan.status] || { title: aduan.statusLabel, body: "" };
  const stageTime = STAGES.map((s) => aduan.timeline.find((t) => s.statuses.includes(t.status))?.waktu || null);

  const masuk = new Date(aduan.waktuMasuk).getTime();
  const akhir = aduan.waktuSelesai ? new Date(aduan.waktuSelesai).getTime() : now || masuk;
  const responsAt = aduan.waktuRespons || stageTime[1];

  const timeline = [...aduan.timeline].reverse();
  const fotoUntuk = (index: number) => {
    const mulai = index === 0 ? -Infinity : new Date(aduan.timeline[index].waktu).getTime() - 120_000;
    const sampai =
      index + 1 < aduan.timeline.length ? new Date(aduan.timeline[index + 1].waktu).getTime() - 120_000 : Infinity;
    return aduan.foto.filter((f) => {
      const t = new Date(f.waktu).getTime();
      return t >= mulai && t < sampai;
    });
  };
  const bukaFoto = (fotoId: string) => {
    setViewer(aduan.foto.findIndex((f) => f.id === fotoId));
  };
  const aktif = viewer !== null ? fotoTampil[viewer] : null;
  const geser = (arah: number) =>
    setViewer((v) => (v === null ? v : (v + arah + fotoTampil.length) % fotoTampil.length));

  const survei = (
    <section className="lk-panel lk-rise px-4 py-4 sm:px-6 sm:py-5" style={{ ["--i" as string]: 1 }}>
      {aduan.rating ? (
        <div className={justSent ? "lk-thanks" : ""}>
          <div className="flex items-center gap-3">
            <span className="lk-check flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path className="lk-check-path" d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
              </svg>
            </span>
            <div>
              <h2 className="lk-display text-[16px] font-bold sm:text-[17px]">Terima kasih atas penilaian Anda</h2>
              <p className="mt-0.5 text-[13px] leading-relaxed text-[#5b6b7d]">
                Masukan Anda sudah kami terima dan menjadi bahan perbaikan layanan.
              </p>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                
                className={`lk-star-done h-7 w-7 ${n <= (aduan.rating || 0) ? "fill-current" : "fill-slate-100 text-slate-200"}`}
                style={{ ["--n" as string]: n, ...(n <= (aduan.rating || 0) ? { color: RATING_COLOR[aduan.rating || 0] } : {}) }}
              />
            ))}
            <span className="ml-3 text-[14px] font-semibold" style={{ color: RATING_COLOR[aduan.rating || 0] }}>{RATING_TEXT[aduan.rating]}</span>
          </div>
          {aduan.ratingKomentar && (
            <p className="lk-note mt-4 text-[13.5px] leading-relaxed text-[#5b6b7d]">{aduan.ratingKomentar}</p>
          )}
        </div>
      ) : (
        <>
          <h2 className="lk-display flex items-center gap-2.5 text-[16px] font-bold sm:text-[17px]">
            <span className="lk-chip-icon lk-chip-amber"><Star className="h-4 w-4 fill-current" /></span>
            {done ? "Bagaimana pelayanan kami?" : "Bagaimana pelayanan kami sejauh ini?"}
          </h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#5b6b7d]">
            Beri bintang dan komentar Anda. Penilaian hanya bisa dikirim satu kali.
          </p>
          <div key={`tray-${rating}`} className="lk-tray mt-4" data-on={rating > 0} style={{ ["--rc" as string]: RATING_COLOR[rating] }}>
          <div className="flex items-center justify-center gap-1 sm:gap-2" role="radiogroup" aria-label="Nilai layanan">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={`${n}-${rating}`}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} bintang, ${RATING_TEXT[n]}`}
                onClick={() => setRating(n)}
                data-on={n <= rating}
                data-picked={n === rating}
                style={{ ["--n" as string]: n }}
                className="lk-star relative flex h-12 w-12 items-center justify-center rounded-xl"
              >
                <Star className={`lk-star-icon h-8 w-8 ${n <= rating ? "fill-current" : "fill-slate-100 text-slate-300"}`} strokeWidth={1.5} />
              </button>
            ))}
          </div>
          <div key={rating} className="lk-rating-text mt-1.5 h-5 text-center text-[13.5px] font-bold">
            {rating ? RATING_TEXT[rating] : <span className="font-medium text-[#8a97a6]">Ketuk bintang untuk menilai</span>}
          </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {SURVEY_TAGS.filter((t) => done || t !== "Hasil perbaikan baik").map((t) => {
              const on = tags.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTags((p) => (on ? p.filter((x) => x !== t) : [...p, t]))}
                  className={`h-9 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                    on ? "bg-[#0b1f33] text-white" : "bg-[#f1f4f8] text-[#40505f] hover:bg-[#e6ebf1]"
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
          <textarea
            value={komentar}
            onChange={(e) => setKomentar(e.target.value)}
            maxLength={400}
            rows={3}
            placeholder="Tulis komentar atau saran Anda"
            aria-label="Komentar"
            className="mt-3 w-full rounded-2xl border border-[#dfe5ec] bg-[#f8fafc] px-4 py-3 text-[16px] outline-none placeholder:text-[#a3afbd] focus:border-[#0b5cab] focus:bg-white focus:ring-4 focus:ring-[#0b5cab]/10 sm:text-[14px]"
          />
          {surveyError && <p className="mt-2 text-[12.5px] text-rose-600">{surveyError}</p>}
          <button
            type="button"
            onClick={submitSurvey}
            disabled={!rating || sending}
            className="lk-cta mt-3 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold text-white active:scale-[0.98] disabled:cursor-not-allowed sm:w-auto sm:px-9"
          >
            {sending && <Loader2 className="h-4 w-4 animate-spin" />}
            {rating ? "Kirim penilaian" : "Pilih bintang dulu"}
          </button>
        </>
      )}
    </section>
  );

  const metrics = [
    {
      icon: Timer,
      label: done ? "Total waktu" : cancelled ? "Durasi aduan" : "Waktu berjalan",
      value: durasi(akhir - masuk),
      note: `Sejak ${fmtTanggal(aduan.waktuMasuk)}, ${fmtJam(aduan.waktuMasuk)}`,
    },
    {
      icon: Clock3,
      label: "Respons awal",
      value: responsAt ? durasi(new Date(responsAt).getTime() - masuk) : "Menunggu",
      note: responsAt ? "Setelah laporan diterima" : "Petugas segera merespons",
    },
    ...(done && aduan.waktuSelesai
      ? [
          {
            icon: ShieldCheck,
            label: "Selesai pada",
            value: `${fmtTanggal(aduan.waktuSelesai)}, ${fmtJam(aduan.waktuSelesai)}`,
            note: "Waktu Indonesia Tengah",
          },
        ]
      : []),
  ];

  return (
    <div className="lk-root min-h-[100dvh]" data-tone={tone}>
      {Topbar}
      <main className="mx-auto w-full max-w-[960px] px-4 pb-[max(40px,env(safe-area-inset-bottom))] pt-1 sm:px-6 sm:pt-3">
        {/* ---------- Status utama ---------- */}
        <section className="lk-hero lk-rise px-4 pb-4 pt-4 sm:px-7 sm:pb-6 sm:pt-6">
          <div className="relative flex items-center justify-between gap-3">
            <span className="lk-hero-pill inline-flex h-7 items-center gap-2 rounded-full pl-2.5 pr-3 text-[12px] font-semibold">
              <span className="lk-hero-dot" />
              {aduan.statusLabel}
            </span>
            <button
              type="button"
              onClick={copyId}
              className="inline-flex h-9 items-center gap-2 rounded-lg px-2 font-mono text-[12.5px] font-semibold tracking-wide text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              aria-label={`Salin ID aduan ${aduan.id}`}
            >
              {copied ? "Tersalin" : aduan.id}
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5 text-white/45" />}
            </button>
          </div>
          <h1 className="lk-display relative mt-3 text-[21px] font-bold leading-[1.2] text-white sm:text-[27px]">{copy.title}</h1>
          <p className="relative mt-1.5 max-w-[560px] text-[13.5px] leading-relaxed text-white/65 sm:text-[14.5px]">{copy.body}</p>

          {!cancelled && (
            <div className="relative mt-6 sm:mt-7">
              <div className="absolute left-[12.5%] right-[12.5%] top-[15px]">
                <div className="lk-track">
                  <div
                    className="lk-track-fill"
                    data-live={!done}
                    style={{ width: `${(Math.max(stageIndex, 0) / (STAGES.length - 1)) * 100}%` }}
                  />
                </div>
              </div>
              <ol className="relative grid grid-cols-4" aria-label={`Tahap ${stageIndex + 1} dari ${STAGES.length}`}>
                {STAGES.map((stage, i) => {
                  const current = i === stageIndex && !done;
                  const reached = i <= stageIndex && !current;
                  const Icon = stage.icon;
                  return (
                    <li key={stage.label} className="flex flex-col items-center text-center" aria-current={current ? "step" : undefined}>
                      <span className="lk-node" data-state={current ? "current" : reached ? "reached" : "todo"}>
                        {reached ? <Check className="h-4 w-4" strokeWidth={3} /> : <Icon className="h-4 w-4" strokeWidth={2.2} />}
                      </span>
                      <span
                        className={`mt-2.5 text-[12px] sm:text-[13px] ${
                          current ? "lk-hero-accent font-semibold" : reached ? "font-semibold text-white" : "font-medium text-white/40"
                        }`}
                      >
                        {stage.label}
                      </span>
                      <span className="text-[11px] leading-tight tabular-nums text-white/45">
                        {stageTime[i] ? fmtJam(stageTime[i]!) : reached || current ? "\u00a0" : "Menunggu"}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          <dl className="lk-hero-stats relative mt-5 sm:mt-6" data-cols={metrics.length}>
            {metrics.map((m) => (
              <div key={m.label} className="min-w-0">
                <dt className="flex items-center gap-1.5 text-[11.5px] text-white/55 sm:text-[12.5px]">
                  <m.icon className={`h-3.5 w-3.5 shrink-0 ${metrics.length > 2 ? "hidden sm:block" : ""}`} />
                  <span className="truncate">{m.label}</span>
                </dt>
                <dd className={`lk-display mt-1 whitespace-nowrap font-bold tabular-nums text-white sm:text-[20px] ${metrics.length > 2 ? "text-[13.5px]" : "text-[16px]"}`}>{m.value}</dd>
                <div className="truncate text-[11px] text-white/45 sm:text-[12.5px]">{m.note}</div>
              </div>
            ))}
          </dl>
        </section>

        <div className="mt-3 grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-3">
            {done && survei}

            {/* ---------- Riwayat ---------- */}
            <section className="lk-panel lk-rise px-4 py-4 sm:px-6 sm:py-5" style={{ ["--i" as string]: 2 }}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="lk-display flex items-center gap-2.5 text-[16px] font-bold sm:text-[17px]">
                  <span className="lk-chip-icon"><ClipboardCheck className="h-4 w-4" /></span>
                  Update dari lapangan
                </h2>
                <span className="lk-count">{aduan.timeline.length} pembaruan</span>
              </div>
              <ol className="mt-4">
                {timeline.map((item, i) => {
                  const asli = aduan.timeline.length - 1 - i;
                  const Icon = TIMELINE_ICON[item.status] || ClipboardCheck;
                  const terbaru = i === 0;
                  const fotos = fotoUntuk(asli);
                  return (
                    <li
                      key={`${item.waktu}-${i}`}
                      className="lk-rise relative flex gap-3 pb-5 last:pb-0"
                      style={{ ["--i" as string]: 3 + i }}
                    >
                      {i < timeline.length - 1 && (
                        <span className="lk-tl-line absolute bottom-0 left-[15.5px] top-9" data-latest={terbaru} aria-hidden />
                      )}
                      <span className="lk-tl-dot" data-latest={terbaru}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1 pt-[5px]">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className={`text-[14px] font-semibold ${terbaru ? "" : "text-[#40505f]"}`}>{item.label}</span>
                          <span className="shrink-0 text-[12.5px] tabular-nums text-[#8a97a6]">
                            {fmtTanggal(item.waktu)} · {fmtJam(item.waktu)}
                          </span>
                        </div>
                        {item.keterangan && (
                          <p className="lk-bubble mt-2 text-[13px] leading-relaxed" data-latest={terbaru}>{item.keterangan}</p>
                        )}
                        {fotos.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {fotos.slice(0, 4).map((f, n) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => bukaFoto(f.id)}
                                className="lk-thumb h-16 w-16 sm:h-[72px] sm:w-[72px]"
                                aria-label={`Lihat foto ${FOTO_LABEL[f.tipe] || "dokumentasi"}`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={f.url} alt="" loading="lazy" />
                                {n === 3 && fotos.length > 4 && (
                                  <span className="absolute inset-0 flex items-center justify-center bg-[#0b1f33]/60 text-[14px] font-semibold text-white">
                                    +{fotos.length - 4}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            {!done && !cancelled && survei}
          </div>

          {/* ---------- Samping ---------- */}
          <aside className="space-y-3 lg:sticky lg:top-[64px]">
            <section className="lk-panel lk-ticket lk-rise" style={{ ["--i" as string]: 2 }}>
              <div className="px-4 pb-4 pt-4 sm:px-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[16px] font-bold tracking-tight">{aduan.id}</span>
                  <span className="lk-accent-soft rounded-full px-2.5 py-1 text-[11.5px] font-semibold">{aduan.statusLabel}</span>
                </div>
                <div className="mt-1 text-[12.5px] text-[#8a97a6]">{fmtLengkap(aduan.waktuMasuk)}</div>
              </div>
              <div className="lk-ticket-cut" aria-hidden />
              <dl className="px-4 py-2.5 text-[13px] sm:px-5">
                {[
                  ["Pelapor", aduan.nama],
                  ["Jenis gangguan", aduan.jenis],
                  ["Unit penanganan", aduan.cabang],
                  ["Dilaporkan lewat", SUMBER_LABEL[aduan.sumber] || aduan.sumber],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-start justify-between gap-4 py-1.5">
                    <dt className="shrink-0 text-[#5b6b7d]">{label}</dt>
                    <dd className="text-right font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              {(aduan.wilayah || aduan.keterangan) && (
                <div className="space-y-3 border-t border-[rgba(11,31,51,0.07)] px-4 pb-4 pt-3.5 text-[13px] sm:px-5">
                  {aduan.wilayah && (
                    <div className="flex items-start gap-2.5 text-[13.5px] leading-relaxed">
                      <MapPin className="lk-accent mt-0.5 h-4 w-4 shrink-0" />
                      <span>{aduan.wilayah}</span>
                    </div>
                  )}
                  {aduan.keterangan && (
                    <div>
                      <div className="lk-eyebrow">Keluhan</div>
                      <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5b6b7d]">{aduan.keterangan}</p>
                    </div>
                  )}
                </div>
              )}
            </section>

            <div className="lk-rise flex items-start gap-3 px-2 text-[12.5px] leading-relaxed text-[#8a97a6]" style={{ ["--i" as string]: 4 }}>
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Halaman diperbarui otomatis tanpa perlu dimuat ulang. Data pribadi disamarkan dan halaman hanya bisa dibuka lewat link dari
                pesan konfirmasi aduan.
              </p>
            </div>
          </aside>
        </div>
      </main>

      {toast && (
        <div
          role="status"
          className="lk-toast fixed inset-x-4 bottom-[max(20px,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-sm items-center gap-3 rounded-2xl bg-[#0b1f33] px-4 py-3.5 text-[13.5px] font-medium text-white"
        >
          <span className="lk-live-dot shrink-0" />
          {toast}
        </div>
      )}

      {aktif && viewer !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Foto dokumentasi"
          className="lk-viewer fixed inset-0 z-50 flex flex-col bg-[#060d16]/95 backdrop-blur-sm"
          onClick={() => setViewer(null)}
          onTouchStart={(e) => (swipeX.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (swipeX.current === null) return;
            const dx = e.changedTouches[0].clientX - swipeX.current;
            swipeX.current = null;
            if (Math.abs(dx) > 48 && fotoTampil.length > 1) geser(dx < 0 ? 1 : -1);
          }}
        >
          <div
            className="flex items-center justify-between gap-3 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <div className="text-[14.5px] font-semibold">{FOTO_LABEL[aktif.tipe] || "Dokumentasi"}</div>
              <div className="text-[12px] tabular-nums text-white/60">{fmtLengkap(aktif.waktu)}</div>
            </div>
            <button
              type="button"
              onClick={() => setViewer(null)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={aktif.id}
              src={aktif.url}
              alt={aktif.caption || "Foto dokumentasi"}
              className="max-h-full max-w-full rounded-2xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
            {fotoTampil.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    geser(-1);
                  }}
                  className="absolute left-3 hidden h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:flex"
                  aria-label="Foto sebelumnya"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    geser(1);
                  }}
                  className="absolute right-3 hidden h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:flex"
                  aria-label="Foto berikutnya"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
          <div className="px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3 text-center" onClick={(e) => e.stopPropagation()}>
            {aktif.caption && <p className="mx-auto max-w-md text-[13px] leading-relaxed text-white/80">{aktif.caption}</p>}
            {fotoTampil.length > 1 && (
              <div className="mt-3 flex items-center justify-center gap-1.5" aria-label={`Foto ${viewer + 1} dari ${fotoTampil.length}`}>
                {fotoTampil.map((f, i) => (
                  <span key={f.id} className={`h-1.5 rounded-full transition-all ${i === viewer ? "w-5 bg-white" : "w-1.5 bg-white/35"}`} />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Angka naik bertahap ke nilai tujuan (langsung jika pengguna meminta gerak dikurangi). */
function useCountUp(target: number): number {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    const awal = from.current;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / 1100);
      const v = Math.round(awal + (target - awal) * (1 - Math.pow(1 - p, 3)));
      from.current = v;
      setValue(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}

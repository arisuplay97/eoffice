"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Maximize2, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { JENIS_GANGGUAN_LABELS, STATUS_LABELS } from "@/lib/constants";
import type { DashboardPayload, DashboardTicketRow } from "@/components/dashboard/types";

const ROWS_PER_PAGE = 6;
const PAGE_INTERVAL_MS = 12_000;

function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    const from = fromRef.current;
    if (from === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      fromRef.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 900);
      const eased = 1 - Math.pow(1 - k, 3);
      const current = Math.round(from + (value - from) * eased);
      fromRef.current = current;
      setShown(current);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <>
      {shown}
      {suffix}
    </>
  );
}

function TicketRow({ row, index, fresh }: { row: DashboardTicketRow; index: number; fresh: boolean }) {
  const tone =
    row.sla.statusClass === "late"
      ? "text-rose-500"
      : row.sla.statusClass === "warning"
      ? "text-amber-500"
      : "text-emerald-500";
  return (
    <li
      className={`tv-row relative flex min-h-0 flex-1 items-center gap-5 border-b border-line px-7 last:border-b-0 ${
        fresh ? "tv-row-fresh" : ""
      }`}
      style={{ animationDelay: `${index * 55}ms` }}
    >
      {row.sla.statusClass === "late" && <span className="tv-late absolute inset-y-3 left-0 w-[3px] rounded-r bg-rose-500" />}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-[15px] font-semibold text-fg 2xl:text-[17px]">{row.id}</span>
          <span className="truncate text-[13px] text-fg-3 2xl:text-[15px]">
            {row.cabangNama.replace(/^Cabang\s+/i, "")}
            {row.prioritas === "DARURAT" && <span className="ml-2 font-semibold text-rose-500">Darurat</span>}
          </span>
        </div>
        <div className="mt-1 truncate text-[16px] font-medium text-fg 2xl:text-[19px]">
          {JENIS_GANGGUAN_LABELS[row.jenisGangguan as keyof typeof JENIS_GANGGUAN_LABELS] || row.jenisLabel}
          <span className="font-normal text-fg-2"> · {row.namaPelanggan}</span>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className={`text-[15px] font-semibold tabular 2xl:text-[17px] ${tone}`}>{row.sla.statusLabel}</div>
        <div className="mt-1 text-[13px] text-fg-3 2xl:text-[15px]">
          {STATUS_LABELS[row.status as keyof typeof STATUS_LABELS] || row.statusLabel}
        </div>
      </div>
    </li>
  );
}

function Queue({
  title,
  rows,
  empty,
  page,
  freshIds,
}: {
  title: string;
  rows: DashboardTicketRow[];
  empty: string;
  page: number;
  freshIds: Set<string>;
}) {
  const pages = Math.max(1, Math.ceil(rows.length / ROWS_PER_PAGE));
  const current = page % pages;
  const visible = rows.slice(current * ROWS_PER_PAGE, (current + 1) * ROWS_PER_PAGE);
  return (
    <section className="tv-rise card flex min-h-0 flex-col overflow-hidden" style={{ animationDelay: "160ms" }}>
      <header className="relative flex shrink-0 items-baseline justify-between border-b border-line px-7 py-5">
        {pages > 1 && <span key={page} className="tv-timer absolute inset-x-0 -bottom-px h-px origin-left bg-primary" />}
        <h2 className="text-[17px] font-semibold text-fg 2xl:text-[20px]">{title}</h2>
        <span className="text-[14px] text-fg-3 tabular 2xl:text-[16px]">
          {rows.length} aduan{pages > 1 ? ` · halaman ${current + 1}/${pages}` : ""}
        </span>
      </header>
      {rows.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-7 text-[16px] text-fg-3 2xl:text-[18px]">{empty}</div>
      ) : (
        <ul key={current} className="flex min-h-0 flex-1 flex-col">
          {visible.map((row, i) => (
            <TicketRow key={row.id} row={row} index={i} fresh={freshIds.has(row.id)} />
          ))}
          {Array.from({ length: ROWS_PER_PAGE - visible.length }).map((_, i) => (
            <li key={`kosong-${i}`} className="flex-1" aria-hidden />
          ))}
        </ul>
      )}
    </section>
  );
}

export default function TvModePage() {
  const { theme, toggleTheme } = useTheme();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [page, setPage] = useState(0);
  const [offline, setOffline] = useState(false);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const seenRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await fetch("/api/dashboard?period=this_month", { cache: "no-store" });
        const json = await res.json();
        if (res.ok && json.ok) {
          const payload = json as DashboardPayload;
          const ids = [
            ...(payload.tables?.fokus || []),
            ...(payload.tables?.aduanBaru || []),
            ...(payload.tables?.aduanProses || []),
          ].map((r) => r.id);
          if (seenRef.current) {
            const seen = seenRef.current;
            setFreshIds(new Set(ids.filter((id) => !seen.has(id))));
          }
          seenRef.current = new Set(ids);
          setData(payload);
          setOffline(false);
        } else {
          setOffline(true);
        }
      } catch {
        setOffline(true);
      }
    };
    fetchData();
    const interval = setInterval(fetchData, 20_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setNow(new Date());
    const clock = setInterval(() => setNow(new Date()), 1000);
    const pager = setInterval(() => setPage((p) => p + 1), PAGE_INTERVAL_MS);
    return () => {
      clearInterval(clock);
      clearInterval(pager);
    };
  }, []);

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  };

  const fokus = data?.tables?.fokus || [];
  const baru = data?.tables?.aduanBaru || [];
  const proses = data?.tables?.aduanProses || [];
  const lewat = data?.cards?.lewatSla ?? 0;

  const stats: Array<{ label: string; value: number; tone?: string; suffix?: string }> = [
    { label: "Aduan baru", value: baru.length },
    { label: "Sedang ditangani", value: data?.cards?.aduanAktif ?? 0 },
    { label: "Lewat SLA 24 jam", value: lewat, tone: lewat > 0 ? "text-rose-500" : "" },
    { label: "Selesai bulan ini", value: data?.cards?.selesai ?? 0 },
    { label: "Respons tepat waktu", value: data?.cards?.responsAwal ?? 100, suffix: "%" },
  ];

  return (
    <div className="tv-root relative flex h-screen w-screen select-none flex-col gap-6 overflow-hidden bg-canvas px-8 py-7 text-fg 2xl:gap-7 2xl:px-10 2xl:py-8">
      <div className="tv-glow pointer-events-none absolute inset-x-0 top-0 h-[46vh]" aria-hidden />
      <header className="tv-rise relative flex shrink-0 items-center justify-between gap-6">
        <div className="flex min-w-0 items-center gap-4">
          <span className="flex h-16 shrink-0 items-center justify-center 2xl:h-[72px]">
            <Image src="/logo.png" alt="" width={50} height={72} className="h-full w-auto object-contain dark:hidden" priority />
            <Image src="/logo-white.png" alt="" width={47} height={72} className="hidden h-full w-auto object-contain dark:block" priority />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[20px] font-semibold leading-tight tracking-tight 2xl:text-[24px]">SIAGA TIARA</h1>
            <p className="truncate text-[13px] text-fg-3 2xl:text-[15px]">Pemantauan aduan · PERUMDAM Tirta Ardhia Rinjani</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-6">
          <div className="flex items-center gap-2 text-[13px] text-fg-3 2xl:text-[15px]">
            <span className="relative flex h-2 w-2">
              {!offline && <span className="tv-ping absolute inset-0 rounded-full bg-emerald-500" />}
              <span className={`relative h-2 w-2 rounded-full ${offline ? "bg-amber-500" : "bg-emerald-500"}`} />
            </span>
            {offline ? "Menyambung ulang" : "Langsung"}
          </div>
          <div className="text-right">
            <div className="font-mono text-[30px] font-semibold leading-none tracking-tight tabular 2xl:text-[36px]">
              {now ? (
                <>
                  {String(now.getHours()).padStart(2, "0")}
                  <span className="tv-colon">:</span>
                  {String(now.getMinutes()).padStart(2, "0")}
                </>
              ) : (
                "--:--"
              )}
            </div>
            <div className="mt-1.5 text-[13px] text-fg-3 2xl:text-[15px]">
              {now ? now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : ""}
            </div>
          </div>
          <div className="tv-controls flex items-center gap-1">
            <Link href="/dashboard" title="Kembali ke Dashboard" className="btn-ghost h-9 w-9 p-0 text-fg-3">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <button type="button" onClick={toggleTheme} title="Ubah tema" className="btn-ghost h-9 w-9 p-0 text-fg-3">
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button type="button" onClick={toggleFullScreen} title="Layar penuh" className="btn-ghost h-9 w-9 p-0 text-fg-3">
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <section
        className="tv-rise card relative grid shrink-0 grid-cols-5 divide-x divide-[color:var(--c-line)] overflow-hidden"
        style={{ animationDelay: "80ms" }}
      >
        <span className="tv-sheen pointer-events-none absolute inset-y-0 w-1/3" aria-hidden />
        {stats.map((s) => (
          <div key={s.label} className="relative px-7 py-6 2xl:py-7">
            <div className="text-[14px] text-fg-2 2xl:text-[16px]">{s.label}</div>
            <div className={`mt-2 text-[48px] font-semibold leading-none tracking-tight tabular 2xl:text-[60px] ${s.tone || "text-fg"}`}>
              <CountUp value={s.value} suffix={s.suffix} />
            </div>
          </div>
        ))}
      </section>

      <div className="relative grid min-h-0 flex-1 grid-cols-2 gap-6 2xl:gap-7">
        <Queue title="Perlu perhatian" rows={fokus} page={page} freshIds={freshIds} empty="Semua aduan masih dalam batas SLA 24 jam." />
        <Queue title="Antrean aduan aktif" rows={[...baru, ...proses]} page={page} freshIds={freshIds} empty="Belum ada aduan aktif." />
      </div>

      <style jsx global>{`
        .tv-controls {
          opacity: 0.35;
          transition: opacity 200ms;
        }
        .tv-controls:hover,
        .tv-controls:focus-within {
          opacity: 1;
        }
        .tv-glow {
          background: radial-gradient(60% 100% at 50% 0%, rgb(var(--c-primary) / 0.1), transparent 70%);
        }
        .tv-late {
          box-shadow: 0 0 12px rgba(244, 63, 94, 0.55);
        }
        .tv-timer {
          transform: scaleX(0);
        }
        .tv-sheen {
          left: -40%;
          background: linear-gradient(100deg, transparent, rgb(var(--c-primary) / 0.07), transparent);
          opacity: 0;
        }
        @media (prefers-reduced-motion: no-preference) {
          .tv-rise {
            animation: tv-rise 700ms cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          .tv-row {
            animation: tv-row 520ms cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          .tv-row-fresh::before {
            content: "";
            position: absolute;
            inset: 0;
            background: rgb(var(--c-primary) / 0.12);
            animation: tv-fresh 3.2s ease-out 400ms both;
            pointer-events: none;
          }
          .tv-ping {
            animation: tv-ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;
          }
          .tv-colon {
            animation: tv-colon 2s steps(1) infinite;
          }
          .tv-timer {
            animation: tv-timer ${PAGE_INTERVAL_MS}ms linear both;
          }
          .tv-glow {
            animation: tv-glow 14s ease-in-out infinite alternate;
          }
          .tv-sheen {
            animation: tv-sheen 9s ease-in-out infinite;
          }
          .tv-late {
            animation: tv-late 2.6s ease-in-out infinite;
          }
        }
        @keyframes tv-rise {
          from {
            opacity: 0;
            transform: translateY(14px);
          }
        }
        @keyframes tv-row {
          from {
            opacity: 0;
            transform: translateX(-14px);
          }
        }
        @keyframes tv-fresh {
          from {
            opacity: 1;
          }
          to {
            opacity: 0;
          }
        }
        @keyframes tv-ping {
          75%,
          100% {
            transform: scale(2.6);
            opacity: 0;
          }
        }
        @keyframes tv-colon {
          50% {
            opacity: 0.25;
          }
        }
        @keyframes tv-timer {
          to {
            transform: scaleX(1);
          }
        }
        @keyframes tv-glow {
          from {
            opacity: 0.55;
            transform: translateX(-6%);
          }
          to {
            opacity: 1;
            transform: translateX(6%);
          }
        }
        @keyframes tv-sheen {
          0%,
          70% {
            left: -40%;
            opacity: 0;
          }
          75% {
            opacity: 1;
          }
          100% {
            left: 110%;
            opacity: 0;
          }
        }
        @keyframes tv-late {
          50% {
            opacity: 0.45;
          }
        }
      `}</style>
    </div>
  );
}

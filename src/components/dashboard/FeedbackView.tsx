"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MessageSquareText, Star } from "lucide-react";
import { JENIS_GANGGUAN_LABELS, STATUS_LABELS } from "@/lib/constants";

interface FeedbackItem {
  id: string;
  namaPelanggan: string;
  jenisGangguan: string;
  status: string;
  cabangNama: string;
  rating: number;
  komentar: string;
  waktu: string | null;
}

interface Ringkasan {
  total: number;
  rataRata: number;
  distribusi: Array<{ bintang: number; jumlah: number }>;
  denganKomentar: number;
  tanpaKomentar: number;
  puas: number;
  kurang: number;
  totalAduan: number;
}

interface FeedbackViewProps {
  branches: Array<{ id: string; nama: string }>;
  onOpenTicket: (id: string) => void;
}

const RANGES = [
  { key: 7, label: "7H" },
  { key: 30, label: "30H" },
  { key: 90, label: "90H" },
  { key: 3650, label: "Semua" },
];

const label = (map: Record<string, string>, key: string) => map[key] || key;
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const pendek = (nama: string) => nama.replace(/^Cabang\s+/i, "");

function Stars({ value, size = "h-3.5 w-3.5" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} dari 5 bintang`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${size} ${n <= Math.round(value) ? "fill-amber-400 text-amber-400" : "fill-transparent text-fg-3/40"}`}
          strokeWidth={1.6}
        />
      ))}
    </span>
  );
}

export function FeedbackView({ branches, onOpenTicket }: FeedbackViewProps) {
  const [cabangId, setCabangId] = useState("Semua");
  const [hari, setHari] = useState(30);
  const [bintang, setBintang] = useState(0);
  const [hanyaKomentar, setHanyaKomentar] = useState(false);
  const [ringkasan, setRingkasan] = useState<Ringkasan | null>(null);
  const [perCabang, setPerCabang] = useState<Array<{ id: string; nama: string; jumlah: number; rataRata: number }>>([]);
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        cabangId,
        hari: String(hari),
        bintang: String(bintang),
        komentar: hanyaKomentar ? "1" : "0",
      });
      const res = await fetch(`/api/aduan/feedback?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Gagal memuat feedback.");
      setRingkasan(json.ringkasan);
      setPerCabang(json.perCabang || []);
      setItems(json.items || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat feedback.");
    } finally {
      setLoading(false);
    }
  }, [cabangId, hari, bintang, hanyaKomentar]);

  useEffect(() => {
    setLoading(true);
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const r = ringkasan;
  const stats = r
    ? [
        { label: "Total penilaian", value: String(r.total), note: `${pct(r.total, r.totalAduan)}% dari ${r.totalAduan} aduan` },
        { label: "Bintang 5", value: String(r.distribusi[0]?.jumlah || 0), note: `${pct(r.distribusi[0]?.jumlah || 0, r.total)}% penilaian` },
        { label: "Puas (4–5)", value: `${pct(r.puas, r.total)}%`, note: `${r.puas} penilaian` },
        { label: "Kurang (1–2)", value: String(r.kurang), note: `${pct(r.kurang, r.total)}% penilaian`, warn: r.kurang > 0 },
        { label: "Berkomentar", value: String(r.denganKomentar), note: `${r.tanpaKomentar} tanpa komentar` },
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <select
          value={cabangId}
          onChange={(e) => setCabangId(e.target.value)}
          className="h-9 min-w-[180px] rounded-lg border border-line bg-surface px-3 text-xs font-medium text-fg outline-none"
          aria-label="Cabang"
        >
          <option value="Semua">Semua cabang</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.nama}
            </option>
          ))}
        </select>
        <div className="flex items-center rounded-lg border border-line bg-surface p-0.5">
          {RANGES.map((x) => (
            <button
              key={x.key}
              type="button"
              onClick={() => setHari(x.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                hari === x.key ? "bg-solid text-solid-fg" : "text-fg-2 hover:text-fg"
              }`}
            >
              {x.label}
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-fg-3">{loading ? "Memuat…" : "Menurut tanggal penilaian"}</span>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
        <section className="card p-5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-3">Rata-rata nilai</div>
          <div className="mt-2 flex items-end gap-3">
            <span className="text-[44px] font-semibold leading-none tracking-tight text-fg tabular">
              {r && r.total ? r.rataRata.toFixed(2).replace(".", ",") : "–"}
            </span>
            <span className="pb-1.5 text-[13px] text-fg-3">dari 5</span>
          </div>
          <div className="mt-2">
            <Stars value={r?.rataRata || 0} size="h-4 w-4" />
          </div>
          <div className="mt-5 space-y-1">
            {(r?.distribusi || []).map((d) => {
              const aktif = bintang === d.bintang;
              return (
                <button
                  key={d.bintang}
                  type="button"
                  onClick={() => setBintang(aktif ? 0 : d.bintang)}
                  aria-pressed={aktif}
                  title={aktif ? "Tampilkan semua bintang" : `Hanya bintang ${d.bintang}`}
                  className={`flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors ${
                    aktif ? "bg-surface-2" : "hover:bg-surface-2"
                  }`}
                >
                  <span className="flex w-7 items-center gap-1 text-xs font-medium text-fg-2 tabular">
                    {d.bintang}
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  </span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <span
                      className={`block h-full rounded-full transition-[width] duration-500 ${d.bintang <= 2 ? "bg-rose-500" : "bg-amber-400"}`}
                      style={{ width: `${pct(d.jumlah, r?.total || 0)}%` }}
                    />
                  </span>
                  <span className="w-8 text-right text-xs font-semibold text-fg tabular">{d.jumlah}</span>
                  <span className="w-9 text-right text-[11px] text-fg-3 tabular">{pct(d.jumlah, r?.total || 0)}%</span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="space-y-4">
          <section className="card grid grid-cols-2 divide-x divide-y divide-[color:var(--c-line)] overflow-hidden sm:grid-cols-5 sm:divide-y-0">
            {stats.map((s) => (
              <div key={s.label} className="px-4 py-4">
                <div className="text-[11px] font-medium text-fg-3">{s.label}</div>
                <div className={`mt-1.5 text-[24px] font-semibold leading-none tracking-tight tabular ${s.warn ? "text-rose-500" : "text-fg"}`}>
                  {s.value}
                </div>
                <div className="mt-1.5 truncate text-[11px] text-fg-3">{s.note}</div>
              </div>
            ))}
          </section>

          <section className="card overflow-hidden">
            <header className="border-b border-line px-5 py-3.5">
              <h3 className="text-[13px] font-semibold text-fg">Nilai per cabang</h3>
            </header>
            {perCabang.length === 0 ? (
              <p className="px-5 py-6 text-[13px] text-fg-3">Belum ada penilaian pada rentang ini.</p>
            ) : (
              <ul className="grid gap-x-8 px-5 py-2 sm:grid-cols-2">
                {perCabang.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setCabangId(cabangId === c.id ? "Semua" : c.id)}
                      className="flex w-full items-center gap-3 border-b border-line py-2.5 text-left last:border-b-0 hover:text-fg"
                    >
                      <span className="min-w-0 flex-1 truncate text-[13px] text-fg-2">{pendek(c.nama)}</span>
                      <Stars value={c.rataRata} size="h-3 w-3" />
                      <span className="w-9 text-right text-[13px] font-semibold text-fg tabular">
                        {c.rataRata.toFixed(1).replace(".", ",")}
                      </span>
                      <span className="w-14 text-right text-[11px] text-fg-3 tabular">{c.jumlah} nilai</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section className="card overflow-hidden">
        <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5">
          <h3 className="text-[13px] font-semibold text-fg">Penilaian pelanggan</h3>
          <span className="text-xs text-fg-3 tabular">{items.length} ditampilkan</span>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {[0, 5, 4, 3, 2, 1].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setBintang(n)}
                className={`flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11.5px] font-medium transition-colors ${
                  bintang === n ? "border-transparent bg-solid text-solid-fg" : "border-line text-fg-2 hover:text-fg"
                }`}
              >
                {n === 0 ? "Semua" : n}
                {n > 0 && <Star className="h-3 w-3 fill-current" />}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setHanyaKomentar((v) => !v)}
              aria-pressed={hanyaKomentar}
              className={`flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11.5px] font-medium transition-colors ${
                hanyaKomentar ? "border-transparent bg-solid text-solid-fg" : "border-line text-fg-2 hover:text-fg"
              }`}
            >
              <MessageSquareText className="h-3 w-3" />
              Ada komentar
            </button>
          </div>
        </header>
        {items.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] text-fg-3">
            {loading ? "Memuat…" : "Tidak ada penilaian yang cocok dengan filter ini."}
          </p>
        ) : (
          <ul className="divide-y divide-[color:var(--c-line)]">
            {items.map((it) => (
              <li key={it.id}>
                <button
                  type="button"
                  onClick={() => onOpenTicket(it.id)}
                  className="flex w-full items-start gap-4 px-5 py-3.5 text-left transition-colors hover:bg-surface-2"
                >
                  <div className="w-[92px] shrink-0 pt-0.5">
                    <Stars value={it.rating} />
                    <div className="mt-1 text-[11px] text-fg-3 tabular">
                      {it.waktu
                        ? new Date(it.waktu).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
                        : "-"}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-[13px] leading-relaxed ${it.komentar ? "text-fg" : "italic text-fg-3"}`}>
                      {it.komentar || "Tanpa komentar"}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11.5px] text-fg-3">
                      <span className="font-mono text-fg-2">{it.id}</span>
                      <span>·</span>
                      <span>{it.namaPelanggan}</span>
                      <span>·</span>
                      <span>{label(JENIS_GANGGUAN_LABELS, it.jenisGangguan)}</span>
                      <span>·</span>
                      <span>{pendek(it.cabangNama)}</span>
                      <span>·</span>
                      <span>{label(STATUS_LABELS, it.status)}</span>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

type Tingkat = "baik" | "perhatian" | "putus" | "mati";
interface Baris {
  nama: string;
  tingkat: Tingkat;
  ringkas: string;
  rincian: { label: string; nilai: string; waktu?: string | null }[];
}

const GAYA: Record<Tingkat, { titik: string; teks: string; label: string }> = {
  baik: { titik: "bg-emerald-500", teks: "text-emerald-600 dark:text-emerald-400", label: "Normal" },
  perhatian: { titik: "bg-amber-500", teks: "text-amber-600 dark:text-amber-400", label: "Perlu dicek" },
  putus: { titik: "bg-rose-500", teks: "text-rose-600 dark:text-rose-400", label: "Bermasalah" },
  mati: { titik: "bg-fg-3/50", teks: "text-fg-3", label: "Tidak aktif" },
};

const waktu = (isoStr: string) =>
  new Date(isoStr).toLocaleString("id-ID", {
    timeZone: "Asia/Makassar",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }) + " WITA";

/** Tab Status Sambungan: hanya memeriksa saat dibuka, tanpa mengirim pesan uji. */
export function StatusSambungan() {
  const [baris, setBaris] = useState<Baris[] | null>(null);
  const [diperiksa, setDiperiksa] = useState<string | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState("");

  const muat = useCallback(async () => {
    setMemuat(true);
    setGalat("");
    try {
      const res = await fetch("/api/status-sambungan", { cache: "no-store" });
      const j = await res.json();
      if (!res.ok || !j.ok) throw new Error(j.error || "Gagal memuat status.");
      setBaris(j.baris);
      setDiperiksa(j.diperiksa);
    } catch (e: unknown) {
      setGalat(e instanceof Error ? e.message : "Gagal memuat status.");
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  return (
    <div className="card overflow-hidden">
      <div className="p-5 border-b border-line flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-fg">Status Sambungan</h3>
          <p className="text-xs text-fg-3 mt-1">
            Keadaan setiap sambungan sistem dari catatan yang sudah ada. Tidak ada pesan uji yang dikirim.
          </p>
        </div>
        <button type="button" onClick={() => void muat()} disabled={memuat} className="btn-outline h-8 px-3 text-[11.5px] whitespace-nowrap shrink-0 gap-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${memuat ? "animate-spin" : ""}`} />
          Periksa Ulang
        </button>
      </div>

      {galat && <div className="p-5 text-xs font-medium text-rose-500">{galat}</div>}

      {!baris && !galat && (
        <div className="p-5 space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-14 skeleton" />
          ))}
        </div>
      )}

      {baris && (
        <ul className="divide-y divide-line">
          {baris.map((b) => {
            const g = GAYA[b.tingkat];
            return (
              <li key={b.nama} className="p-5 grid grid-cols-1 sm:grid-cols-12 gap-x-4 gap-y-2">
                <div className="sm:col-span-5 flex items-start gap-3 min-w-0">
                  <span className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${g.titik}`} aria-hidden />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-semibold text-fg">{b.nama}</span>
                      <span className={`text-[11px] font-semibold ${g.teks}`}>{g.label}</span>
                    </div>
                    <p className="text-xs text-fg-2 mt-0.5 leading-snug">{b.ringkas}</p>
                  </div>
                </div>
                <dl className="sm:col-span-7 space-y-1 pl-[22px] sm:pl-0">
                  {b.rincian.map((r) => (
                    <div key={r.label} className="flex items-baseline justify-between gap-3 text-[11.5px]">
                      <dt className="text-fg-3">{r.label}</dt>
                      <dd className="text-fg-2 text-right tabular-nums">
                        {[r.waktu ? waktu(r.waktu) : "", r.nilai].filter(Boolean).join(" ") || "-"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            );
          })}
        </ul>
      )}

      {diperiksa && (
        <div className="px-5 py-3 border-t border-line text-[11px] text-fg-3">
          Diperiksa {waktu(diperiksa)}. Status token Instagram/Facebook memakai hasil pemeriksaan yang disimpan sampai 6 jam.
          Tanda Normal berarti catatan terakhir berhasil, bukan jaminan kiriman berikutnya berhasil.
        </div>
      )}
    </div>
  );
}

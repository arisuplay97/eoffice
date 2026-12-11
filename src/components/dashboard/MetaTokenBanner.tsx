"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";

interface Peringatan {
  tingkat: "bahaya" | "peringatan";
  pesan: string;
}

/** Peringatan sambungan Instagram/Facebook; dimuat terpisah setelah Dashboard tampil. */
export function MetaTokenBanner({ onBukaPengaturan }: { onBukaPengaturan: () => void }) {
  const [peringatan, setPeringatan] = useState<Peringatan[]>([]);
  const [ditutup, setDitutup] = useState(false);

  useEffect(() => {
    let batal = false;
    fetch("/api/meta/status-token")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!batal && j?.ok && Array.isArray(j.peringatan)) setPeringatan(j.peringatan);
      })
      .catch(() => {});
    return () => {
      batal = true;
    };
  }, []);

  if (ditutup || peringatan.length === 0) return null;
  const bahaya = peringatan.some((p) => p.tingkat === "bahaya");

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${
        bahaya
          ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300"
          : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
      }`}
    >
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 space-y-0.5">
        {peringatan.map((p) => (
          <p key={p.pesan} className="text-[12.5px] font-medium leading-snug">
            {p.pesan}
          </p>
        ))}
        <button
          type="button"
          onClick={onBukaPengaturan}
          className="text-[12px] font-semibold underline underline-offset-2"
        >
          Buka Pengaturan
        </button>
      </div>
      <button
        type="button"
        aria-label="Tutup peringatan"
        onClick={() => setDitutup(true)}
        className="shrink-0 opacity-70 hover:opacity-100"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

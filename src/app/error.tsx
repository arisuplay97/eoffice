"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-canvas text-fg flex items-center justify-center p-6">
      <div className="w-full max-w-md card p-7 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-base font-bold text-fg">Terjadi Kesalahan Sistem</h1>
          <p className="mt-1.5 text-xs text-fg-2 leading-relaxed">
            {error?.message || "Halaman gagal dimuat. Silakan coba muat ulang."}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={reset}
            className="h-10 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Muat Ulang
          </button>
          <Link
            href="/dashboard"
            className="h-10 px-4 rounded-xl bg-surface-2 hover:bg-surface-3 text-xs font-semibold text-fg flex items-center transition-colors"
          >
            Ke Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

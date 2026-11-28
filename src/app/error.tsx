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
    <div className="min-h-screen bg-[#0D0E11] text-[#F3F4F6] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg bg-[#17181D] border border-[#252730] p-6 text-center space-y-4">
        <div className="w-10 h-10 rounded-full bg-red-500/15 border border-red-500/25 text-red-400 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-semibold text-[#F3F4F6]">Terjadi Kesalahan Sistem</h1>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            {error?.message || "Halaman gagal dimuat. Silakan coba muat ulang."}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={reset}
            className="h-8 px-3.5 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Muat Ulang
          </button>
          <Link
            href="/dashboard"
            className="h-8 px-3.5 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-xs font-medium text-[#D1D5DB] flex items-center"
          >
            Ke Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

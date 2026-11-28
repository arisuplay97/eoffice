import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#0D0E11] text-[#F3F4F6] flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-lg bg-[#17181D] border border-[#252730] p-6 text-center space-y-3">
        <div className="font-mono text-3xl font-semibold text-[#6B7280]">404</div>
        <h1 className="text-sm font-semibold text-[#F3F4F6]">Halaman Tidak Ditemukan</h1>
        <p className="text-xs text-[#9CA3AF]">
          Alamat yang Anda tuju tidak tersedia di sistem SIAGA TIARA.
        </p>
        <div className="pt-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center h-8 px-4 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

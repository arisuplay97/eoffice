import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-canvas text-fg flex items-center justify-center p-6">
      <div className="w-full max-w-sm card p-7 text-center space-y-3">
        <div className="font-mono text-4xl font-bold text-fg-3">404</div>
        <h1 className="text-base font-bold text-fg">Halaman Tidak Ditemukan</h1>
        <p className="text-xs text-fg-2">
          Alamat yang Anda tuju tidak tersedia di sistem SIAGA TIARA.
        </p>
        <div className="pt-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center h-10 px-5 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-xs font-semibold transition-colors"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

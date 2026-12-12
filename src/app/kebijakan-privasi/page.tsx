export const metadata = {
  title: "Kebijakan Privasi — SIAGA TIARA",
  description: "Kebijakan privasi layanan pengaduan pelanggan PERUMDAM Tirta Ardhia Rinjani.",
};

const BAGIAN: { judul: string; isi: string[] }[] = [
  {
    judul: "Data yang kami terima",
    isi: [
      "Nama, nomor telepon, nomor sambungan pelanggan, dan alamat yang Anda sampaikan saat membuat aduan.",
      "Isi percakapan, foto, video, dan lokasi yang Anda kirimkan melalui WhatsApp, Instagram, Facebook Messenger, atau aplikasi Tiara Mobile.",
      "Pengenal akun dan nama profil yang diberikan platform pesan tersebut saat Anda menghubungi kami.",
    ],
  },
  {
    judul: "Untuk apa data dipakai",
    isi: [
      "Mencatat, meneruskan, dan menyelesaikan aduan Anda, termasuk menugaskan petugas ke lokasi.",
      "Menghubungi Anda mengenai perkembangan aduan dan meminta penilaian layanan.",
      "Menyusun laporan kinerja layanan internal. Data tidak dipakai untuk iklan.",
    ],
  },
  {
    judul: "Siapa yang dapat melihat data",
    isi: [
      "Hanya pegawai dan petugas PERUMDAM Tirta Ardhia Rinjani yang berwenang menangani aduan.",
      "Data tidak dijual dan tidak dibagikan kepada pihak lain, kecuali diwajibkan oleh peraturan perundang-undangan.",
      "Data diproses melalui penyedia layanan teknis (penyimpanan server dan platform pesan) sebatas yang diperlukan untuk menjalankan layanan ini.",
    ],
  },
  {
    judul: "Penyimpanan",
    isi: [
      "Data aduan disimpan selama diperlukan untuk pelayanan dan pelaporan.",
      "Percakapan dan foto lama dapat dihapus secara berkala sesuai pengaturan retensi yang ditetapkan pengelola.",
    ],
  },
  {
    judul: "Permintaan penghapusan data",
    isi: [
      "Anda dapat meminta data Anda diperlihatkan, diperbaiki, atau dihapus dengan menghubungi WhatsApp 0821-1400-5005 (+62 821-1400-5005), mengirim pesan ke akun resmi PERUMDAM Tirta Ardhia Rinjani di Instagram atau Facebook, atau datang ke kantor pelayanan.",
      "Sebutkan nama dan nomor telepon atau akun yang Anda pakai saat menghubungi kami. Permintaan diproses setelah identitas Anda dipastikan.",
    ],
  },
  {
    judul: "Perubahan kebijakan",
    isi: ["Kebijakan ini dapat diperbarui. Versi terbaru selalu tersedia di halaman ini."],
  },
];

export default function KebijakanPrivasiPage() {
  return (
    <div className="min-h-screen bg-canvas text-fg p-5 sm:p-8">
      <main className="mx-auto w-full max-w-2xl card p-6 sm:p-8 space-y-6">
        <header className="space-y-1">
          <h1 className="text-xl font-bold text-fg">Kebijakan Privasi</h1>
          <p className="text-sm text-fg-2">
            SIAGA TIARA — layanan pengaduan pelanggan PERUMDAM Tirta Ardhia Rinjani
          </p>
        </header>
        <p className="text-sm leading-relaxed text-fg-2">
          Halaman ini menjelaskan data apa yang kami terima saat Anda menghubungi layanan pengaduan kami, untuk
          apa data itu dipakai, dan bagaimana Anda dapat meminta penghapusannya.
        </p>
        {BAGIAN.map((b) => (
          <section key={b.judul} className="space-y-2">
            <h2 className="text-sm font-bold text-fg">{b.judul}</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-sm leading-relaxed text-fg-2">
              {b.isi.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </div>
  );
}

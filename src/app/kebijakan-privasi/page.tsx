import Image from "next/image";
import type { ReactNode } from "react";
import { CalendarDays, ChevronDown, Info, MapPin, MessageCircle, Megaphone, ShieldCheck, Trash2, Wrench } from "lucide-react";
import { display } from "@/lib/font-display";
import DaftarIsi from "./daftar-isi";
import "./privasi.css";

export const metadata = {
  title: "Kebijakan Privasi — SIAGA TIARA",
  description:
    "Data apa yang dicatat layanan pengaduan PERUMDAM Tirta Ardhia Rinjani, untuk apa dipakai, siapa yang melihatnya, dan cara meminta penghapusannya.",
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#072541" };

const BERLAKU = "12 Desember 2026";
const WA_TAMPIL = "0821-1400-5005";
const WA_LINK = "https://wa.me/6282114005005";

const RINGKAS = [
  { ikon: Wrench, judul: "Dipakai untuk menangani aduan", isi: "Data Anda dipakai agar petugas dapat menemukan lokasi, memperbaiki gangguan, dan mengabari hasilnya." },
  { ikon: Megaphone, judul: "Tidak dijual, tidak untuk iklan", isi: "Kami tidak menjual data pelanggan dan tidak memakainya untuk promosi pihak mana pun." },
  { ikon: MapPin, judul: "Lokasi hanya satu titik", isi: "Yang kami simpan adalah titik yang Anda bagikan saat melapor. Pergerakan Anda tidak diikuti." },
  { ikon: Trash2, judul: "Bisa diminta dihapus", isi: "Anda berhak melihat, memperbaiki, atau meminta penghapusan data lewat WhatsApp resmi kami." },
];

const DATA = [
  { jenis: "Identitas dan kontak", isi: "Nama, nomor telepon, dan nomor sambungan pelanggan.", asal: "Anda sampaikan saat melapor" },
  { jenis: "Lokasi gangguan", isi: "Alamat, desa atau wilayah, serta titik peta bila Anda membagikan lokasi.", asal: "Anda sampaikan atau bagikan di chat" },
  { jenis: "Isi laporan", isi: "Uraian gangguan beserta foto atau video yang Anda kirim.", asal: "Anda kirim di chat atau aplikasi" },
  { jenis: "Percakapan", isi: "Pesan antara Anda dan petugas di WhatsApp, Instagram, Facebook Messenger, dan Tiara Mobile.", asal: "Tercatat saat Anda menghubungi kami" },
  { jenis: "Akun platform", isi: "Nama profil dan nomor pengenal akun yang diberikan platform pesan, agar balasan sampai ke orang yang tepat.", asal: "Diberikan WhatsApp, Instagram, atau Facebook" },
  { jenis: "Penilaian layanan", isi: "Jumlah bintang dan komentar yang Anda berikan setelah aduan selesai.", asal: "Anda isi secara sukarela" },
];

const BAB: { id: string; judul: string; isi: ReactNode }[] = [
  {
    id: "ruang-lingkup",
    judul: "Ruang lingkup",
    isi: (
      <>
        <p>
          Kebijakan ini berlaku untuk <strong>SIAGA TIARA</strong>, layanan pengaduan pelanggan PERUMDAM Tirta Ardhia Rinjani. Layanan ini
          menerima laporan gangguan air melalui WhatsApp, Instagram, Facebook Messenger, aplikasi Tiara Mobile, dan petugas call center.
        </p>
        <p>
          Dengan menghubungi kami melalui salah satu saluran tersebut, data yang Anda sampaikan dicatat dan ditangani seperti dijelaskan di
          halaman ini.
        </p>
      </>
    ),
  },
  {
    id: "data",
    judul: "Data yang kami catat",
    isi: (
      <>
        <p>Kami hanya mencatat data yang diperlukan untuk menangani aduan Anda.</p>
        <dl className="pv-tabel">
          <div className="pv-baris pv-kepala">
            <dt>Jenis data</dt>
            <dd>Isinya</dd>
            <dd className="pv-asal">Asalnya</dd>
          </div>
          {DATA.map((d) => (
            <div className="pv-baris" key={d.jenis}>
              <dt>{d.jenis}</dt>
              <dd>{d.isi}</dd>
              <dd className="pv-asal">{d.asal}</dd>
            </div>
          ))}
        </dl>
        <div className="pv-catatan">
          <Info size={18} />
          <span>
            Petugas kami tidak pernah meminta kata sandi, PIN, kode OTP, atau nomor kartu dan rekening Anda. Bila ada yang memintanya atas
            nama PERUMDAM, abaikan dan laporkan kepada kami.
          </span>
        </div>
      </>
    ),
  },
  {
    id: "penggunaan",
    judul: "Untuk apa data dipakai",
    isi: (
      <ul className="pv-list">
        <li>Mencatat aduan dan meneruskannya ke cabang yang berwenang di wilayah Anda.</li>
        <li>Menugaskan petugas lapangan dan menunjukkan lokasi gangguan kepada mereka.</li>
        <li>Mengabari Anda tentang perkembangan aduan dan menyediakan tautan untuk memantaunya.</li>
        <li>Meminta penilaian Anda setelah aduan selesai.</li>
        <li>Menyusun laporan kinerja pelayanan untuk keperluan internal PERUMDAM, seperti jumlah aduan dan kecepatan penanganan.</li>
      </ul>
    ),
  },
  {
    id: "akses",
    judul: "Siapa yang dapat melihat data",
    isi: (
      <>
        <p>Data aduan hanya dapat dibuka oleh pegawai PERUMDAM yang memiliki akun dan tugas terkait:</p>
        <ul className="pv-list">
          <li>
            <strong>Petugas call center</strong>, yang menerima dan mencatat laporan Anda.
          </li>
          <li>
            <strong>Admin cabang</strong>, sebatas aduan di wilayah cabangnya.
          </li>
          <li>
            <strong>Petugas lapangan</strong>, sebatas aduan yang ditugaskan kepadanya, termasuk nama, alamat, dan nomor telepon Anda agar
            dapat menghubungi Anda di lokasi.
          </li>
        </ul>
        <p>
          Kami tidak menjual atau menyewakan data pelanggan, dan tidak membagikannya kepada pihak di luar PERUMDAM kecuali diwajibkan oleh
          peraturan perundang-undangan.
        </p>
      </>
    ),
  },
  {
    id: "pihak-teknis",
    judul: "Penyedia layanan teknis",
    isi: (
      <>
        <p>Layanan ini berjalan di atas layanan pihak lain. Mereka memproses data atas nama kami, sebatas yang diperlukan:</p>
        <ul className="pv-list">
          <li>
            <strong>Meta Platforms</strong> (WhatsApp, Instagram, Facebook Messenger). Pesan yang Anda kirim melewati platform mereka dan
            juga tunduk pada kebijakan privasi masing-masing platform.
          </li>
          <li>
            <strong>Penyedia server dan penyimpanan awan</strong>, tempat aplikasi, basis data, dan berkas foto disimpan.
          </li>
          <li>
            <strong>Layanan asisten otomatis</strong>, yang dapat membantu menyusun jawaban awal atas pesan WhatsApp sebelum petugas kami
            melanjutkan.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "penyimpanan",
    judul: "Berapa lama data disimpan",
    isi: (
      <ul className="pv-list">
        <li>
          <strong>Catatan aduan</strong> disimpan sebagai arsip pelayanan selama diperlukan untuk penanganan, pelaporan, dan kewajiban
          administrasi PERUMDAM.
        </li>
        <li>
          <strong>Percakapan dan foto lama</strong> dapat dihapus secara berkala oleh sistem. Percakapan pada aduan yang masih ditangani
          tidak ikut dihapus.
        </li>
        <li>Menghapus pesan di WhatsApp, Instagram, atau Facebook Anda tidak otomatis menghapus catatan aduan di sistem kami.</li>
      </ul>
    ),
  },
  {
    id: "keamanan",
    judul: "Cara kami menjaga data",
    isi: (
      <>
        <ul className="pv-list">
          <li>Setiap pegawai masuk dengan akun sendiri, dan hanya melihat data sesuai peran serta cabangnya.</li>
          <li>Seluruh sambungan ke layanan ini terenkripsi (HTTPS).</li>
          <li>Tautan pantau aduan memuat kunci unik, sehingga hanya dapat dibuka oleh orang yang menerima tautannya.</li>
        </ul>
        <p>
          Halaman publik layanan ini tidak memasang pelacak iklan. Cookie hanya dipakai untuk menjaga sesi masuk pegawai.
        </p>
      </>
    ),
  },
  {
    id: "hak",
    judul: "Hak Anda dan penghapusan data",
    isi: (
      <>
        <p>
          Sesuai Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi, Anda berhak meminta salinan data, memperbaiki data yang
          keliru, dan meminta data Anda dihapus.
        </p>
        <ul className="pv-list">
          <li>Kirim permintaan ke WhatsApp resmi kami, atau datang ke kantor pelayanan PERUMDAM Tirta Ardhia Rinjani.</li>
          <li>Sebutkan nama serta nomor telepon atau akun yang Anda pakai saat melapor, agar kami dapat memastikan data itu milik Anda.</li>
          <li>Data yang wajib kami simpan menurut peraturan dapat tetap disimpan, dan itu akan kami sampaikan kepada Anda.</li>
        </ul>
        <div className="pv-kontak">
          <div>
            <h3 className="pv-display">Ada pertanyaan atau permintaan soal data Anda?</h3>
            <p>Hubungi layanan pelanggan PERUMDAM Tirta Ardhia Rinjani melalui WhatsApp resmi.</p>
          </div>
          <a className="pv-wa" href={WA_LINK} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={20} />
            WhatsApp {WA_TAMPIL}
          </a>
        </div>
      </>
    ),
  },
  {
    id: "perubahan",
    judul: "Perubahan kebijakan",
    isi: (
      <p>
        Kebijakan ini dapat kami perbarui bila layanan atau peraturan berubah. Tanggal berlaku di bagian atas halaman menunjukkan versi yang
        sedang Anda baca, dan versi terbaru selalu tersedia di alamat ini.
      </p>
    ),
  },
];

const TOC = BAB.map(({ id, judul }) => ({ id, judul }));

export default function KebijakanPrivasiPage() {
  return (
    <div className={`${display.variable} pv-root`}>
      <header className="pv-top">
        <div className="pv-wrap pv-top-in">
          <div className="pv-brand">
            <Image src="/logo.png" alt="Logo PERUMDAM Tirta Ardhia Rinjani" width={34} height={34} className="h-[34px] w-[34px] shrink-0 object-contain" />
            <div className="min-w-0">
              <b className="pv-display">SIAGA TIARA</b>
              <small className="truncate">PERUMDAM Tirta Ardhia Rinjani</small>
            </div>
          </div>
          <span className="pv-top-tag">Kebijakan Privasi</span>
        </div>
      </header>

      <section className="pv-hero">
        <Image src="/logo-white.png" alt="" width={380} height={380} className="pv-mark object-contain" aria-hidden />
        <div className="pv-wrap pv-hero-in">
          <div className="pv-eyebrow">Pusat Privasi</div>
          <h1 className="pv-display">Kebijakan Privasi</h1>
          <p>
            Saat Anda melaporkan gangguan air, kami mencatat beberapa data agar petugas dapat datang ke lokasi yang benar. Halaman ini
            menjelaskan data apa saja itu, siapa yang melihatnya, dan cara meminta penghapusannya.
          </p>
          <div className="pv-meta">
            <span>
              <CalendarDays size={15} />
              Berlaku sejak {BERLAKU}
            </span>
            <span>
              <ShieldCheck size={15} />
              Layanan pengaduan pelanggan
            </span>
          </div>
        </div>
        <svg className="pv-wave" viewBox="0 0 1440 64" preserveAspectRatio="none" aria-hidden>
          <path d="M0 34c180 26 360 26 540 6s360-36 540-14 240 30 360 22v16H0z" fill="#f4f6f9" />
        </svg>
      </section>

      <div className="pv-wrap">
        <section className="pv-ringkas" aria-label="Ringkasan">
          {RINGKAS.map((r) => (
            <div className="pv-kartu" key={r.judul}>
              <span className="pv-ikon">
                <r.ikon size={20} />
              </span>
              <h3 className="pv-display">{r.judul}</h3>
              <p>{r.isi}</p>
            </div>
          ))}
        </section>

        <div className="pv-isi">
          <aside className="pv-samping">
            <DaftarIsi items={TOC} />
          </aside>

          <main>
            <details className="pv-toc-m mb-8">
              <summary>
                Daftar isi
                <ChevronDown size={18} />
              </summary>
              <DaftarIsi items={TOC} />
            </details>

            {BAB.map((b, n) => (
              <section className="pv-bab" id={b.id} key={b.id}>
                <div className="pv-bab-no">{String(n + 1).padStart(2, "0")}</div>
                <h2 className="pv-display">{b.judul}</h2>
                {b.isi}
              </section>
            ))}
          </main>
        </div>
      </div>

      <footer className="pv-kaki">
        <div className="pv-wrap pv-kaki-in">
          <span>© 2026 PERUMDAM Tirta Ardhia Rinjani</span>
          <span>SIAGA TIARA — Layanan Pengaduan Pelanggan</span>
        </div>
      </footer>
    </div>
  );
}

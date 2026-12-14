/** Isi menu Info Layanan; dipakai bot WhatsApp dan menu Instagram/Facebook. */
export const INFO_LAYANAN_PAGES: Record<string, { title: string; body: string; showAdminBtn?: boolean }> = {
  PAY_SAMBUNGAN_BARU: {
    title: "Sambungan Baru",
    body: "🏠 *INFO SAMBUNGAN BARU*\nPersyaratan:\n1. Fotokopi KTP & KK\n2. Materai Rp10.000 (2 lembar)\n3. Denah lokasi rumah\n\nPendaftaran dapat dilakukan di kantor cabang PERUMDAM Tirta Ardhia Rinjani terdekat pada hari kerja 08.00–16.00 WITA.",
  },
  PAY_CARA_BAYAR: {
    title: "Cara Bayar Tagihan",
    body: "💳 *CARA BAYAR TAGIHAN AIR*\nPembayaran dapat dilakukan melalui:\n• Loket Kantor Cabang PERUMDAM TIARA\n• Bank NTB Syariah, BRI, BNI, Mandiri\n• Indomaret / Alfamart\n• Aplikasi e-Wallet (Dana, GoPay, OVO, ShopeePay, Tokopedia)\n\nBayar sebelum tanggal 20 setiap bulan untuk menghindari denda.",
  },
  PAY_KENDALA_BAYAR: {
    title: "Kendala Pembayaran",
    body: "⚠️ *KENDALA PEMBAYARAN*\nJika pembayaran sudah terpotong namun status belum terupdate:\n1. Simpan bukti transaksi/struk\n2. Siapkan Nomor Pelanggan\n3. Tekan tombol *Hubungi Admin* di bawah untuk dibantu verifikasi petugas.",
    showAdminBtn: true,
  },
  PAY_AIR_TANGKI: {
    title: "Layanan Air Tangki",
    body: "🚛 *LAYANAN AIR TANGKI PERUMDAM TIARA*\nMelayani pengiriman air bersih 4.000–5.000 liter untuk kategori Sosial & Niaga.\nSilakan hubungi kantor cabang terdekat atau admin layanan untuk jadwal pengiriman & tarif jarak.",
  },
  PAY_BALIK_NAMA: {
    title: "Balik Nama",
    body: "📝 *LAYANAN BALIK NAMA PELANGGAN*\nBiaya administrasi: *Rp55.500*\nSyarat: Fotokopi KTP pemilik baru, bukti kepemilikan/surat keterangan, serta melunasi tunggakan rekening terakhir.",
  },
  PAY_PINDAH_METER: {
    title: "Pindah Meter",
    body: "🔧 *LAYANAN PINDAH LETAK METER*\nPermohonan pemindahan posisi meter air dalam satu persil dapat diajukan di kantor cabang setempat dengan membawa identitas & nomor pelanggan.",
  },
  PAY_SAMBUNG_KEMBALI: {
    title: "Sambung Kembali",
    body: "💧 *LAYANAN SAMBUNG KEMBALI*\nBiaya penyambungan kembali mulai dari *Rp50.000* ditambah pelunasan tunggakan rekening (jika ada). Ajukan di kantor cabang terdekat.",
  },
  PAY_SAMBUNG_PINDAH: {
    title: "Sambungan Pindah",
    body: "📍 *SAMBUNGAN PINDAH ALAMAT*\nUntuk pemindahan sambungan antar lokasi, silakan berkonsultasi langsung di loket pelayanan cabang PERUMDAM TIARA.",
  },
};

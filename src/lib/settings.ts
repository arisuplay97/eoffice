import { prisma } from "@/lib/prisma";
import { getWitaClockParts } from "@/lib/phone";

/**
 * Authoritative SIAGA TIARA V12.13 Runtime Settings
 * Menggabungkan default dari Code.gs + ZZ_Final_Dashboard_Settings_Overrides.gs
 * dan memperbaiki bug whitelist SLA_RESPONS_HOURS.
 */
export const DEFAULT_RUNTIME_SETTINGS: Record<string, { value: string; description: string }> = {
  SLA_RESPONS_HOURS: {
    value: "24",
    description: "Target SLA respons awal universal semua prioritas (jam)",
  },
  SLA_RESPONS_JAM: {
    value: "24",
    description: "Alias target SLA respons awal (jam)",
  },
  NOTIF_ADUAN_PETUGAS_ENABLED: {
    value: "YA",
    description: "Kirim notifikasi WhatsApp otomatis ke petugas & pelanggan saat aduan baru masuk",
  },
  NOTIF_STATUS_PELANGGAN_ENABLED: {
    value: "YA",
    description: "Kirim notifikasi WhatsApp otomatis ke pelanggan saat status aduan berubah",
  },
  STATUS_NOTIF_WINDOW_HOURS: {
    value: "24",
    description: "Batas jendela layanan WhatsApp bebas biaya (jam)",
  },
  WHATSAPP_USE_INTERACTIVE_MENU: {
    value: "YA",
    description: "Gunakan interactive list & reply button pada WhatsApp Bot",
  },
  PETUGAS_CONFIRM_AFTER_PHOTO: {
    value: "TIDAK",
    description: "Konfirmasi Ya/Tidak setelah petugas kirim foto via WA (V12.5 default TIDAK)",
  },
  BUSINESS_HOURS_ENABLED: {
    value: "YA",
    description: "Aktifkan pembatasan pembuatan aduan baru WA/Mobile di luar jam kerja",
  },
  BUSINESS_HOURS_START: {
    value: "08:00",
    description: "Jam mulai layanan penerimaan aduan (WITA)",
  },
  BUSINESS_HOURS_END: {
    value: "16:00",
    description: "Jam selesai layanan penerimaan aduan (WITA)",
  },
  BUSINESS_HOURS_DAYS: {
    value: "1,2,3,4,5",
    description: "Hari operasional ISO (1=Senin .. 7=Minggu)",
  },
  BUSINESS_HOURS_TIMEZONE: {
    value: "Asia/Makassar",
    description: "Zona waktu operasional PDAM",
  },
  CHAT_SLA_RESPONS_MENIT: {
    value: "15",
    description: "Target waktu balasan admin untuk chat pelanggan (menit)",
  },
  CHAT_HAPUS_OTOMATIS_HARI: {
    value: "0",
    description: "Hapus otomatis isi Chat Pelanggan yang lebih tua dari sekian hari (0 = mati)",
  },
  FOTO_TIKET_HAPUS_OTOMATIS_HARI: {
    value: "0",
    description: "Hapus otomatis foto tiket Selesai/Batal yang lebih tua dari sekian hari (0 = mati)",
  },
  RATE_LIMIT_ENABLED: {
    value: "YA",
    description: "Aktifkan anti-spam rate limit pelanggan WhatsApp",
  },
  RATE_LIMIT_PER_MINUTE: {
    value: "10",
    description: "Maksimum pesan bot per menit per pelanggan",
  },
  RATE_LIMIT_CUSTOMER_DAILY: {
    value: "15",
    description: "Maksimum balasan bot per hari per pelanggan (V12.2 default 15)",
  },
  RATE_LIMIT_BLOCK_MINUTES: {
    value: "3",
    description: "Durasi blokir sementara saat spam (menit)",
  },
  PENGUMUMAN_REPEAT_HOURS: {
    value: "6",
    description: "Jeda pengulangan broadcast pengumuman layanan ke nomor yang sama (jam)",
  },
  MEDSOS_KATA_KUNCI: {
    value: "PDAM Loteng, PDAM Lombok Tengah, Tirta Ardhia Rinjani",
    description: "Kata kunci berita untuk Medsos Center (pisahkan dengan koma)",
  },
  MEDSOS_NAMA_DIREKSI: {
    value: "Bambang Supratomo",
    description: "Nama Direksi yang beritanya dipantau di Medsos Center (pisahkan dengan koma)",
  },
  MEDSOS_BERITA_ENABLED: { value: "YA", description: "Medsos Center: ambil berita daring dari Google Berita" },
  MEDSOS_KOMENTAR_ENABLED: { value: "YA", description: "Medsos Center: ambil komentar di postingan Instagram/Facebook PDAM" },
  MEDSOS_TAG_ENABLED: { value: "YA", description: "Medsos Center: ambil postingan yang men-tag akun PDAM" },
  // Kosong berarti mengikuti dua tombol gabungan di atas (pengaturan lama).
  MEDSOS_IG_KOMENTAR_ENABLED: { value: "", description: "Medsos Center: ambil komentar di postingan Instagram PDAM" },
  MEDSOS_FB_KOMENTAR_ENABLED: { value: "", description: "Medsos Center: ambil komentar di postingan Halaman Facebook PDAM" },
  MEDSOS_IG_TAG_ENABLED: { value: "", description: "Medsos Center: ambil postingan Instagram yang men-tag akun PDAM" },
  MEDSOS_FB_TAG_ENABLED: { value: "", description: "Medsos Center: ambil postingan Facebook yang men-tag Halaman PDAM" },
  MEDSOS_AI_ENABLED: { value: "YA", description: "Medsos Center: label sentimen, draf balasan, dan ringkasan oleh AI" },
  META_PENGUMUMAN_ENABLED: {
    value: "YA",
    description: "Balas otomatis Pengumuman Layanan aktif di Instagram/Facebook",
  },
  META_MENU_OTOMATIS: {
    value: "TIDAK",
    description: "Sapaan dan menu layanan (aduan, progres, tagihan, info) muncul otomatis di chat pertama Instagram/Facebook",
  },
  META_CEK_NOPEL_ADUAN: {
    value: "YA",
    description: "Cocokkan Nomor ID Pelanggan aduan Instagram/Facebook ke data tagihan",
  },
  META_IG_AUTO_KOMENTAR: {
    value: "TIDAK",
    description: "Balas otomatis komentar Instagram kategori air mati / tidak mengalir / tekanan kecil untuk mengarahkan ke DM",
  },
  PENGUMUMAN_AUTO_NONAKTIF_EXPIRED: {
    value: "YA",
    description: "Otomatis nonaktifkan pengumuman layanan yang sudah lewat masa berlaku",
  },
  DASHBOARD_PAGE_SIZE: {
    value: "8",
    description: "Jumlah baris per halaman tabel dashboard",
  },
  DASHBOARD_DEFAULT_PERIOD: {
    value: "BULAN_INI",
    description: "Periode default dashboard (HARI_INI, BULAN_INI, SEMUA)",
  },
  DASHBOARD_STICKY_NEW_ADUAN: {
    value: "YA",
    description: "Tampilkan popup notifikasi aduan baru secara otomatis",
  },
  MOBILE_SUBMIT_MAX_PER_PHONE: {
    value: "3",
    description: "Maksimum submit aduan Mobile App per nomor HP dalam 6 jam",
  },
  MOBILE_SUBMIT_MAX_GLOBAL_PER_HOUR: {
    value: "60",
    description: "Maksimum submit aduan Mobile App global per jam",
  },
  MOBILE_LOOKUP_MAX_FAIL_PER_HOUR: {
    value: "300",
    description: "Maksimum lookup gagal trackAduan/registerDevice per jam",
  },
  MOBILE_BILLING_MAX_PER_HOUR: {
    value: "600",
    description: "Maksimum cekTagihan Mobile App global per jam",
  },
};

// In-memory short TTL cache (30s) to avoid hitting SystemSetting table on every request
let settingsCache: { map: Record<string, string>; expiresAt: number } | null = null;

export function invalidateSettingsCache() {
  settingsCache = null;
}

export async function getAllRuntimeSettings(): Promise<Record<string, string>> {
  const now = Date.now();
  if (settingsCache && settingsCache.expiresAt > now) {
    return settingsCache.map;
  }

  const merged: Record<string, string> = {};
  for (const [key, def] of Object.entries(DEFAULT_RUNTIME_SETTINGS)) {
    merged[key] = def.value;
  }

  try {
    const rows = await prisma.systemSetting.findMany();
    for (const row of rows) {
      if (row.key && row.value !== undefined && row.value !== null) {
        merged[row.key] = String(row.value);
      }
    }
    // Keep SLA_RESPONS_HOURS and legacy SLA_RESPONS_JAM in sync
    const slaRow = rows.find((r) => r.key === "SLA_RESPONS_HOURS") || rows.find((r) => r.key === "SLA_RESPONS_JAM");
    if (slaRow) {
      merged.SLA_RESPONS_HOURS = slaRow.value;
      merged.SLA_RESPONS_JAM = slaRow.value;
    }
    // Also map legacy JAM_KERJA_START / JAM_KERJA_END if present
    const legacyStart = rows.find((r) => r.key === "JAM_KERJA_START");
    const legacyEnd = rows.find((r) => r.key === "JAM_KERJA_END");
    if (legacyStart && !rows.some((r) => r.key === "BUSINESS_HOURS_START")) {
      merged.BUSINESS_HOURS_START = legacyStart.value;
    }
    if (legacyEnd && !rows.some((r) => r.key === "BUSINESS_HOURS_END")) {
      merged.BUSINESS_HOURS_END = legacyEnd.value;
    }
  } catch (err) {
    console.warn("[settings] fallback to defaults:", err);
  }

  settingsCache = { map: merged, expiresAt: now + 30_000 };
  return merged;
}

export async function getRuntimeSetting(key: string, fallback?: string): Promise<string> {
  const all = await getAllRuntimeSettings();
  return all[key] ?? fallback ?? DEFAULT_RUNTIME_SETTINGS[key]?.value ?? "";
}

export async function getRuntimeSettingNumber(key: string, fallback: number): Promise<number> {
  const val = Number(await getRuntimeSetting(key, String(fallback)));
  return Number.isFinite(val) && val >= 0 ? val : fallback;
}

export async function getRuntimeSettingBool(key: string, fallback = true): Promise<boolean> {
  const val = (await getRuntimeSetting(key, fallback ? "YA" : "TIDAK")).trim().toUpperCase();
  if (["TIDAK", "FALSE", "0", "NO", "OFF"].includes(val)) return false;
  if (["YA", "TRUE", "1", "YES", "ON"].includes(val)) return true;
  return fallback;
}

export async function getSlaResponseHours(): Promise<number> {
  const n = await getRuntimeSettingNumber("SLA_RESPONS_HOURS", 24);
  return n > 0 ? n : 24;
}

export async function upsertRuntimeSetting(key: string, value: string, description?: string) {
  const desc = description ?? DEFAULT_RUNTIME_SETTINGS[key]?.description ?? undefined;
  await prisma.systemSetting.upsert({
    where: { key },
    update: { value, ...(desc ? { description: desc } : {}) },
    create: { key, value, description: desc },
  });
  // Keep legacy alias synced
  if (key === "SLA_RESPONS_HOURS") {
    await prisma.systemSetting.upsert({
      where: { key: "SLA_RESPONS_JAM" },
      update: { value },
      create: { key: "SLA_RESPONS_JAM", value, description: DEFAULT_RUNTIME_SETTINGS.SLA_RESPONS_JAM.description },
    });
  } else if (key === "SLA_RESPONS_JAM") {
    await prisma.systemSetting.upsert({
      where: { key: "SLA_RESPONS_HOURS" },
      update: { value },
      create: { key: "SLA_RESPONS_HOURS", value, description: DEFAULT_RUNTIME_SETTINGS.SLA_RESPONS_HOURS.description },
    });
  }
  invalidateSettingsCache();
}

function parseHHMM(s: string, fallbackMinutes: number): number {
  const m = String(s || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackMinutes;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return fallbackMinutes;
  }
  return h * 60 + min;
}

export async function checkBusinessHours(now = new Date()): Promise<{
  allowed: boolean;
  enabled: boolean;
  start: string;
  end: string;
  days: number[];
  timezone: string;
  message: string;
}> {
  const settings = await getAllRuntimeSettings();
  const enabled = !["TIDAK", "FALSE", "0", "OFF"].includes(
    (settings.BUSINESS_HOURS_ENABLED || "YA").toUpperCase()
  );
  const start = settings.BUSINESS_HOURS_START || "08:00";
  const end = settings.BUSINESS_HOURS_END || "16:00";
  const timezone = settings.BUSINESS_HOURS_TIMEZONE || "Asia/Makassar";
  const days = (settings.BUSINESS_HOURS_DAYS || "1,2,3,4,5")
    .split(",")
    .map((d) => Number(d.trim()))
    .filter((d) => d >= 1 && d <= 7);

  if (!enabled) {
    return { allowed: true, enabled: false, start, end, days, timezone, message: "" };
  }

  const clock = getWitaClockParts(now, timezone);
  const startMin = parseHHMM(start, 8 * 60);
  const endMin = parseHHMM(end, 16 * 60);

  const dayAllowed = days.length === 0 || days.includes(clock.isoDay);
  let timeAllowed = false;
  if (startMin <= endMin) {
    timeAllowed = clock.totalMinutes >= startMin && clock.totalMinutes < endMin;
  } else {
    // Overnight shift support
    timeAllowed = clock.totalMinutes >= startMin || clock.totalMinutes < endMin;
  }

  const allowed = dayAllowed && timeAllowed;
  return {
    allowed,
    enabled: true,
    start,
    end,
    days,
    timezone,
    message: allowed
      ? ""
      : `Layanan pembuatan aduan baru tersedia pada hari kerja pukul ${start} - ${end} WITA.`,
  };
}

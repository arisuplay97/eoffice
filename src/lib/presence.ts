/** Akun dianggap online bila heartbeat terakhir masih dalam jendela ini. */
export const ONLINE_WINDOW_MS = 3 * 60 * 1000;

/**
 * Nilai lastSeenAt saat akun keluar/menutup halaman: tepat di luar jendela online,
 * sehingga langsung tampil offline tetapi waktu "terakhir online" tetap tersimpan.
 */
export function offlineLastSeen(now = new Date()): Date {
  return new Date(now.getTime() - ONLINE_WINDOW_MS - 1000);
}

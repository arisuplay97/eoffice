"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Megaphone,
  Plus,
  Save,
  Shield,
  Smartphone,
  Trash2,
  Users,
} from "lucide-react";

interface SettingsViewProps {
  isAdmin: boolean;
  onUpdated?: () => void;
}

export function SettingsView({ isAdmin, onUpdated }: SettingsViewProps) {
  const [tab, setTab] = useState<"runtime" | "petugas" | "pengumuman" | "users">("runtime");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [data, setData] = useState<any | null>(null);

  const [runtimeForm, setRuntimeForm] = useState<Record<string, string>>({});
  const [petugasForm, setPetugasForm] = useState({
    nama: "",
    noHp: "",
    role: "Teknisi Lapangan",
    cabangId: "",
  });
  const [annForm, setAnnForm] = useState({
    judul: "",
    isi: "",
    cabangId: "",
    wilayahTerdampak: "",
    jenisDicegah: "Air Mati, Tekanan Rendah",
    mulai: "",
    selesai: "",
    cegahAduan: true,
  });

  const loadSettings = async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      const json = await res.json();
      if (json.ok) {
        setData(json);
        setRuntimeForm(json.runtimeSettings || {});
        if (json.branches?.length > 0 && !petugasForm.cabangId) {
          setPetugasForm((prev) => ({ ...prev, cabangId: json.branches[0].id }));
        }
      }
    } catch {
      setFeedback({ type: "err", text: "Gagal memuat data pengaturan." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000);
    setAnnForm((prev) => ({
      ...prev,
      mulai: prev.mulai || now.toISOString().slice(0, 16),
      selesai: prev.selesai || tomorrow.toISOString().slice(0, 16),
    }));
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="card p-12 text-center space-y-2">
        <Lock className="w-8 h-8 text-fg-3 mx-auto" />
        <h3 className="text-sm font-semibold text-fg">Akses Khusus Administrator</h3>
        <p className="text-xs text-fg-2">
          Halaman pengaturan sistem, petugas lapangan, dan manajemen akun hanya tersedia untuk Admin Pusat.
        </p>
      </div>
    );
  }

  const postAction = async (payload: Record<string, unknown>) => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Operasi gagal.");
      setFeedback({ type: "ok", text: json.message || "Perubahan berhasil disimpan." });
      await loadSettings();
      onUpdated?.();
      return true;
    } catch (e: unknown) {
      setFeedback({ type: "err", text: e instanceof Error ? e.message : "Gagal menyimpan." });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const navItems = [
    { key: "runtime" as const, label: "SLA & Operasional", desc: "Target SLA, jam kerja & batas spam", icon: Clock },
    { key: "petugas" as const, label: "Petugas Lapangan WA", desc: "Nomor WhatsApp teknisi cabang", icon: Smartphone },
    { key: "pengumuman" as const, label: "Pengumuman Layanan", desc: "Info perbaikan & cegah aduan ganda", icon: Megaphone },
    { key: "users" as const, label: "Akun & Keamanan", desc: "Kelola akun cabang & reset PIN", icon: Users },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-fg">Pengaturan Sistem</h2>
        <p className="text-xs text-fg-2 mt-0.5">
          Kelola aturan operasional SLA 24 jam, direktori petugas WhatsApp, pengumuman gangguan, dan keamanan akun
        </p>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
            feedback.type === "ok"
              ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
              : "bg-rose-500/12 text-rose-700 dark:text-rose-400"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Modern Split Settings Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Vertical Navigation */}
        <div className="lg:col-span-3 card p-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setFeedback(null);
                  setTab(item.key);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors flex items-start gap-3 ${
                  active
                    ? "bg-primary/12 text-primary"
                    : "text-fg-2 hover:bg-surface-2 hover:text-fg"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold leading-tight">{item.label}</div>
                  <div className="text-[11px] text-fg-3 mt-0.5 leading-snug">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Content Canvas */}
        <div className="lg:col-span-9">
          {loading && !data ? (
            <div className="card p-6 space-y-3">
              <div className="h-10 skeleton w-1/3" />
              <div className="h-44 skeleton" />
            </div>
          ) : (
            <>
              {/* 1. RUNTIME SLA & OPERASIONAL */}
              {tab === "runtime" && (
                <div className="card p-5 sm:p-6 space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-fg">Parameter SLA &amp; Jam Layanan</h3>
                    <p className="text-xs text-fg-2 mt-0.5">
                      Perubahan langsung berlaku untuk bot WhatsApp, aplikasi Tiara Mobile, dan perhitungan SLA.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[
                      { key: "SLA_RESPONS_HOURS", label: "Target SLA Respons (Jam)", type: "number" },
                      { key: "BUSINESS_HOURS_ENABLED", label: "Batasi Jam Kerja WA/Mobile", type: "yn" },
                      { key: "BUSINESS_HOURS_START", label: "Jam Buka (WITA)", type: "text" },
                      { key: "BUSINESS_HOURS_END", label: "Jam Tutup (WITA)", type: "text" },
                      { key: "NOTIF_ADUAN_PETUGAS_ENABLED", label: "Notif WA Petugas Baru", type: "yn" },
                      { key: "NOTIF_STATUS_PELANGGAN_ENABLED", label: "Notif WA Pelanggan", type: "yn" },
                      { key: "RATE_LIMIT_CUSTOMER_DAILY", label: "Batas WA / Pelanggan / Hari", type: "number" },
                      { key: "MOBILE_SUBMIT_MAX_PER_PHONE", label: "Batas Aduan Mobile (6 Jam)", type: "number" },
                      { key: "PENGUMUMAN_REPEAT_HOURS", label: "Jeda Pengumuman (Jam)", type: "number" },
                    ].map((f) => (
                      <div key={f.key}>
                        <label className="label">{f.label}</label>
                        {f.type === "yn" ? (
                          <select
                            value={runtimeForm[f.key] || "YA"}
                            onChange={(e) =>
                              setRuntimeForm((prev) => ({ ...prev, [f.key]: e.target.value }))
                            }
                            className="field"
                          >
                            <option value="YA">Aktif (YA)</option>
                            <option value="TIDAK">Nonaktif (TIDAK)</option>
                          </select>
                        ) : (
                          <input
                            type={f.type}
                            value={runtimeForm[f.key] || ""}
                            onChange={(e) =>
                              setRuntimeForm((prev) => ({ ...prev, [f.key]: e.target.value }))
                            }
                            className="field font-mono"
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-line flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => postAction({ action: "update_settings", settings: runtimeForm })}
                      className="h-10 px-5 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-sm font-semibold flex items-center gap-2 disabled:opacity-50 transition-colors"
                    >
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      {saving ? "Menyimpan..." : "Simpan Pengaturan"}
                    </button>
                  </div>
                </div>
              )}

              {/* 2. PETUGAS WHATSAPP */}
              {tab === "petugas" && (
                <div className="space-y-4">
                  <div className="card p-5 space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-fg">Tambah Petugas Lapangan</h3>
                      <p className="text-xs text-fg-2 mt-0.5">
                        Petugas terdaftar otomatis menerima notifikasi aduan baru &amp; dapat memperbarui tiket via WhatsApp.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                      <div>
                        <label className="label">Nama Petugas</label>
                        <input
                          type="text"
                          value={petugasForm.nama}
                          onChange={(e) => setPetugasForm({ ...petugasForm, nama: e.target.value })}
                          placeholder="Nama lengkap"
                          className="field"
                        />
                      </div>
                      <div>
                        <label className="label">No. WhatsApp</label>
                        <input
                          type="text"
                          value={petugasForm.noHp}
                          onChange={(e) => setPetugasForm({ ...petugasForm, noHp: e.target.value })}
                          placeholder="0819xxxxxxxx"
                          className="field font-mono"
                        />
                      </div>
                      <div>
                        <label className="label">Peran / Jabatan</label>
                        <input
                          type="text"
                          value={petugasForm.role}
                          onChange={(e) => setPetugasForm({ ...petugasForm, role: e.target.value })}
                          className="field"
                        />
                      </div>
                      <div>
                        <label className="label">Cabang</label>
                        <select
                          value={petugasForm.cabangId}
                          onChange={(e) => setPetugasForm({ ...petugasForm, cabangId: e.target.value })}
                          className="field"
                        >
                          {(data?.branches || []).map((b: any) => (
                            <option key={b.id} value={b.id}>
                              {b.nama}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={async () => {
                          const ok = await postAction({ action: "create_petugas", ...petugasForm });
                          if (ok) setPetugasForm((prev) => ({ ...prev, nama: "", noHp: "" }));
                        }}
                        className="h-10 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        Tambah
                      </button>
                    </div>
                  </div>

                  <div className="card overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-2 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
                          <tr>
                            <th className="px-4 py-3">Petugas</th>
                            <th className="px-3 py-3">WhatsApp</th>
                            <th className="px-3 py-3">Cabang</th>
                            <th className="px-3 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Hapus</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[color:var(--c-line)]">
                          {(data?.petugas || []).map((p: any) => (
                            <tr key={p.id} className="hover:bg-surface-2/60 transition-colors">
                              <td className="px-4 py-3">
                                <div className="font-semibold text-fg">{p.nama}</div>
                                <div className="text-[11px] text-fg-3">{p.role}</div>
                              </td>
                              <td className="px-3 py-3 font-mono text-fg-2">{p.noHp}</td>
                              <td className="px-3 py-3 text-fg-2">{p.cabang?.nama || "-"}</td>
                              <td className="px-3 py-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    postAction({ action: "toggle_petugas", petugasId: p.id, aktif: !p.aktif })
                                  }
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                                    p.aktif
                                      ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                      : "bg-surface-2 text-fg-3"
                                  }`}
                                >
                                  {p.aktif ? "Aktif" : "Nonaktif"}
                                </button>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => postAction({ action: "delete_petugas", petugasId: p.id })}
                                  className="h-8 w-8 rounded-lg text-fg-3 hover:text-rose-500 hover:bg-rose-500/10 inline-flex items-center justify-center transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. PENGUMUMAN LAYANAN */}
              {tab === "pengumuman" && (
                <div className="space-y-4">
                  <div className="card p-5 space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-fg">Buat Pengumuman Gangguan</h3>
                      <p className="text-xs text-fg-2 mt-0.5">
                        Ditampilkan ke pelanggan melalui aplikasi Tiara Mobile dan Bot WhatsApp.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="label">Judul Pengumuman *</label>
                        <input
                          type="text"
                          value={annForm.judul}
                          onChange={(e) => setAnnForm({ ...annForm, judul: e.target.value })}
                          placeholder="Contoh: Perbaikan Pipa Induk Praya"
                          className="field"
                        />
                      </div>
                      <div>
                        <label className="label">Cabang Terdampak</label>
                        <select
                          value={annForm.cabangId}
                          onChange={(e) => setAnnForm({ ...annForm, cabangId: e.target.value })}
                          className="field"
                        >
                          <option value="">Semua Cabang</option>
                          {(data?.branches || []).map((b: any) => (
                            <option key={b.id} value={b.id}>
                              {b.nama}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className="label">Waktu Mulai</label>
                        <input
                          type="datetime-local"
                          value={annForm.mulai}
                          onChange={(e) => setAnnForm({ ...annForm, mulai: e.target.value })}
                          className="field"
                        />
                      </div>
                      <div>
                        <label className="label">Waktu Selesai</label>
                        <input
                          type="datetime-local"
                          value={annForm.selesai}
                          onChange={(e) => setAnnForm({ ...annForm, selesai: e.target.value })}
                          className="field"
                        />
                      </div>
                      <div>
                        <label className="label">Wilayah Terdampak</label>
                        <input
                          type="text"
                          value={annForm.wilayahTerdampak}
                          onChange={(e) => setAnnForm({ ...annForm, wilayahTerdampak: e.target.value })}
                          placeholder="Kosongkan = seluruh cabang"
                          className="field"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="label">Isi Pemberitahuan *</label>
                      <textarea
                        rows={2}
                        value={annForm.isi}
                        onChange={(e) => setAnnForm({ ...annForm, isi: e.target.value })}
                        placeholder="Estimasi perbaikan selesai pukul 17.00 WITA..."
                        className="field resize-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="flex items-center gap-2 text-xs text-fg-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={annForm.cegahAduan}
                          onChange={(e) => setAnnForm({ ...annForm, cegahAduan: e.target.checked })}
                          className="accent-blue-600 rounded"
                        />
                        Peringatkan &amp; cegah aduan massal duplikat via Bot WhatsApp
                      </label>
                      <button
                        type="button"
                        disabled={saving || !annForm.judul || !annForm.isi}
                        onClick={async () => {
                          const ok = await postAction({ action: "create_announcement", ...annForm });
                          if (ok) setAnnForm((prev) => ({ ...prev, judul: "", isi: "" }));
                        }}
                        className="h-10 px-5 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-xs font-semibold disabled:opacity-50 transition-colors"
                      >
                        Terbitkan Pengumuman
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {(data?.announcements || []).map((a: any) => (
                      <div key={a.id} className="card p-4 flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-fg">{a.judul}</span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                a.status === "AKTIF"
                                  ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                  : "bg-surface-2 text-fg-3"
                              }`}
                            >
                              {a.status}
                            </span>
                          </div>
                          <p className="text-xs text-fg-2 mt-1 leading-relaxed">{a.isi}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              postAction({
                                action: "toggle_announcement",
                                id: a.id,
                                status: a.status === "AKTIF" ? "NONAKTIF" : "AKTIF",
                              })
                            }
                            className="h-8 px-3 rounded-lg bg-surface-2 hover:bg-surface-3 text-xs font-medium text-fg-2 hover:text-fg transition-colors"
                          >
                            {a.status === "AKTIF" ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                          <button
                            type="button"
                            onClick={() => postAction({ action: "delete_announcement", id: a.id })}
                            className="h-8 w-8 rounded-lg text-fg-3 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. AKUN OPERATOR & KEAMANAN */}
              {tab === "users" && (
                <div className="card overflow-hidden">
                  <div className="px-5 py-4 border-b border-line">
                    <h3 className="text-sm font-semibold text-fg">Akun Operator &amp; Cabang</h3>
                    <p className="text-xs text-fg-2 mt-0.5">
                      Seluruh PIN dan kata sandi tersimpan aman dengan hash bcrypt (cost 12).
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-2 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
                        <tr>
                          <th className="px-4 py-3">Akun</th>
                          <th className="px-3 py-3">Unit Cabang</th>
                          <th className="px-3 py-3">Login Terakhir</th>
                          <th className="px-3 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Keamanan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[color:var(--c-line)]">
                        {(data?.users || []).map((u: any) => (
                          <tr key={u.id} className="hover:bg-surface-2/60 transition-colors">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-fg">{u.nama}</div>
                              <div className="text-[11px] text-fg-3 font-mono">@{u.username}</div>
                            </td>
                            <td className="px-3 py-3 text-fg-2">{u.cabangNama}</td>
                            <td className="px-3 py-3 text-fg-2 tabular">{u.lastLoginAt}</td>
                            <td className="px-3 py-3">
                              <button
                                type="button"
                                onClick={() => postAction({ action: "toggle_user", userId: u.id, aktif: !u.aktif })}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                                  u.aktif
                                    ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                    : "bg-surface-2 text-fg-3"
                                }`}
                              >
                                {u.aktif ? "Aktif" : "Nonaktif"}
                              </button>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  const newPin = prompt(`Masukkan PIN baru (4–12 digit) untuk ${u.nama}:`);
                                  if (newPin) postAction({ action: "reset_pin", userId: u.id, newPin });
                                }}
                                className="h-8 px-3 rounded-lg bg-surface-2 hover:bg-surface-3 text-xs font-medium text-fg inline-flex items-center gap-1.5 transition-colors"
                              >
                                <Shield className="w-3.5 h-3.5 text-primary" />
                                Ubah PIN
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

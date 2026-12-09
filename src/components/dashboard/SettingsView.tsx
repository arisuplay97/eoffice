"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Lock,
  Megaphone,
  Plus,
  Save,
  Smartphone,
  Trash2,
  Users,
} from "lucide-react";
import {
  ConfirmDialog,
  PinResetDialog,
  ToggleSwitch,
} from "@/components/ui/Controls";

interface SettingsViewProps {
  isAdmin: boolean;
  onUpdated?: () => void;
  /** Tampilkan satu bagian saja tanpa navigasi kiri (dipakai menu Pengumuman). */
  only?: "pengumuman";
}

export function SettingsView({ isAdmin, onUpdated, only }: SettingsViewProps) {
  const [tab, setTab] = useState<"runtime" | "petugas" | "pengumuman" | "users">(only || "runtime");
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

  // Modern Dialog States (replaces window.prompt & instant unguarded deletes)
  const [pinTarget, setPinTarget] = useState<{
    id: string;
    nama: string;
    username: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "petugas" | "announcement";
    id: string;
    label: string;
  } | null>(null);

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
        <Lock className="w-7 h-7 text-fg-3 mx-auto" />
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
    { key: "users" as const, label: "Akun & Keamanan", desc: "Kelola akun cabang & atur ulang PIN", icon: Users },
  ];

  const isYnActive = (key: string) => (runtimeForm[key] || "YA").toUpperCase() === "YA";
  const setYn = (key: string, val: boolean) =>
    setRuntimeForm((prev) => ({ ...prev, [key]: val ? "YA" : "TIDAK" }));

  return (
    <>
      <div className="space-y-4">
        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
              feedback.type === "ok"
                ? "bg-emerald-500/12 border-emerald-500/20 text-emerald-500"
                : "bg-rose-500/12 border-rose-500/20 text-rose-500"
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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Vertical Navigation */}
          <div className={`lg:col-span-3 card p-1.5 space-y-0.5 ${only ? "hidden" : ""}`}>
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
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-start gap-2.5 border ${
                    active
                      ? "bg-surface-2 border-line text-fg"
                      : "border-transparent text-fg-2 hover:bg-surface-2/60 hover:text-fg"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 mt-0.5 ${active ? "text-primary" : "text-fg-3"}`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold leading-tight">{item.label}</div>
                    <div className="text-[11px] text-fg-3 mt-0.5 leading-snug">{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Content Canvas */}
          <div className={only ? "lg:col-span-12" : "lg:col-span-9"}>
            {loading && !data ? (
              <div className="card p-6 space-y-3">
                <div className="h-8 skeleton w-1/3" />
                <div className="h-44 skeleton" />
              </div>
            ) : (
              <>
                {/* 1. RUNTIME SLA & OPERASIONAL (Toggle Switches — Zero YA/TIDAK Dropdowns!) */}
                {tab === "runtime" && (
                  <div className="card overflow-hidden">
                    <div className="px-5 py-4 border-b border-line">
                      <h3 className="text-[13.5px] font-semibold text-fg">
                        Parameter SLA &amp; Jam Layanan
                      </h3>
                      <p className="text-[11.5px] text-fg-3 mt-0.5">
                        Perubahan langsung berlaku pada bot WhatsApp, aplikasi Tiara Mobile, dan perhitungan SLA 24 jam.
                      </p>
                    </div>

                    {/* Numeric & Time Parameters */}
                    <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 border-b border-line">
                      {[
                        { key: "SLA_RESPONS_HOURS", label: "Target SLA Respons (Jam)", type: "number" },
                        { key: "CHAT_SLA_RESPONS_MENIT", label: "Target Balas Chat (Menit)", type: "number" },
                        { key: "BUSINESS_HOURS_START", label: "Jam Buka Layanan (WITA)", type: "text" },
                        { key: "BUSINESS_HOURS_END", label: "Jam Tutup Layanan (WITA)", type: "text" },
                        { key: "RATE_LIMIT_CUSTOMER_DAILY", label: "Batas WA / Pelanggan / Hari", type: "number" },
                        { key: "RATE_LIMIT_PER_MINUTE", label: "Batas WA / Pelanggan / Menit", type: "number" },
                        { key: "RATE_LIMIT_BLOCK_MINUTES", label: "Lama Blokir Saat Spam (Menit)", type: "number" },
                        { key: "MOBILE_SUBMIT_MAX_PER_PHONE", label: "Batas Aduan Mobile (6 Jam)", type: "number" },
                        { key: "PENGUMUMAN_REPEAT_HOURS", label: "Jeda Pengumuman (Jam)", type: "number" },
                      ].map((f) => (
                        <div key={f.key}>
                          <label className="label">{f.label}</label>
                          <input
                            type={f.type}
                            value={runtimeForm[f.key] || ""}
                            onChange={(e) =>
                              setRuntimeForm((prev) => ({ ...prev, [f.key]: e.target.value }))
                            }
                            className="field font-mono"
                          />
                        </div>
                      ))}
                    </div>

                    {/* Modern Animated Toggle Switches */}
                    <div className="divide-y divide-[color:var(--c-line)] px-5">
                      <div className="py-3.5">
                        <ToggleSwitch
                          checked={isYnActive("BUSINESS_HOURS_ENABLED")}
                          onChange={(val) => setYn("BUSINESS_HOURS_ENABLED", val)}
                          label="Batasi Jam Operasional WA &amp; Tiara Mobile"
                          description="Kirim pemberitahuan otomatis di luar jam layanan WITA yang ditetapkan."
                        />
                      </div>
                      <div className="py-3.5">
                        <ToggleSwitch
                          checked={isYnActive("RATE_LIMIT_ENABLED")}
                          onChange={(val) => setYn("RATE_LIMIT_ENABLED", val)}
                          label="Batasi Jumlah Pesan WA per Pelanggan"
                          description="Bot berhenti membalas nomor yang melewati batas per menit atau per hari. Petugas dan chat dengan admin tidak dibatasi."
                        />
                      </div>
                      <div className="py-3.5">
                        <ToggleSwitch
                          checked={isYnActive("NOTIF_ADUAN_PETUGAS_ENABLED")}
                          onChange={(val) => setYn("NOTIF_ADUAN_PETUGAS_ENABLED", val)}
                          label="Notifikasi WhatsApp ke Petugas Cabang"
                          description="Teruskan setiap aduan baru langsung ke teknisi cabang terkait."
                        />
                      </div>
                      <div className="py-3.5">
                        <ToggleSwitch
                          checked={isYnActive("NOTIF_STATUS_PELANGGAN_ENABLED")}
                          onChange={(val) => setYn("NOTIF_STATUS_PELANGGAN_ENABLED", val)}
                          label="Notifikasi Pembaruan Status ke Pelanggan"
                          description="Kirim update otomatis via WA / push ketika tiket direspons atau diselesaikan."
                        />
                      </div>
                    </div>

                    <div className="px-5 py-3.5 border-t border-line bg-surface-2/40 flex justify-end">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => postAction({ action: "update_settings", settings: runtimeForm })}
                        className="btn-solid h-9 px-4"
                      >
                        {saving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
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
                        <h3 className="text-[13.5px] font-semibold text-fg">
                          Tambah Petugas Lapangan
                        </h3>
                        <p className="text-[11.5px] text-fg-3 mt-0.5">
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
                            onChange={(e) =>
                              setPetugasForm({ ...petugasForm, cabangId: e.target.value })
                            }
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
                          className="btn-solid h-9"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Tambah
                        </button>
                      </div>
                    </div>

                    <div className="card overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-surface-2/70 border-b border-line text-[10.5px] font-semibold uppercase tracking-wider text-fg-3">
                            <tr>
                              <th className="px-4 py-2.5">Petugas</th>
                              <th className="px-3 py-2.5">WhatsApp</th>
                              <th className="px-3 py-2.5">Cabang</th>
                              <th className="px-3 py-2.5">Status</th>
                              <th className="px-4 py-2.5 text-right">Hapus</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[color:var(--c-line)]">
                            {(data?.petugas || []).map((p: any) => (
                              <tr key={p.id} className="hover:bg-surface-2/40 transition-colors">
                                <td className="px-4 py-3">
                                  <div className="font-semibold text-fg">{p.nama}</div>
                                  <div className="text-[11px] text-fg-3">{p.role}</div>
                                </td>
                                <td className="px-3 py-3 font-mono text-fg-2">{p.noHp}</td>
                                <td className="px-3 py-3 text-fg-2">{p.cabang?.nama || "-"}</td>
                                <td className="px-3 py-3">
                                  <ToggleSwitch
                                    checked={Boolean(p.aktif)}
                                    disabled={saving}
                                    onChange={(next) =>
                                      postAction({
                                        action: "toggle_petugas",
                                        petugasId: p.id,
                                        aktif: next,
                                      })
                                    }
                                  />
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: "petugas",
                                        id: p.id,
                                        label: p.nama,
                                      })
                                    }
                                    className="btn-ghost h-8 w-8 p-0 text-fg-3 hover:text-rose-500 hover:bg-rose-500/10"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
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
                    <div className="card px-5 py-4">
                      <ToggleSwitch
                        checked={isYnActive("META_PENGUMUMAN_ENABLED")}
                        disabled={saving}
                        onChange={(val) =>
                          postAction({
                            action: "update_settings",
                            settings: { META_PENGUMUMAN_ENABLED: val ? "YA" : "TIDAK" },
                          })
                        }
                        label="Balas Otomatis Pengumuman di Instagram &amp; Facebook"
                        description="Saat pelanggan chat dan ada pengumuman aktif, SIAGA membalas satu pesan berisi pengumuman itu. WhatsApp tidak terpengaruh."
                      />
                    </div>
                    <div className="card p-5 space-y-4">
                      <div>
                        <h3 className="text-[13.5px] font-semibold text-fg">
                          Buat Pengumuman Gangguan
                        </h3>
                        <p className="text-[11.5px] text-fg-3 mt-0.5">
                          Ditampilkan ke pelanggan melalui aplikasi Tiara Mobile, Bot WhatsApp, serta chat Instagram dan Facebook.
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
                            onChange={(e) =>
                              setAnnForm({ ...annForm, wilayahTerdampak: e.target.value })
                            }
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

                      <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-3">
                        <div className="flex-1 min-w-[240px]">
                          <ToggleSwitch
                            checked={annForm.cegahAduan}
                            onChange={(val) => setAnnForm({ ...annForm, cegahAduan: val })}
                            label="Cegah aduan massal duplikat via Bot WhatsApp"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={saving || !annForm.judul || !annForm.isi}
                          onClick={async () => {
                            const ok = await postAction({ action: "create_announcement", ...annForm });
                            if (ok) setAnnForm((prev) => ({ ...prev, judul: "", isi: "" }));
                          }}
                          className="btn-solid h-9 px-4"
                        >
                          Terbitkan Pengumuman
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {(data?.announcements || []).map((a: any) => (
                        <div key={a.id} className="card p-4 flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[13px] font-semibold text-fg">{a.judul}</span>
                              <span
                                className={`text-[10px] font-medium px-2 py-0.5 rounded-md border ${
                                  a.status === "AKTIF"
                                    ? "bg-emerald-500/12 border-emerald-500/20 text-emerald-500"
                                    : "bg-surface-2 border-line text-fg-3"
                                }`}
                              >
                                {a.status}
                              </span>
                            </div>
                            <p className="text-xs text-fg-2 mt-1 leading-relaxed">{a.isi}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <ToggleSwitch
                              checked={a.status === "AKTIF"}
                              disabled={saving}
                              onChange={(next) =>
                                postAction({
                                  action: "toggle_announcement",
                                  id: a.id,
                                  status: next ? "AKTIF" : "NONAKTIF",
                                })
                              }
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: "announcement",
                                  id: a.id,
                                  label: a.judul,
                                })
                              }
                              className="btn-ghost h-8 w-8 p-0 text-fg-3 hover:text-rose-500 hover:bg-rose-500/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. AKUN OPERATOR & KEAMANAN (Zero window.prompt!) */}
                {tab === "users" && (
                  <div className="card overflow-hidden">
                    <div className="px-5 py-4 border-b border-line">
                      <h3 className="text-[13.5px] font-semibold text-fg">
                        Akun Operator &amp; Cabang
                      </h3>
                      <p className="text-[11.5px] text-fg-3 mt-0.5">
                        Seluruh PIN dan kata sandi tersimpan aman dengan hash bcrypt (cost 12).
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-2/70 border-b border-line text-[10.5px] font-semibold uppercase tracking-wider text-fg-3">
                          <tr>
                            <th className="px-4 py-2.5">Akun</th>
                            <th className="px-3 py-2.5">Unit Cabang</th>
                            <th className="px-3 py-2.5">Login Terakhir</th>
                            <th className="px-3 py-2.5">Status</th>
                            <th className="px-4 py-2.5 text-right">Keamanan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[color:var(--c-line)]">
                          {(data?.users || []).map((u: any) => (
                            <tr key={u.id} className="hover:bg-surface-2/40 transition-colors">
                              <td className="px-4 py-3">
                                <div className="font-semibold text-fg">{u.nama}</div>
                                <div className="text-[11px] text-fg-3 font-mono">@{u.username}</div>
                              </td>
                              <td className="px-3 py-3 text-fg-2">{u.cabangNama}</td>
                              <td className="px-3 py-3 text-fg-2 tabular">{u.lastLoginAt}</td>
                              <td className="px-3 py-3">
                                <ToggleSwitch
                                  checked={Boolean(u.aktif)}
                                  disabled={saving}
                                  onChange={(next) =>
                                    postAction({ action: "toggle_user", userId: u.id, aktif: next })
                                  }
                                />
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPinTarget({
                                      id: u.id,
                                      nama: u.nama,
                                      username: u.username,
                                    })
                                  }
                                  className="btn-outline h-8 px-3 text-[11.5px] whitespace-nowrap"
                                >
                                  <KeyRound className="w-3.5 h-3.5 text-fg-2" />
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

      {/* Modern Pin Reset Modal replacing window.prompt() */}
      <PinResetDialog
        open={Boolean(pinTarget)}
        targetName={pinTarget?.nama || ""}
        targetUsername={pinTarget?.username}
        loading={saving}
        onSubmit={async (newPin) => {
          if (!pinTarget) return;
          const ok = await postAction({
            action: "reset_pin",
            userId: pinTarget.id,
            newPin,
          });
          if (ok) setPinTarget(null);
        }}
        onClose={() => setPinTarget(null)}
      />

      {/* Confirm Delete Modal */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === "petugas"
            ? "Hapus Petugas Lapangan?"
            : "Hapus Pengumuman Layanan?"
        }
        description={`Data "${deleteTarget?.label || ""}" akan dihapus dari sistem secara permanen.`}
        confirmLabel="Ya, Hapus"
        tone="danger"
        loading={saving}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const ok =
            deleteTarget.kind === "petugas"
              ? await postAction({ action: "delete_petugas", petugasId: deleteTarget.id })
              : await postAction({ action: "delete_announcement", id: deleteTarget.id });
          if (ok) setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

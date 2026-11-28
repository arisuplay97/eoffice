"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Loader2,
  Megaphone,
  Plus,
  Save,
  Shield,
  Smartphone,
  Trash2,
  Users,
  X,
} from "lucide-react";

interface ModalPengaturanProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ModalPengaturan({ isOpen, onClose }: ModalPengaturanProps) {
  const [tab, setTab] = useState<"runtime" | "petugas" | "pengumuman" | "users">("runtime");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [data, setData] = useState<any | null>(null);

  // Runtime V12.13 settings form
  const [runtimeForm, setRuntimeForm] = useState<Record<string, string>>({});

  // Petugas WA form
  const [petugasForm, setPetugasForm] = useState({
    nama: "",
    noHp: "",
    role: "Teknisi Lapangan",
    cabangId: "",
  });

  // Pengumuman form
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
    setLoading(true);
    try {
      const res = await fetch("/api/settings");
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
    if (isOpen) {
      setFeedback(null);
      const now = new Date();
      const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000);
      setAnnForm((prev) => ({
        ...prev,
        mulai: prev.mulai || now.toISOString().slice(0, 16),
        selesai: prev.selesai || tomorrow.toISOString().slice(0, 16),
      }));
      loadSettings();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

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
      setFeedback({ type: "ok", text: json.message || "Berhasil disimpan." });
      await loadSettings();
      return true;
    } catch (e: unknown) {
      setFeedback({ type: "err", text: e instanceof Error ? e.message : "Gagal menyimpan." });
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-4xl my-4 rounded-lg bg-[#17181D] border border-[#2B2E3A] shadow-float overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24262F] shrink-0">
          <div>
            <h3 className="text-sm font-semibold text-[#F3F4F6]">Pengaturan Sistem SIAGA TIARA</h3>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              SLA 24 jam, jam operasional, rate limit WA/Mobile, petugas WhatsApp, dan pengumuman layanan
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#6B7280] hover:text-[#F3F4F6] hover:bg-[#1E2027]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 border-b border-[#24262F] flex items-center gap-1 overflow-x-auto shrink-0 bg-[#121317]">
          {[
            { key: "runtime" as const, label: "SLA & Operasional", icon: Clock },
            { key: "petugas" as const, label: "Petugas WhatsApp", icon: Smartphone },
            { key: "pengumuman" as const, label: "Pengumuman Layanan", icon: Megaphone },
            { key: "users" as const, label: "Akun Operator", icon: Users },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3 py-2.5 text-xs font-medium flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors ${
                  tab === t.key
                    ? "border-[#3B82F6] text-[#F3F4F6]"
                    : "border-transparent text-[#6B7280] hover:text-[#D1D5DB]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {feedback && (
            <div
              className={`p-3 rounded-md text-xs flex items-center gap-2 border ${
                feedback.type === "ok"
                  ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                  : "bg-red-500/10 border-red-500/25 text-red-300"
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          {loading && !data ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#9CA3AF]">
              <Loader2 className="w-4 h-4 animate-spin text-[#3B82F6]" />
              Memuat pengaturan...
            </div>
          ) : (
            <>
              {/* TAB 1: RUNTIME SLA, JAM KERJA, WA & RATE LIMIT */}
              {tab === "runtime" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[
                      { key: "SLA_RESPONS_HOURS", label: "Target SLA Respons (Jam)", type: "number" },
                      { key: "BUSINESS_HOURS_ENABLED", label: "Aktifkan Jam Kerja WA/Mobile", type: "yn" },
                      { key: "BUSINESS_HOURS_START", label: "Jam Buka (WITA)", type: "text" },
                      { key: "BUSINESS_HOURS_END", label: "Jam Tutup (WITA)", type: "text" },
                      { key: "NOTIF_ADUAN_PETUGAS_ENABLED", label: "Notif WA Petugas Aduan Baru", type: "yn" },
                      { key: "NOTIF_STATUS_PELANGGAN_ENABLED", label: "Notif WA Pelanggan Ubah Status", type: "yn" },
                      { key: "RATE_LIMIT_CUSTOMER_DAILY", label: "Limit Bot WA/Pelanggan/Hari", type: "number" },
                      { key: "MOBILE_SUBMIT_MAX_PER_PHONE", label: "Limit Mobile Aduan/HP (6 Jam)", type: "number" },
                      { key: "PENGUMUMAN_REPEAT_HOURS", label: "Jeda Ulang Pengumuman (Jam)", type: "number" },
                    ].map((field) => (
                      <div key={field.key} className="p-3 rounded-md bg-[#121317] border border-[#24262F]">
                        <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1.5">
                          {field.label}
                        </label>
                        {field.type === "yn" ? (
                          <select
                            value={runtimeForm[field.key] || "YA"}
                            onChange={(e) =>
                              setRuntimeForm((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            className="enterprise-input h-8 py-1 text-xs"
                          >
                            <option value="YA" className="bg-[#17181D]">YA (Aktif)</option>
                            <option value="TIDAK" className="bg-[#17181D]">TIDAK (Nonaktif)</option>
                          </select>
                        ) : (
                          <input
                            type={field.type}
                            value={runtimeForm[field.key] || ""}
                            onChange={(e) =>
                              setRuntimeForm((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            className="enterprise-input h-8 py-1 text-xs font-mono"
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => postAction({ action: "update_settings", settings: runtimeForm })}
                      className="h-8 px-4 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {saving ? "Menyimpan..." : "Simpan Pengaturan"}
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: PETUGAS WHATSAPP */}
              {tab === "petugas" && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-md bg-[#121317] border border-[#24262F] grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
                    <div>
                      <label className="block text-[10px] text-[#9CA3AF] mb-1">Nama Petugas</label>
                      <input
                        type="text"
                        value={petugasForm.nama}
                        onChange={(e) => setPetugasForm({ ...petugasForm, nama: e.target.value })}
                        placeholder="Nama lengkap"
                        className="enterprise-input h-8 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9CA3AF] mb-1">No. WhatsApp</label>
                      <input
                        type="text"
                        value={petugasForm.noHp}
                        onChange={(e) => setPetugasForm({ ...petugasForm, noHp: e.target.value })}
                        placeholder="0819xxxxxxxx"
                        className="enterprise-input h-8 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9CA3AF] mb-1">Jabatan / Role</label>
                      <input
                        type="text"
                        value={petugasForm.role}
                        onChange={(e) => setPetugasForm({ ...petugasForm, role: e.target.value })}
                        className="enterprise-input h-8 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9CA3AF] mb-1">Cabang</label>
                      <select
                        value={petugasForm.cabangId}
                        onChange={(e) => setPetugasForm({ ...petugasForm, cabangId: e.target.value })}
                        className="enterprise-input h-8 text-xs"
                      >
                        {(data?.branches || []).map((b: any) => (
                          <option key={b.id} value={b.id} className="bg-[#17181D]">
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
                      className="h-8 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah
                    </button>
                  </div>

                  <div className="rounded-md border border-[#24262F] overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#121317] text-[10px] uppercase text-[#6B7280] border-b border-[#24262F]">
                        <tr>
                          <th className="px-3 py-2">Nama</th>
                          <th className="px-3 py-2">WhatsApp</th>
                          <th className="px-3 py-2">Cabang</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#22242D]">
                        {(data?.petugas || []).map((p: any) => (
                          <tr key={p.id} className="hover:bg-[#1D1F26]">
                            <td className="px-3 py-2 font-medium text-[#F3F4F6]">
                              {p.nama}
                              <div className="text-[10px] text-[#6B7280] font-normal">{p.role}</div>
                            </td>
                            <td className="px-3 py-2 font-mono text-[#D1D5DB]">{p.noHp}</td>
                            <td className="px-3 py-2 text-[#9CA3AF]">{p.cabang?.nama || "-"}</td>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() =>
                                  postAction({ action: "toggle_petugas", petugasId: p.id, aktif: !p.aktif })
                                }
                                className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                  p.aktif
                                    ? "bg-emerald-500/15 text-emerald-400"
                                    : "bg-[#23252E] text-[#6B7280]"
                                }`}
                              >
                                {p.aktif ? "Aktif" : "Nonaktif"}
                              </button>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => postAction({ action: "delete_petugas", petugasId: p.id })}
                                className="p-1 rounded text-[#6B7280] hover:text-red-400 hover:bg-red-500/10"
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
              )}

              {/* TAB 3: PENGUMUMAN LAYANAN (Fixed mulai/selesai + list/toggle/delete) */}
              {tab === "pengumuman" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-md bg-[#121317] border border-[#24262F] space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-[#9CA3AF] mb-1">Judul Pengumuman *</label>
                        <input
                          type="text"
                          value={annForm.judul}
                          onChange={(e) => setAnnForm({ ...annForm, judul: e.target.value })}
                          placeholder="Contoh: Perbaikan Pipa Induk Praya"
                          className="enterprise-input h-8 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#9CA3AF] mb-1">Cabang Terdampak</label>
                        <select
                          value={annForm.cabangId}
                          onChange={(e) => setAnnForm({ ...annForm, cabangId: e.target.value })}
                          className="enterprise-input h-8 text-xs"
                        >
                          <option value="" className="bg-[#17181D]">Semua Cabang</option>
                          {(data?.branches || []).map((b: any) => (
                            <option key={b.id} value={b.id} className="bg-[#17181D]">
                              {b.nama}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-[#9CA3AF] mb-1">Mulai</label>
                        <input
                          type="datetime-local"
                          value={annForm.mulai}
                          onChange={(e) => setAnnForm({ ...annForm, mulai: e.target.value })}
                          className="enterprise-input h-8 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#9CA3AF] mb-1">Selesai</label>
                        <input
                          type="datetime-local"
                          value={annForm.selesai}
                          onChange={(e) => setAnnForm({ ...annForm, selesai: e.target.value })}
                          className="enterprise-input h-8 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#9CA3AF] mb-1">Wilayah Terdampak</label>
                        <input
                          type="text"
                          value={annForm.wilayahTerdampak}
                          onChange={(e) => setAnnForm({ ...annForm, wilayahTerdampak: e.target.value })}
                          placeholder="Kosongkan = seluruh cabang"
                          className="enterprise-input h-8 text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#9CA3AF] mb-1">Isi Pemberitahuan *</label>
                      <textarea
                        rows={2}
                        value={annForm.isi}
                        onChange={(e) => setAnnForm({ ...annForm, isi: e.target.value })}
                        placeholder="Estimasi perbaikan selesai pukul 17.00 WITA..."
                        className="enterprise-input text-xs resize-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs text-[#D1D5DB] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={annForm.cegahAduan}
                          onChange={(e) => setAnnForm({ ...annForm, cegahAduan: e.target.checked })}
                          className="accent-blue-500"
                        />
                        Peringatkan / cegah aduan duplikat via WhatsApp Bot
                      </label>
                      <button
                        type="button"
                        disabled={saving || !annForm.judul || !annForm.isi}
                        onClick={async () => {
                          const ok = await postAction({ action: "create_announcement", ...annForm });
                          if (ok) setAnnForm((prev) => ({ ...prev, judul: "", isi: "" }));
                        }}
                        className="h-8 px-3.5 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold disabled:opacity-50"
                      >
                        Terbitkan Pengumuman
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {(data?.announcements || []).map((a: any) => (
                      <div
                        key={a.id}
                        className="p-3 rounded-md bg-[#121317] border border-[#24262F] flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[#F3F4F6] flex items-center gap-2">
                            <span>{a.judul}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded ${
                                a.status === "AKTIF"
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : "bg-[#23252E] text-[#6B7280]"
                              }`}
                            >
                              {a.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#9CA3AF] mt-1">{a.isi}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              postAction({
                                action: "toggle_announcement",
                                id: a.id,
                                status: a.status === "AKTIF" ? "NONAKTIF" : "AKTIF",
                              })
                            }
                            className="h-7 px-2 rounded bg-[#1E2027] border border-[#2B2E3A] text-[10px] text-[#D1D5DB]"
                          >
                            {a.status === "AKTIF" ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                          <button
                            type="button"
                            onClick={() => postAction({ action: "delete_announcement", id: a.id })}
                            className="p-1.5 rounded text-[#6B7280] hover:text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 4: AKUN OPERATOR */}
              {tab === "users" && (
                <div className="rounded-md border border-[#24262F] overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#121317] text-[10px] uppercase text-[#6B7280] border-b border-[#24262F]">
                      <tr>
                        <th className="px-3 py-2">Akun</th>
                        <th className="px-3 py-2">Cabang</th>
                        <th className="px-3 py-2">Login Terakhir</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2 text-right">Reset PIN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#22242D]">
                      {(data?.users || []).map((u: any) => (
                        <tr key={u.id} className="hover:bg-[#1D1F26]">
                          <td className="px-3 py-2">
                            <div className="font-medium text-[#F3F4F6]">{u.nama}</div>
                            <div className="text-[10px] text-[#6B7280] font-mono">@{u.username}</div>
                          </td>
                          <td className="px-3 py-2 text-[#D1D5DB]">{u.cabangNama}</td>
                          <td className="px-3 py-2 text-[#9CA3AF]">{u.lastLoginAt}</td>
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              onClick={() => postAction({ action: "toggle_user", userId: u.id, aktif: !u.aktif })}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                u.aktif
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : "bg-[#23252E] text-[#6B7280]"
                              }`}
                            >
                              {u.aktif ? "Aktif" : "Nonaktif"}
                            </button>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                const newPin = prompt(`Masukkan PIN baru (4–12 digit) untuk ${u.nama}:`);
                                if (newPin) postAction({ action: "reset_pin", userId: u.id, newPin });
                              }}
                              className="h-7 px-2.5 rounded bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] text-[#D1D5DB] inline-flex items-center gap-1"
                            >
                              <Shield className="w-3 h-3" />
                              Ubah PIN
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

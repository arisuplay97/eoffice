"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, Send, X } from "lucide-react";

type Scope = "area" | "all";
type Template = "repair" | "original";
type Preview = {
  revision: string;
  text: string;
  instagram: number;
  facebook: number;
  instagramConfigured: boolean;
  facebookConfigured: boolean;
};
type Result = { sent: number; failed: number; uncertain: number; unlogged: number; skipped: number };

export interface DmAnnouncement {
  id: string;
  judul: string;
  selesai: string;
  cabangId: string | null;
  wilayahTerdampak: string | null;
  cabang?: { nama: string } | null;
}

function witaInput(value: string) {
  return new Date(+new Date(value) + 8 * 3600_000).toISOString().slice(0, 16);
}

function Choice<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; hint: string; disabled?: boolean }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1 ring-1 ring-line">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={o.disabled}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-w-0 rounded-md px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
            value === o.value ? "bg-surface text-fg shadow-btn ring-1 ring-line-strong" : "text-fg-2 hover:text-fg"
          }`}
        >
          <span className="block text-[12px] font-semibold">{o.label}</span>
          <span className="mt-0.5 block truncate text-[10.5px] text-fg-3">{o.hint}</span>
        </button>
      ))}
    </div>
  );
}

export function AnnouncementDmDialog({
  announcement,
  onClose,
}: {
  announcement: DmAnnouncement;
  onClose: () => void;
}) {
  const hasArea = Boolean(announcement.cabangId || announcement.wilayahTerdampak?.trim());
  const [scope, setScope] = useState<Scope>(hasArea ? "area" : "all");
  const [template, setTemplate] = useState<Template>("repair");
  const [repair, setRepair] = useState("");
  const [finish, setFinish] = useState(() => witaInput(announcement.selesai));
  const [preview, setPreview] = useState<Preview | null>(null);
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const request = useRef<AbortController | null>(null);

  const ready = template === "original" || Boolean(repair.trim() && finish);
  const payload = { id: announcement.id, scope, template, repair, finish };
  const total = preview ? preview.instagram + preview.facebook : 0;

  useEffect(() => {
    setConfirming(false);
    setPreview(null);
    setError("");
    request.current?.abort();
    if (!ready) {
      setChecking(false);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/meta/pengumuman", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, action: "preview" }),
          signal: controller.signal,
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || "Penerima tidak dapat dihitung.");
        setPreview(json);
      } catch (e) {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Penerima tidak dapat dihitung.");
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, template, repair, finish, ready]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sending) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sending, onClose]);

  async function send() {
    if (!preview) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/meta/pengumuman", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, action: "send", revision: preview.revision }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Pengumuman tidak terkirim.");
      setResult(json);
    } catch (e) {
      setConfirming(false);
      setError(e instanceof Error ? e.message : "Pengumuman tidak terkirim.");
    } finally {
      setSending(false);
    }
  }

  const area = announcement.wilayahTerdampak?.trim() || announcement.cabang?.nama || "Wilayah terdampak";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px]" onClick={() => !sending && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dm-announcement-title"
        className="relative z-10 flex max-h-[calc(100vh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-line-strong bg-surface shadow-pop"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-500">
              <CheckCircle2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 id="dm-announcement-title" className="text-sm font-semibold text-fg">
                Pengumuman diterbitkan
              </h3>
              <p className="mt-0.5 truncate text-[11px] text-fg-3">{announcement.judul}</p>
            </div>
          </div>
          <button type="button" disabled={sending} onClick={onClose} className="btn-ghost h-7 w-7 p-0" aria-label="Tutup">
            <X className="h-4 w-4" />
          </button>
        </div>

        {result ? (
          <div className="space-y-4 p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-500">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-fg">{result.sent.toLocaleString("id-ID")} DM terkirim</p>
                <p className="mt-1 text-xs leading-relaxed text-fg-2">
                  {[
                    result.failed > 0 && `${result.failed} ditolak Meta`,
                    result.uncertain > 0 && `${result.uncertain} belum dapat dipastikan dan tidak dikirim ulang`,
                    result.skipped > 0 && `${result.skipped} dilewati karena batas 24 jam berakhir atau sudah menerima`,
                    result.unlogged > 0 && `${result.unlogged} tidak tercatat di riwayat chat`,
                  ]
                    .filter(Boolean)
                    .join(". ") || "Semua penerima sudah menerima pengumuman ini."}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className="btn-solid h-8 px-4">
                Selesai
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-4 overflow-y-auto p-5">
              <p className="text-xs leading-relaxed text-fg-2">
                Sudah tampil di Tiara Mobile dan balasan otomatis WhatsApp, Instagram, dan Facebook.
              </p>
              <h4 className="text-[13px] font-semibold text-fg">Kirim juga sekarang ke DM IG/FB?</h4>

              <div className="space-y-2">
                <p className="label">Penerima</p>
                <Choice
                  value={scope}
                  onChange={setScope}
                  options={[
                    {
                      value: "area",
                      label: "Tiket wilayah terdampak",
                      hint: hasArea ? area : "Pengumuman tanpa wilayah",
                      disabled: !hasArea,
                    },
                    { value: "all", label: "Semua wilayah", hint: "Termasuk akun tanpa tiket" },
                  ]}
                />
              </div>

              <div className="space-y-2">
                <p className="label">Isi pesan</p>
                <Choice
                  value={template}
                  onChange={setTemplate}
                  options={[
                    { value: "repair", label: "Templat perbaikan", hint: "Isi pekerjaan dan waktu selesai" },
                    { value: "original", label: "Isi pengumuman", hint: "Judul dan isi apa adanya" },
                  ]}
                />
              </div>

              {template === "repair" && (
                <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
                  <div>
                    <label htmlFor="dm-repair" className="label">
                      Jenis perbaikan
                    </label>
                    <input
                      id="dm-repair"
                      value={repair}
                      maxLength={150}
                      onChange={(e) => setRepair(e.target.value)}
                      placeholder="perbaikan pipa induk"
                      className="field"
                    />
                  </div>
                  <div>
                    <label htmlFor="dm-finish" className="label">
                      Perkiraan selesai (WITA)
                    </label>
                    <input
                      id="dm-finish"
                      type="datetime-local"
                      value={finish}
                      onChange={(e) => setFinish(e.target.value)}
                      className="field"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["Instagram", "bg-pink-500", preview?.instagram, preview?.instagramConfigured],
                    ["Facebook", "bg-blue-500", preview?.facebook, preview?.facebookConfigured],
                  ] as const
                ).map(([name, dot, count, configured]) => (
                  <div
                    key={name}
                    className="flex items-center justify-between rounded-lg border border-line bg-surface-2/50 px-3 py-2.5"
                  >
                    <span className="flex items-center gap-2 text-xs text-fg-2">
                      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
                      {name}
                    </span>
                    <span className="text-right">
                      <span className="block text-sm font-semibold text-fg tabular">
                        {checking || !preview ? "–" : (count ?? 0).toLocaleString("id-ID")}
                      </span>
                      {preview && !configured && (
                        <span className="block text-[10px] text-amber-500">Belum tersambung</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-line bg-surface-2/40 p-3.5">
                <p className="mb-2 text-[10.5px] font-medium uppercase tracking-wide text-fg-3">Pratinjau pesan</p>
                {checking && !preview ? (
                  <div className="h-24 animate-pulse rounded-md bg-surface-2" />
                ) : preview ? (
                  <p className="whitespace-pre-line text-[12.5px] leading-relaxed text-fg">{preview.text}</p>
                ) : (
                  <p className="text-xs text-fg-3">Isi jenis perbaikan untuk melihat pesan.</p>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-fg-3">
                Hanya akun yang mengirim DM dalam 24 jam terakhir. Setiap akun menerima pengumuman ini satu kali.
              </p>
              {error && <p className="text-[11.5px] font-medium text-rose-500">{error}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line bg-surface-2/60 px-5 py-3">
              {confirming ? (
                <>
                  <span className="mr-auto text-xs text-fg-2">Kirim ke {total.toLocaleString("id-ID")} akun?</span>
                  <button type="button" disabled={sending} onClick={() => setConfirming(false)} className="btn-outline h-8 px-3.5">
                    Kembali
                  </button>
                  <button type="button" disabled={sending} onClick={send} className="btn-solid h-8 px-4">
                    {sending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Konfirmasi Kirim
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={onClose} className="btn-outline h-8 px-3.5">
                    Lewati
                  </button>
                  <button
                    type="button"
                    disabled={checking || !preview || total === 0}
                    onClick={() => setConfirming(true)}
                    className="btn-solid h-8 px-4"
                  >
                    {checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    {!preview ? "Kirim" : total === 0 ? "Tidak ada penerima" : `Kirim ke ${total.toLocaleString("id-ID")} akun`}
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

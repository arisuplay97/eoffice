"use client";

import { kompresFotoBilaBesar } from "@/lib/kompres-foto";
import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  Loader2,
  Trash2,
  X,
} from "lucide-react";

/* =====================================================================
   0. AnimatedNumber (Smooth spring-eased tabular counter like high-craft telemetry)
   ===================================================================== */
interface AnimatedNumberProps {
  value: number;
  suffix?: string;
  prefix?: string;
  className?: string;
  durationMs?: number;
}

export function AnimatedNumber({
  value,
  suffix = "",
  prefix = "",
  className = "",
  durationMs = 520,
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = Number.isFinite(value) ? value : 0;
    if (startVal === endVal) {
      setDisplay(endVal);
      return;
    }

    let raf = 0;
    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(startVal + (endVal - startVal) * eased);
      setDisplay(current);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      prevRef.current = endVal;
    };
  }, [value, durationMs]);

  return (
    <span className={`tabular ${className}`}>
      {prefix}
      {display.toLocaleString("id-ID")}
      {suffix}
    </span>
  );
}

/* =====================================================================
   1. Animated ToggleSwitch (Replaces native checkboxes & YA/TIDAK selects)
   ===================================================================== */
interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  description?: string;
}

export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
  description,
}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`group flex items-center justify-between gap-3 text-left transition-opacity ${
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
      } ${label ? "w-full" : ""}`}
    >
      {(label || description) && (
        <div className="min-w-0">
          {label && (
            <div className="text-[13px] font-medium text-fg leading-snug">{label}</div>
          )}
          {description && (
            <div className="text-[11px] text-fg-3 leading-snug mt-0.5">{description}</div>
          )}
        </div>
      )}
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 ${
          checked
            ? "bg-emerald-500 border-emerald-500/80"
            : "bg-surface-3 border-line-strong"
        }`}
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 600, damping: 36 }}
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm ${
            checked ? "translate-x-[18px]" : "translate-x-[2px]"
          }`}
        />
      </span>
    </button>
  );
}

/* =====================================================================
   2. ConfirmDialog (Replaces window.confirm())
   ===================================================================== */
interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Konfirmasi",
  cancelLabel = "Batal",
  tone = "danger",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, loading, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => !loading && onCancel()}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            role="alertdialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-sm rounded-xl bg-surface border border-line-strong shadow-pop overflow-hidden"
          >
            <div className="p-5 flex items-start gap-3.5">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  tone === "danger"
                    ? "bg-rose-500/15 text-rose-500"
                    : "bg-primary/15 text-primary"
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-fg">{title}</h3>
                <p className="text-xs text-fg-2 mt-1 leading-relaxed">{description}</p>
              </div>
            </div>
            <div className="px-5 py-3 bg-surface-2/60 border-t border-line flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="btn-outline h-8 px-3.5"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={onConfirm}
                className={`${tone === "danger" ? "btn-danger" : "btn-solid"} h-8 px-3.5`}
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* =====================================================================
   3. PinResetDialog (Replaces window.prompt() for account password reset)
   ===================================================================== */
interface PinResetDialogProps {
  open: boolean;
  targetName: string;
  targetUsername?: string;
  loading?: boolean;
  onSubmit: (newPin: string) => void;
  onClose: () => void;
}

export function PinResetDialog({
  open,
  targetName,
  targetUsername,
  loading = false,
  onSubmit,
  onClose,
}: PinResetDialogProps) {
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [err, setErr] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setPin("");
      setShowPin(false);
      setErr("");
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pin.trim();
    if (cleaned.length < 6 || cleaned.length > 32) {
      setErr("Kata sandi harus 6–32 karakter (boleh huruf, angka, atau campuran).");
      return;
    }
    onSubmit(cleaned);
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !loading && onClose()}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-sm rounded-xl bg-surface border border-line-strong shadow-pop overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-line flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-fg leading-tight">Atur Ulang Kata Sandi</h3>
                  <p className="text-[11px] text-fg-3 mt-0.5">
                    {targetName} {targetUsername ? `(@${targetUsername})` : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="btn-ghost h-7 w-7 p-0"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirm}>
              <div className="p-5 space-y-3">
                <div>
                  <label className="label">Kata Sandi Baru (6–32 karakter)</label>
                  <div className="relative">
                    <input
                      ref={inputRef}
                      type={showPin ? "text" : "password"}
                      value={pin}
                      maxLength={32}
                      onChange={(e) => {
                        setPin(e.target.value);
                        setErr("");
                      }}
                      placeholder="Huruf, angka, atau campuran"
                      autoComplete="new-password"
                      className="field font-mono pr-9 h-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-3 hover:text-fg p-1"
                    >
                      {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                {err && (
                  <p className="text-[11px] font-medium text-rose-500">{err}</p>
                )}
                <p className="text-[11px] text-fg-3 leading-relaxed">
                  Kata sandi baru akan langsung di-hash dengan bcrypt dan menggantikan kata sandi akun ini.
                </p>
              </div>

              <div className="px-5 py-3 bg-surface-2/60 border-t border-line flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={onClose}
                  className="btn-outline h-8 px-3.5"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading || !pin.trim()}
                  className="btn-solid h-8 px-4"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Simpan Kata Sandi Baru
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* =====================================================================
   4. PhotoDropzone (Replaces raw <input type="file"> with live preview)
   ===================================================================== */
interface PhotoDropzoneProps {
  file: File | null;
  onChange: (file: File | null) => void;
}

export function PhotoDropzone({ file, onChange }: PhotoDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleFiles = async (files: FileList | null) => {
    const f = files?.[0];
    if (f && f.type.startsWith("image/")) {
      onChange(await kompresFotoBilaBesar(f));
    }
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />

      {file && previewUrl ? (
        <div className="flex items-center gap-3 p-2.5 rounded-lg bg-surface border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="Pratinjau foto"
            className="w-12 h-12 rounded-md object-cover bg-surface-2 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-fg truncate">{file.name}</div>
            <div className="text-[11px] text-fg-3 tabular">
              {file.size >= 1024 * 1024 ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : `${(file.size / 1024).toFixed(0)} KB`} • Siap diunggah
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              if (inputRef.current) inputRef.current.value = "";
            }}
            title="Hapus foto"
            className="btn-ghost h-8 w-8 p-0 text-fg-3 hover:text-rose-500"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          className={`w-full py-5 px-4 rounded-lg border border-dashed text-center transition-colors flex flex-col items-center gap-1.5 ${
            dragging
              ? "border-primary bg-primary/10 text-primary"
              : "border-line-strong bg-surface/50 hover:bg-surface-2/80 text-fg-2"
          }`}
        >
          <ImagePlus className="w-5 h-5 text-fg-3" />
          <div className="text-xs font-medium text-fg">
            Klik untuk pilih foto atau seret berkas ke sini
          </div>
          <div className="text-[11px] text-fg-3">JPG, PNG, atau WebP — di atas 5 MB dikecilkan otomatis</div>
        </button>
      )}
    </div>
  );
}

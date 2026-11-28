"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { Check, AlertTriangle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastType = "success" | "error" | "info";
type Toast = { id: string; message: string; type: ToastType };

type Ctx = {
  push: (msg: string, type?: ToastType) => void;
  success: (msg: string) => void;
  error: (msg: string) => void;
  info: (msg: string) => void;
};

const ToastCtx = createContext<Ctx | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback((message: string, type: ToastType = "info") => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const value: Ctx = {
    push,
    success: (m) => push(m, "success"),
    error: (m) => push(m, "error"),
    info: (m) => push(m, "info"),
  };

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="animate-fade-up pointer-events-auto flex items-start gap-3 rounded-2xl px-4 py-3 shadow-pop bg-surface text-fg text-sm min-w-[280px] max-w-[380px]"
          >
            <div
              className={cn(
                "h-6 w-6 flex items-center justify-center rounded-full shrink-0 mt-0.5",
                t.type === "success" && "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
                t.type === "error" && "bg-rose-500/15 text-rose-600 dark:text-rose-400",
                t.type === "info" && "bg-primary/15 text-primary"
              )}
            >
              {t.type === "success" ? (
                <Check className="h-3.5 w-3.5" />
              ) : t.type === "error" ? (
                <AlertTriangle className="h-3.5 w-3.5" />
              ) : (
                <Info className="h-3.5 w-3.5" />
              )}
            </div>
            <p className="text-fg leading-snug flex-1 text-[13px]">{t.message}</p>
            <button
              type="button"
              className="text-fg-3 hover:text-fg transition-colors"
              onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))}
              aria-label="Tutup"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

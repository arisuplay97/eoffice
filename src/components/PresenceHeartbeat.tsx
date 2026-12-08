"use client";

import { useEffect } from "react";

const HEARTBEAT_MS = 60_000;

/** Menjaga status online di semua halaman aplikasi (dashboard, chat, ranking), bukan hanya dashboard. */
export function PresenceHeartbeat() {
  useEffect(() => {
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/auth/heartbeat", { method: "POST", keepalive: true }).catch(() => {});
    };
    const goOffline = () => {
      navigator.sendBeacon?.("/api/auth/heartbeat?offline=1");
    };

    beat();
    const id = setInterval(beat, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", beat);
    window.addEventListener("pagehide", goOffline);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", beat);
      window.removeEventListener("pagehide", goOffline);
    };
  }, []);

  return null;
}

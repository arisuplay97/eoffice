"use client";

import { useState, useEffect, useCallback, useRef } from "react";

export interface AduanSelesaiItem {
  id: string;
  namaPelanggan: string;
  noPelanggan?: string;
  noHp?: string;
  jenisGangguan: string;
  prioritas: string;
  cabangNama: string;
  wilayah: string;
  waktuMasuk?: string;
  waktuSelesai: string;
  sumberAduan: string;
  keterangan: string;
  petugasNama?: string;
}

const POLL_INTERVAL = 12_000;
const CHANNEL_NAME = "siaga-aduan-selesai";
const ELIGIBLE_ROLES = ["ADMIN_PUSAT", "SUPER_ADMIN", "KEPALA_BAGIAN", "ADMIN_CABANG", "DIREKSI"];

export function useAduanSelesai(userRole?: string) {
  const [pendingSelesai, setPendingSelesai] = useState<AduanSelesaiItem[]>([]);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const dismissedRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const isEligible = Boolean(userRole && ELIGIBLE_ROLES.includes(userRole));

  const mergePopupItems = useCallback((incoming: AduanSelesaiItem[]) => {
    setPendingSelesai((prev) => {
      const existingIds = new Set(prev.map((a) => a.id));
      const fresh = incoming.filter(
        (a) => !existingIds.has(a.id) && !dismissedRef.current.has(a.id)
      );
      if (fresh.length === 0) return prev;
      return [...fresh, ...prev];
    });
  }, []);

  useEffect(() => {
    if (!isEligible) return;
    let active = true;

    const poll = async () => {
      try {
        const res = await fetch("/api/aduan/selesai-terbaru", { cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json();
        if (!json.ok || !Array.isArray(json.items) || !active) return;

        const items = json.items as AduanSelesaiItem[];

        if (!initializedRef.current) {
          items.forEach((a) => knownIdsRef.current.add(a.id));
          initializedRef.current = true;
          return;
        }

        const newlyCompleted = items.filter(
          (a) => !knownIdsRef.current.has(a.id) && !dismissedRef.current.has(a.id)
        );
        items.forEach((a) => knownIdsRef.current.add(a.id));

        if (newlyCompleted.length > 0) {
          mergePopupItems(newlyCompleted);
        }
      } catch {
        // ignore transient network errors
      }
    };

    poll();
    const timer = setInterval(poll, POLL_INTERVAL);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isEligible, mergePopupItems]);

  useEffect(() => {
    if (!isEligible || typeof BroadcastChannel === "undefined") return;
    try {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event) => {
        if (event.data?.type === "ADUAN_SELESAI" && event.data?.aduan) {
          const aduan = event.data.aduan as AduanSelesaiItem;
          knownIdsRef.current.add(aduan.id);
          if (!dismissedRef.current.has(aduan.id)) {
            mergePopupItems([aduan]);
          }
        }
      };
      return () => channel.close();
    } catch {
      // ignore
    }
  }, [isEligible, mergePopupItems]);

  const dismissSelesai = useCallback((id: string) => {
    dismissedRef.current.add(id);
    setPendingSelesai((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const dismissAllSelesai = useCallback(() => {
    setPendingSelesai((prev) => {
      prev.forEach((a) => dismissedRef.current.add(a.id));
      return [];
    });
  }, []);

  return { pendingSelesai, dismissSelesai, dismissAllSelesai };
}

export function broadcastAduanSelesai(aduan: AduanSelesaiItem) {
  if (typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage({ type: "ADUAN_SELESAI", aduan });
    channel.close();
  } catch {
    // ignore
  }
}

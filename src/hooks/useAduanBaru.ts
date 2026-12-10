"use client";

import { useState, useEffect, useCallback, useRef } from "react";

export interface AduanBaru {
  id: string;
  namaPelanggan: string;
  noPelanggan?: string;
  noHp?: string;
  jenisGangguan: string;
  prioritas: string;
  cabangNama: string;
  wilayah: string;
  waktuMasuk: string;
  sumberAduan: string;
  keterangan: string;
}

const POLL_INTERVAL = 10_000; // 10 seconds
const CHANNEL_NAME = "siaga-aduan-baru";
const ELIGIBLE_ROLES = ["ADMIN_PUSAT", "SUPER_ADMIN", "KEPALA_BAGIAN", "ADMIN_CABANG"];

/**
 * Smart Polling Hook (sesuai PRD V12 baseline diffing):
 * - `allBaruAduan`: seluruh tiket berstatus BARU saat ini (untuk Notification Center Bell)
 * - `pendingAduan`: HANYA tiket BARU yang masuk SETELAH halaman dibuka / broadcast tab lain
 *   sehingga sirine/popup tidak mengganggu setiap kali user refresh halaman!
 */
export function useAduanBaru(userRole?: string) {
  const [allBaruAduan, setAllBaruAduan] = useState<AduanBaru[]>([]);
  const [pendingAduan, setPendingAduan] = useState<AduanBaru[]>([]);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const dismissedRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const isEligible = Boolean(userRole && ELIGIBLE_ROLES.includes(userRole));

  const mergePopupItems = useCallback((incoming: AduanBaru[]) => {
    setPendingAduan((prev) => {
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
        const res = await fetch("/api/aduan/terbaru");
        if (!res.ok) return;
        const json = await res.json();
        if (!json.ok || !Array.isArray(json.items) || !active) return;

        const items = json.items as AduanBaru[];
        setAllBaruAduan(items);

        if (!initializedRef.current) {
          // Establish baseline on first load — do NOT blast alarm for already-existing tickets
          items.forEach((a) => knownIdsRef.current.add(a.id));
          initializedRef.current = true;
          return;
        }

        // Only trigger urgent popup for truly newly arrived tickets
        const newlyArrived = items.filter(
          (a) => !knownIdsRef.current.has(a.id) && !dismissedRef.current.has(a.id)
        );
        items.forEach((a) => knownIdsRef.current.add(a.id));

        if (newlyArrived.length > 0) {
          mergePopupItems(newlyArrived);
        }

        // Remove popup items whose status is no longer BARU
        const activeIdSet = new Set(items.map((a) => a.id));
        setPendingAduan((prev) =>
          prev.filter((a) => activeIdSet.has(a.id) && !dismissedRef.current.has(a.id))
        );
      } catch {
        // Ignore transient network errors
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
        if (event.data?.type === "ADUAN_BARU" && event.data?.aduan) {
          const aduan = event.data.aduan as AduanBaru;
          knownIdsRef.current.add(aduan.id);
          setAllBaruAduan((prev) =>
            prev.some((x) => x.id === aduan.id) ? prev : [aduan, ...prev]
          );
          if (!dismissedRef.current.has(aduan.id)) {
            mergePopupItems([aduan]);
          }
        }
      };
      return () => channel.close();
    } catch {
      // BroadcastChannel unsupported
    }
  }, [isEligible, mergePopupItems]);

  const dismiss = useCallback((id: string) => {
    dismissedRef.current.add(id);
    setPendingAduan((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const dismissAll = useCallback(() => {
    setPendingAduan((prev) => {
      prev.forEach((a) => dismissedRef.current.add(a.id));
      return [];
    });
  }, []);

  return { allBaruAduan, pendingAduan, dismiss, dismissAll };
}

export function broadcastAduanBaru(aduan: AduanBaru) {
  if (typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage({ type: "ADUAN_BARU", aduan });
    channel.close();
  } catch {
    // Ignore
  }
}

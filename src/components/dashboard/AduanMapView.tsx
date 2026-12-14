"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPinOff } from "lucide-react";
import { JENIS_GANGGUAN_LABELS, STATUS_LABELS } from "@/lib/constants";

interface MapItem {
  id: string;
  namaPelanggan: string;
  jenisGangguan: string;
  status: string;
  prioritas: string;
  lokasi: string;
  waktuMasuk: string;
  cabangNama: string;
  lat: number | null;
  lng: number | null;
}

interface CabangCount {
  id: string;
  nama: string;
  total: number;
  bertitik: number;
}

interface AduanMapViewProps {
  branches: Array<{ id: string; nama: string }>;
  canSeeAll: boolean;
  onOpenTicket: (id: string) => void;
}

// Pusat Lombok Tengah (Praya), dipakai saat belum ada titik.
const DEFAULT_CENTER: [number, number] = [-8.7054, 116.2706];

const STATUS_FILTERS = [
  { key: "AKTIF", label: "Aktif" },
  { key: "BARU", label: "Baru" },
  { key: "KENDALA", label: "Kendala" },
  { key: "SELESAI", label: "Selesai" },
  { key: "Semua", label: "Semua" },
];

const RANGES = [
  { key: 7, label: "7H" },
  { key: 30, label: "30H" },
  { key: 90, label: "90H" },
];

function statusColor(status: string): string {
  if (status === "BARU") return "#e11d48";
  if (status === "KENDALA" || status === "DITUNDA") return "#d97706";
  if (status === "SELESAI") return "#059669";
  if (status === "BATAL") return "#71717a";
  return "#0284c7";
}

const LEGEND = [
  { label: "Baru", color: "#e11d48" },
  { label: "Ditangani", color: "#0284c7" },
  { label: "Kendala / ditunda", color: "#d97706" },
  { label: "Selesai", color: "#059669" },
];

function label<T extends Record<string, string>>(map: T, key: string): string {
  return (map as Record<string, string>)[key] || key;
}

export function AduanMapView({ branches, canSeeAll, onOpenTicket }: AduanMapViewProps) {
  const [cabangId, setCabangId] = useState("Semua");
  const [status, setStatus] = useState("AKTIF");
  const [hari, setHari] = useState(30);
  const [items, setItems] = useState<MapItem[]>([]);
  const [perCabang, setPerCabang] = useState<CabangCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const openRef = useRef(onOpenTicket);
  openRef.current = onOpenTicket;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ cabangId, status, hari: String(hari) });
      const res = await fetch(`/api/aduan/peta?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Gagal memuat peta aduan");
      setItems(json.items);
      setPerCabang(json.perCabang);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat peta aduan");
    } finally {
      setLoading(false);
    }
  }, [cabangId, status, hari]);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current || mapRef.current) return;
      const map = L.map(containerRef.current, { zoomControl: false, attributionControl: true }).setView(
        DEFAULT_CENTER,
        11
      );
      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
      }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setMapReady(true);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  const bertitik = useMemo(() => items.filter((i) => i.lat !== null && i.lng !== null), [items]);
  const tanpaTitik = useMemo(() => items.filter((i) => i.lat === null || i.lng === null), [items]);

  useEffect(() => {
    if (!mapReady) return;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      const map = mapRef.current;
      const layer = layerRef.current;
      if (cancelled || !map || !layer) return;
      layer.clearLayers();
      for (const item of bertitik) {
        const darurat = item.prioritas === "DARURAT";
        const size = darurat ? 26 : 22;
        const marker = L.marker([item.lat as number, item.lng as number], {
          icon: L.divIcon({
            className: "peta-pin-wrap",
            html: `<span class="peta-pin${item.status === "BARU" ? " peta-pin-baru" : ""}${
              darurat ? " peta-pin-darurat" : ""
            }" style="--pin:${statusColor(item.status)}"></span>`,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          }),
          riseOnHover: true,
        });
        const box = document.createElement("div");
        box.className = "peta-popup";
        const id = document.createElement("div");
        id.className = "peta-popup-id";
        id.textContent = item.id;
        const judul = document.createElement("div");
        judul.className = "peta-popup-judul";
        judul.textContent = `${label(JENIS_GANGGUAN_LABELS, item.jenisGangguan)} · ${item.namaPelanggan}`;
        const meta = document.createElement("div");
        meta.className = "peta-popup-meta";
        meta.textContent = `${label(STATUS_LABELS, item.status)} · ${item.cabangNama.replace(/^Cabang\s+/i, "")}`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "peta-popup-btn";
        btn.textContent = "Buka aduan";
        btn.addEventListener("click", () => openRef.current(item.id));
        const maps = document.createElement("a");
        maps.className = "peta-popup-maps";
        maps.href = `https://www.google.com/maps?q=${item.lat},${item.lng}`;
        maps.target = "_blank";
        maps.rel = "noopener noreferrer";
        maps.textContent = "Buka di Google Maps";
        box.append(id, judul, meta, btn, maps);
        marker.bindPopup(box, { closeButton: false, offset: [0, -6] });
        marker.addTo(layer);
      }
      if (bertitik.length > 0) {
        map.fitBounds(
          L.latLngBounds(bertitik.map((i) => [i.lat as number, i.lng as number] as [number, number])),
          { padding: [48, 48], maxZoom: 15 }
        );
      } else {
        map.setView(DEFAULT_CENTER, 11);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bertitik, mapReady]);

  const maxCabang = Math.max(1, ...perCabang.map((c) => c.total));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        {canSeeAll && (
          <select
            value={cabangId}
            onChange={(e) => setCabangId(e.target.value)}
            className="h-9 min-w-[180px] rounded-lg border border-line bg-surface px-3 text-xs font-medium text-fg outline-none"
            aria-label="Cabang"
          >
            <option value="Semua">Semua cabang</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nama}
              </option>
            ))}
          </select>
        )}
        <div className="flex items-center rounded-lg border border-line bg-surface p-0.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatus(f.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                status === f.key ? "bg-solid text-solid-fg" : "text-fg-2 hover:text-fg"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex items-center rounded-lg border border-line bg-surface p-0.5">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setHari(r.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                hari === r.key ? "bg-solid text-solid-fg" : "text-fg-2 hover:text-fg"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-fg-3 tabular">
          {loading && items.length === 0
            ? "Memuat…"
            : `${items.length} aduan · ${bertitik.length} bertitik · ${tanpaTitik.length} tanpa titik`}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="card relative overflow-hidden">
          <div ref={containerRef} className="peta-map h-[420px] w-full sm:h-[560px]" />
          <div className="pointer-events-none absolute left-3 top-3 z-[500] flex flex-wrap gap-x-3 gap-y-1 rounded-lg border border-line bg-surface/95 px-3 py-2 text-[11px] text-fg-2 shadow-card">
            {LEGEND.map((l) => (
              <span key={l.label} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
                {l.label}
              </span>
            ))}
          </div>
          {!loading && bertitik.length === 0 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-6 z-[500] flex justify-center">
              <span className="rounded-lg border border-line bg-surface px-3.5 py-2 text-xs text-fg-2 shadow-card">
                Belum ada aduan dengan titik lokasi pada filter ini.
              </span>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <section className="card p-4">
            <h3 className="text-[13px] font-semibold text-fg">Aduan per cabang</h3>
            <p className="mt-0.5 text-[11.5px] text-fg-3">Termasuk aduan tanpa titik lokasi</p>
            <ul className="mt-3 space-y-2.5">
              {perCabang.length === 0 && <li className="text-xs text-fg-3">Tidak ada aduan.</li>}
              {perCabang.map((c) => (
                <li key={c.id}>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate text-fg">{c.nama.replace(/^Cabang\s+/i, "")}</span>
                    <span className="shrink-0 text-fg-3 tabular">
                      <span className="font-semibold text-fg">{c.total}</span> · {c.bertitik} bertitik
                    </span>
                  </div>
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-surface-3">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(c.total / maxCabang) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="card flex max-h-[330px] flex-col overflow-hidden">
            <header className="flex items-center justify-between border-b border-line px-4 py-3">
              <h3 className="inline-flex items-center gap-2 text-[13px] font-semibold text-fg">
                <MapPinOff className="h-3.5 w-3.5 text-fg-3" />
                Tanpa titik lokasi
              </h3>
              <span className="text-xs text-fg-3 tabular">{tanpaTitik.length}</span>
            </header>
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {tanpaTitik.length === 0 && (
                <li className="px-4 py-6 text-center text-xs text-fg-3">Semua aduan punya titik lokasi.</li>
              )}
              {tanpaTitik.slice(0, 100).map((i) => (
                <li key={i.id} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    onClick={() => onOpenTicket(i.id)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: statusColor(i.status) }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-fg">
                        {label(JENIS_GANGGUAN_LABELS, i.jenisGangguan)} · {i.namaPelanggan}
                      </span>
                      <span className="block truncate text-[11px] text-fg-3">
                        {i.id} · {i.lokasi || i.cabangNama}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <style jsx global>{`
        .peta-map {
          background: rgb(var(--c-surface-2));
          z-index: 0;
        }
        .peta-map .leaflet-tile-pane {
          filter: grayscale(0.85) contrast(0.92) brightness(1.04);
        }
        .dark .peta-map .leaflet-tile-pane {
          filter: invert(1) hue-rotate(180deg) grayscale(0.7) brightness(0.85) contrast(0.88);
        }
        .peta-pin-wrap {
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .peta-pin {
          position: relative;
          display: block;
          width: 10px;
          height: 10px;
          border-radius: 999px;
          background: var(--pin);
          box-shadow: 0 0 0 1.5px #fff, 0 0 0 5px color-mix(in srgb, var(--pin) 22%, transparent),
            0 1px 3px rgba(12, 12, 15, 0.35);
          transition: transform 160ms ease;
        }
        .peta-pin-wrap:hover .peta-pin {
          transform: scale(1.25);
        }
        .peta-pin-darurat {
          width: 12px;
          height: 12px;
          box-shadow: 0 0 0 1.5px #fff, 0 0 0 3px var(--pin),
            0 0 0 7px color-mix(in srgb, var(--pin) 20%, transparent), 0 1px 3px rgba(12, 12, 15, 0.35);
        }
        .peta-pin-baru::after {
          content: "";
          position: absolute;
          inset: -1px;
          border-radius: 999px;
          border: 1.5px solid var(--pin);
          opacity: 0;
        }
        @media (prefers-reduced-motion: no-preference) {
          .peta-pin-baru::after {
            animation: peta-pulse 2.4s ease-out infinite;
          }
        }
        @keyframes peta-pulse {
          0% {
            transform: scale(1);
            opacity: 0.7;
          }
          70%,
          100% {
            transform: scale(2.8);
            opacity: 0;
          }
        }
        .peta-map .leaflet-popup-content-wrapper {
          border-radius: 12px;
          box-shadow: 0 8px 28px rgba(12, 12, 15, 0.16);
        }
        .peta-map .leaflet-popup-content {
          margin: 12px 14px;
          font-family: inherit;
        }
        .peta-popup-id {
          font-family: ui-monospace, monospace;
          font-size: 11px;
          color: #71717a;
        }
        .peta-popup-judul {
          margin-top: 2px;
          font-size: 13px;
          font-weight: 600;
          color: #0c0c0f;
        }
        .peta-popup-meta {
          margin-top: 2px;
          font-size: 11.5px;
          color: #52525e;
        }
        .peta-popup-btn {
          margin-top: 9px;
          width: 100%;
          border-radius: 8px;
          background: #0c0c0f;
          padding: 6px 10px;
          font-size: 12px;
          font-weight: 600;
          color: #fff;
        }
        .peta-map .leaflet-popup-content a.peta-popup-maps {
          margin-top: 6px;
          display: block;
          border-radius: 8px;
          border: 1px solid #d4d4d8;
          background: #fff;
          padding: 5px 10px;
          text-align: center;
          font-size: 12px;
          font-weight: 600;
          color: #1a73e8;
          text-decoration: none;
        }
        .peta-map .leaflet-popup-content a.peta-popup-maps:hover {
          background: #f1f6fe;
        }
      `}</style>
    </div>
  );
}

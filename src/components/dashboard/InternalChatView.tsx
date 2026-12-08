"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Search, Send, Users } from "lucide-react";

interface ChannelItem {
  key: string;
  nama: string;
  isGroup: boolean;
  online: boolean;
  unread: number;
  lastMessage: string | null;
  lastAt: string | null;
}

interface ChatMessage {
  id: string;
  senderId: string;
  senderNama: string;
  senderUnit: string;
  message: string;
  createdAt: string;
  mine: boolean;
}

const LIST_POLL_MS = 15_000;
const THREAD_POLL_MS = 4_000;

function timeLabel(iso: string) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Hari ini";
  if (d.toDateString() === yesterday.toDateString()) return "Kemarin";
  return d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" });
}

export function InternalChatView({ onUnreadChange }: { onUnreadChange?: (n: number) => void }) {
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [myUnit, setMyUnit] = useState("");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastAtRef = useRef<string | null>(null);

  const loadChannels = useCallback(async () => {
    try {
      const json = await fetch("/api/internal-chat", { cache: "no-store" }).then((r) => r.json());
      if (!json.ok) throw new Error(json.error);
      setChannels(json.channels);
      setMyUnit(json.myUnit);
      onUnreadChange?.(json.totalUnread);
    } catch {
      // daftar lama tetap ditampilkan; dicoba lagi pada polling berikutnya
    } finally {
      setLoadingList(false);
    }
  }, [onUnreadChange]);

  useEffect(() => {
    loadChannels();
    const id = setInterval(loadChannels, LIST_POLL_MS);
    return () => clearInterval(id);
  }, [loadChannels]);

  const loadThread = useCallback(
    async (key: string, incremental: boolean) => {
      const after = incremental && lastAtRef.current ? `&after=${encodeURIComponent(lastAtRef.current)}` : "";
      const json = await fetch(`/api/internal-chat?channel=${encodeURIComponent(key)}${after}`, {
        cache: "no-store",
      }).then((r) => r.json());
      if (!json.ok) throw new Error(json.error || "Gagal memuat percakapan.");
      const incoming = json.messages as ChatMessage[];
      if (incremental) {
        if (incoming.length === 0) return;
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...incoming.filter((m) => !seen.has(m.id))];
        });
      } else {
        setMessages(incoming);
      }
      if (incoming.length > 0) lastAtRef.current = incoming[incoming.length - 1].createdAt;
    },
    []
  );

  useEffect(() => {
    if (!activeKey) return;
    let cancelled = false;
    lastAtRef.current = null;
    setMessages([]);
    setError(null);
    setLoadingThread(true);
    loadThread(activeKey, false)
      .then(() => loadChannels())
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Gagal memuat percakapan."))
      .finally(() => !cancelled && setLoadingThread(false));
    const id = setInterval(() => {
      if (document.visibilityState === "visible") loadThread(activeKey, true).catch(() => {});
    }, THREAD_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [activeKey, loadThread, loadChannels]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const send = async () => {
    const text = draft.trim();
    if (!text || !activeKey || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/internal-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: activeKey, message: text }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Pesan gagal dikirim.");
      setDraft("");
      await loadThread(activeKey, true);
      loadChannels();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pesan gagal dikirim.");
    } finally {
      setSending(false);
    }
  };

  const active = channels.find((c) => c.key === activeKey) || null;
  const visible = channels.filter((c) => c.nama.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <div className="card overflow-hidden flex h-[calc(100vh-13rem)] min-h-[460px]">
      {/* Daftar percakapan */}
      <div
        className={`w-full md:w-[300px] shrink-0 border-r border-line flex-col ${
          activeKey ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="p-3 border-b border-line">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Cari cabang"
              className="field h-9 pl-8 text-[13px]"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loadingList ? (
            <div className="p-3 space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-12 skeleton rounded-lg" />
              ))}
            </div>
          ) : (
            visible.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setActiveKey(c.key)}
                className={`w-full text-left px-3.5 py-3 flex items-center gap-3 border-b border-line transition-colors ${
                  c.key === activeKey ? "bg-surface-2" : "hover:bg-surface-2/60"
                }`}
              >
                <div className="relative shrink-0">
                  <div className="w-9 h-9 rounded-full bg-surface-3 text-fg-2 text-[11px] font-semibold flex items-center justify-center">
                    {c.isGroup ? <Users className="w-4 h-4" /> : c.nama.replace(/^Cabang\s+/i, "").slice(0, 2).toUpperCase()}
                  </div>
                  {c.online && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-surface" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`text-[13px] truncate ${c.unread ? "font-semibold text-fg" : "font-medium text-fg"}`}>
                      {c.nama}
                    </span>
                    {c.lastAt && <span className="text-[10.5px] text-fg-3 tabular shrink-0">{timeLabel(c.lastAt)}</span>}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className={`text-[11.5px] truncate ${c.unread ? "text-fg" : "text-fg-3"}`}>
                      {c.lastMessage || (c.isGroup ? "Pengumuman dan koordinasi semua unit" : "Belum ada pesan")}
                    </span>
                    {c.unread > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-fg text-[10px] font-semibold flex items-center justify-center tabular shrink-0">
                        {c.unread > 99 ? "99+" : c.unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Percakapan */}
      <div className={`flex-1 min-w-0 flex-col ${activeKey ? "flex" : "hidden md:flex"}`}>
        {!active ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
            <div className="text-[14px] font-semibold text-fg">Pilih percakapan</div>
            <p className="text-[12.5px] text-fg-3 mt-1 max-w-xs">
              Koordinasi langsung dengan Admin Pusat atau cabang lain. Anda masuk sebagai {myUnit || "unit Anda"}.
            </p>
          </div>
        ) : (
          <>
            <div className="h-14 px-4 border-b border-line flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setActiveKey(null)}
                aria-label="Kembali ke daftar"
                className="md:hidden btn-ghost h-8 w-8 p-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold text-fg truncate">{active.nama}</div>
                <div className="text-[11px] text-fg-3">
                  {active.isGroup ? "Terlihat oleh semua unit" : active.online ? "Sedang online" : "Offline"}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1.5 bg-canvas">
              {loadingThread ? (
                <div className="h-full flex items-center justify-center text-fg-3">
                  <Loader2 className="w-4 h-4 animate-spin" />
                </div>
              ) : messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[12.5px] text-fg-3">
                  Belum ada pesan. Mulai percakapan di bawah.
                </div>
              ) : (
                messages.map((m, i) => {
                  const prev = messages[i - 1];
                  const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
                  const showSender = !m.mine && (newDay || !prev || prev.senderId !== m.senderId);
                  return (
                    <div key={m.id}>
                      {newDay && (
                        <div className="text-center text-[10.5px] text-fg-3 py-2">{dayLabel(m.createdAt)}</div>
                      )}
                      <div className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[78%] rounded-2xl px-3 py-2 ${
                            m.mine
                              ? "bg-primary text-primary-fg rounded-br-md"
                              : "bg-surface border border-line text-fg rounded-bl-md"
                          }`}
                        >
                          {showSender && (
                            <div className="text-[10.5px] font-semibold text-fg-2 mb-0.5">
                              {m.senderNama} · {m.senderUnit}
                            </div>
                          )}
                          <div className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">{m.message}</div>
                          <div className={`text-[10px] mt-0.5 text-right tabular ${m.mine ? "opacity-70" : "text-fg-3"}`}>
                            {new Date(m.createdAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {error && <div className="px-4 py-2 text-[12px] text-rose-500 border-t border-line">{error}</div>}

            <div className="p-3 border-t border-line flex items-end gap-2 shrink-0">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                rows={1}
                maxLength={2000}
                placeholder="Tulis pesan. Enter untuk kirim, Shift+Enter baris baru"
                className="field flex-1 min-h-[40px] max-h-32 py-2 text-[13px] resize-none"
              />
              <button
                type="button"
                onClick={send}
                disabled={sending || !draft.trim()}
                className="btn-solid h-10 px-3.5 disabled:opacity-50"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span className="hidden sm:inline">Kirim</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

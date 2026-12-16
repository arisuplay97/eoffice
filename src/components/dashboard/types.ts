export interface DashboardUser {
  id: string;
  username: string;
  nama: string;
  role: string;
  cabangId: string | null;
  cabangNama: string | null;
  canSeeAll: boolean;
  isAdmin: boolean;
  /** Admin Pusat/Super Admin (bukan Hublang). */
  isSuper?: boolean;
}

export interface DashboardTicketRow {
  id: string;
  cabangId: string;
  cabangNama: string;
  cabangKode: string;
  wilayah: string;
  noPelanggan: string;
  namaPelanggan: string;
  noHp: string;
  jenisGangguan: string;
  jenisLabel: string;
  prioritas: string;
  status: string;
  statusLabel: string;
  sumberAduan: string;
  sumberLabel: string;
  sumberCategory: "LANGSUNG" | "WHATSAPP" | "APLIKASI" | "FACEBOOK" | "INSTAGRAM";
  unit: string;
  keterangan: string | null;
  catatan: string | null;
  lokasiDetail: string | null;
  linkMaps: string | null;
  waktuMasuk: string;
  waktuRespons: string | null;
  waktuSelesai: string | null;
  petugasNames: string[];
  fotoCount: number;
  sla: {
    statusCode: string;
    statusLabel: string;
    statusClass: "ok" | "warning" | "late" | "neutral";
    responded: boolean;
    slaJam: number;
    responseHours: number;
    lateHours: number;
    remainingHours: number;
    durasiText: string;
    selisihText: string;
    lamaPengerjaanText: string;
  };
}

export interface BranchSessionItem {
  id: string;
  name: string;
  username: string;
  role: string;
  cabangId: string | null;
  cabang: string;
  isBranchAccount: boolean;
  online: boolean;
  isSelf: boolean;
  lastSeenAt: string | null;
  lastLoginAt: string | null;
  activeTickets: number;
}

export interface BranchRankingItem {
  rank: number;
  id: string;
  kode: string;
  nama: string;
  fullNama: string;
  wilayah: string;
  total: number;
  aktif: number;
  baru: number;
  selesai: number;
  lewatSla: number;
  darurat: number;
  onTimePercent: number;
  resolutionRate: number;
  avgResponseHours: number;
  avgResponseText: string;
  avgResolutionHours: number;
  avgResolutionText: string;
  avgRating: number | null;
  performanceScore: number;
  topDisturbance: string;
  isOnline: boolean;
  lastLoginAt: string | null;
  /** Akun cabang: angka cabang lain tidak dikirim, hanya urutan peringkat. */
  restricted?: boolean;
}

interface VolumeKpi {
  value: number;
  previous: number | null;
  delta: number | null;
  sparkline: number[];
}

export interface DashboardPayload {
  ok: boolean;
  generatedAt: string;
  pulseSignature: string;
  user: DashboardUser;
  kpis: {
    totalConversations: VolumeKpi;
    openConversations: { value: number; delta: number | null };
    waitingForResponse: { value: number; overdueCount: number; nearSlaCount: number };
    resolvedConversations: VolumeKpi & { resolvedFromIncoming: number; resolutionRate: number };
    avgResponseTime: { hours: number; label: string; targetHours: number; onTimePercent: number };
    customerSatisfaction: { percent: number; ratedCount: number; slaCompliance: number };
  };
  workload: {
    new: number;
    notAssigned: number;
    assigned: number;
    inProgress: number;
    pending: number;
    resolved: number;
  };
  conversationTrends: Array<{
    dateKey: string;
    label: string;
    incoming: number;
    outgoing: number;
    resolved: number;
  }>;
  channelDistribution: {
    total: number;
    channels: Array<{ key: string; label: string; count: number; color: string }>;
    otherChannels: { callCenter: number; langsung: number };
  };
  agentPerformance: Array<{
    id: string;
    name: string;
    role: string;
    cabang: string;
    handled: number;
    resolved: number;
    activeCount: number;
    avgResponseHours: number;
    avgResponseText: string;
    resolutionRate: number;
    onTimePercent?: number;
    performanceScore?: number;
  }>;
  recentActivity: Array<{
    id: string;
    actor: string;
    description: string;
    meta: string;
    timestamp: string;
    category: "aduan" | "petugas" | "sistem" | "chat";
    badge: string;
    badgeTone: "blue" | "emerald" | "amber" | "rose" | "violet" | "zinc";
    aduanId?: string;
  }>;
  rightPanel: {
    branchSessions: BranchSessionItem[];
    onlineBranchCount: number;
    onlineTotalCount: number;
    quickInsights: {
      totalCustomersServed: number;
      aduanToday: number;
      resolutionPercent: number;
      slaOnTimePercent: number;
    };
  };
  cards: {
    totalAduan: number;
    aduanAktif: number;
    aduanBaru: number;
    lewatSla: number;
    selesai: number;
    responsAwal: number;
  };
  statusCounts: Record<string, number>;
  dominantDisturbances: Array<{ jenis: string; label: string; count: number }>;
  cabangRanking: BranchRankingItem[];
  branches: Array<{ id: string; kode: string; nama: string; wilayah: string }>;
  tables: {
    fokus: DashboardTicketRow[];
    terbaru: DashboardTicketRow[];
    aduanBaru: DashboardTicketRow[];
    aduanProses: DashboardTicketRow[];
    selesai: DashboardTicketRow[];
  };
  chatAdmin: {
    openCount: number;
    waitingCount: number;
  };
}

export type DashboardSectionKey =
  | "dashboard"
  | "ticketing"
  | "coordination"
  | "map"
  | "feedback"
  | "ranking"
  | "reports"
  | "announcements"
  | "medsos"
  | "integrations"
  | "automation"
  | "settings";

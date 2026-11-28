export interface DashboardUser {
  id: string;
  username: string;
  nama: string;
  role: string;
  cabangId: string | null;
  cabangNama: string | null;
  canSeeAll: boolean;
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

export interface DashboardPayload {
  ok: boolean;
  generatedAt: string;
  pulseSignature: string;
  user: DashboardUser;
  kpis: {
    totalConversations: { value: number; delta: number; sparkline: number[] };
    openConversations: { value: number; delta: number };
    waitingForResponse: { value: number; overdueCount: number; nearSlaCount: number };
    resolvedConversations: { value: number; delta: number; resolutionRate: number; sparkline: number[] };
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
    systemStatus: Array<{
      key: string;
      label: string;
      status: "online" | "standby" | "offline";
      detail: string;
    }>;
    agentsOnline: Array<{
      id: string;
      name: string;
      role: string;
      cabang: string;
      online: boolean;
      activeChats: number;
    }>;
    upcomingTasks: Array<{
      id: string;
      title: string;
      subtitle: string;
      type: "sla_late" | "sla_near" | "high_priority" | "unanswered_chat";
      aduanId?: string;
    }>;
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
  cabangRanking: Array<{
    id: string;
    kode: string;
    nama: string;
    fullNama: string;
    total: number;
    aktif: number;
    selesai: number;
    lewatSla: number;
    onTimePercent: number;
    resolutionRate: number;
    avgResponseHours: number;
    avgResponseText: string;
  }>;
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
  | "conversations"
  | "customers"
  | "ticketing"
  | "agents"
  | "reports"
  | "integrations"
  | "automation";

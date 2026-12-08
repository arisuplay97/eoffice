import { prisma } from "@/lib/prisma";
import { getRuntimeSettingNumber } from "@/lib/settings";

export const CHAT_SLA_DEFAULT_MENIT = 15;

export async function getChatSlaMenit(): Promise<number> {
  const n = await getRuntimeSettingNumber("CHAT_SLA_RESPONS_MENIT", CHAT_SLA_DEFAULT_MENIT);
  return n > 0 ? n : CHAT_SLA_DEFAULT_MENIT;
}

/** Waktu tunggu dihitung dari pesan pelanggan pertama yang belum dibalas, bukan pesan terakhirnya. */
export async function markChatWaiting(queueId: string, at: Date): Promise<void> {
  await prisma.chatAdminQueue.updateMany({
    where: { id: queueId, waitingSince: null },
    data: { waitingSince: at },
  });
}

export function chatReplySlaData(
  queue: { waitingSince: Date | null; firstResponseSec: number | null },
  at: Date
) {
  if (!queue.waitingSince) return {};
  const detik = Math.max(0, Math.round((at.getTime() - queue.waitingSince.getTime()) / 1000));
  return {
    waitingSince: null,
    responseCount: { increment: 1 },
    responseTotalSec: { increment: detik },
    ...(queue.firstResponseSec === null ? { firstResponseSec: detik } : {}),
  };
}

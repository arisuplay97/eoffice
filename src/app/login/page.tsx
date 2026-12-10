import { redirect } from "next/navigation";
import { display } from "@/lib/font-display";
import { Role } from "@prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ROLE_LABELS } from "@/lib/constants";
import LoginClient from "./login-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Masuk — SIAGA TIARA",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: { next?: string };
}) {
  const session = await getSession();
  if (session) {
    const nextPath = searchParams?.next;
    const safeNext =
      nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
        ? nextPath
        : "/dashboard";
    redirect(safeNext);
  }

  // Akun yang dibuat lewat Tambah Akun (mis. Hublang) ikut tampil di pilihan login.
  const akun = await prisma.user
    .findMany({
      where: { aktif: true, role: { not: Role.PETUGAS } },
      select: { username: true, nama: true, role: true, cabang: { select: { nama: true } } },
      orderBy: { nama: "asc" },
    })
    .catch(() => []);
  const accounts = akun.map((a) => ({
    value: a.username,
    label: a.nama,
    cabang: a.role === Role.ADMIN_CABANG,
    roleTag: a.role === Role.ADMIN_CABANG ? a.cabang?.nama || "Cabang" : ROLE_LABELS[a.role] || "Pusat",
  }));

  return (
    <div className={display.variable}>
      <LoginClient accounts={accounts} />
    </div>
  );
}

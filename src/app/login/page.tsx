import { redirect } from "next/navigation";
import { display } from "@/lib/font-display";
import { getSession } from "@/lib/auth";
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

  return (
    <div className={display.variable}>
      <LoginClient />
    </div>
  );
}

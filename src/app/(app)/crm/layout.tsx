import { redirect } from "next/navigation";
import { canAccessCrmInbox, getSession } from "@/lib/auth";

export default async function CrmLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }
  // Strictly Admin-only: Branch accounts cannot access customer chat / CRM
  if (!canAccessCrmInbox(user.role)) {
    redirect("/dashboard");
  }

  return <>{children}</>;
}

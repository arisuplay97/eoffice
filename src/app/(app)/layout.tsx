import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PresenceHeartbeat } from "@/components/PresenceHeartbeat";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-canvas text-fg overflow-x-clip">
      <PresenceHeartbeat />
      {children}
    </div>
  );
}

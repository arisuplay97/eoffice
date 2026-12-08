import { display } from "@/lib/font-display";
import LacakClient from "./lacak-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pantau Aduan — SIAGA TIARA",
  robots: { index: false, follow: false },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f3f6fa",
};

export default function LacakPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { k?: string };
}) {
  return (
    <div className={display.variable}>
      <LacakClient id={decodeURIComponent(params.id).toUpperCase()} k={searchParams.k || ""} />
    </div>
  );
}

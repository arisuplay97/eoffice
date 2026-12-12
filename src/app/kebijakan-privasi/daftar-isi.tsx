"use client";

import { useEffect, useState } from "react";

export default function DaftarIsi({ items }: { items: { id: string; judul: string }[] }) {
  const [aktif, setAktif] = useState(items[0]?.id || "");

  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const terlihat = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (terlihat[0]) setAktif(terlihat[0].target.id);
      },
      { rootMargin: "-96px 0px -60% 0px" }
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);

  return (
    <nav aria-label="Daftar isi">
      <div className="pv-eyebrow">Daftar isi</div>
      <ol className="pv-toc">
        {items.map((i, n) => (
          <li key={i.id}>
            <a href={`#${i.id}`} data-aktif={aktif === i.id}>
              <span className="pv-toc-no">{String(n + 1).padStart(2, "0")}</span>
              {i.judul}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

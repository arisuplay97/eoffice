"use client";

import { useRef } from "react";
import { useTheme } from "@/components/ThemeProvider";

export function ThemeSwitch() {
  const { theme, toggleTheme } = useTheme();
  const scene = useRef<HTMLSpanElement>(null);

  function switchTheme() {
    toggleTheme();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Frames 0–31 switch themes. Frames 31–35 close the eyes while idle.
    scene.current?.animate?.(
      [{ backgroundPositionX: "0%" }, { backgroundPositionX: "var(--eyes-open)" }],
      { duration: 1200, easing: "steps(31, end)" }
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-label="Mode gelap"
      aria-checked={theme === "dark"}
      title={theme === "dark" ? "Beralih ke mode terang" : "Beralih ke mode gelap"}
      className="group flex items-center h-11 w-16 sm:w-[76px] rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      onClick={switchTheme}
    >
      <span
        ref={scene}
        aria-hidden="true"
        className="theme-switch-scene block w-full aspect-[21/10] rounded-full shadow-btn bg-no-repeat motion-safe:transition-transform motion-safe:group-hover:scale-105 motion-safe:group-active:scale-95"
      />
    </button>
  );
}

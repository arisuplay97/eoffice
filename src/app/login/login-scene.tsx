"use client";

import { useEffect, useState } from "react";
import "./login-scene.css";

const GROUND = 278;
const ROAD_Y = 286;
const SOIL_Y = 322;
const PIPE_Y = 374;

const SKIN = "#E5AE87";
const SKIN_SHADE = "#D3976F";

const STEP_DURATION_MS = [3400, 3000, 3200, 3800, 4200];

function Tree({ x, s = 1 }: { x: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${GROUND}) scale(${s})`}>
      <ellipse cx="0" cy="1" rx="14" ry="3" fill="#0B1F33" opacity="0.09" />
      <rect x="-2.2" y="-26" width="4.4" height="26" rx="2" fill="#33435C" />
      <circle cx="-11" cy="-31" r="12" fill="#15473F" />
      <circle cx="11" cy="-30" r="13" fill="#1B5A4E" />
      <circle cx="0" cy="-42" r="18" fill="#21695A" />
      <circle cx="-5" cy="-46" r="7" fill="#F2B56B" opacity="0.28" />
    </g>
  );
}

function StreetLamp({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} ${GROUND})`}>
      <rect x="-2" y="-6" width="4" height="6" rx="1" fill="#73879C" />
      <path
        d="M0 -4 V-68 q0-9 9-9 h9"
        fill="none"
        stroke="#52647F"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <rect x="14" y="-80" width="13" height="5.5" rx="2.7" fill="#33435C" />
      <path d="M15 -74 L-12 0 H54 L26 -74 Z" fill="url(#ls-lamp-cone)" />
      <ellipse cx="20.5" cy="-74" rx="5.5" ry="2.4" fill="#FFE9A8" filter="url(#ls-glow)" />
    </g>
  );
}

/** Pelanggan berhijab memegang HP, menghadap kanan, kaki di y=0 */
function CustomerFigure({ happy }: { happy: boolean }) {
  return (
    <g>
      <ellipse cx="0" cy="1" rx="19" ry="3.2" fill="#0B1F33" opacity="0.12" />
      <rect x="-10" y="-5" width="9" height="5" rx="2.5" fill="#2A3441" />
      <rect x="2" y="-5" width="9" height="5" rx="2.5" fill="#2A3441" />
      {/* Lengan kiri */}
      <path d="M-9 -58 L-13 -35" stroke="#1E7D72" strokeWidth="6.5" strokeLinecap="round" />
      {/* Gamis */}
      <path
        d="M-11 -63 C-14 -40 -16 -18 -17 -3 H17 C16 -18 14 -40 11 -63 Z"
        fill="url(#ls-dress)"
      />
      <path d="M-16.5 -9 H16.5 L17 -3 H-17 Z" fill="#1D796E" />
      {/* Hijab & wajah */}
      <path
        d="M0 -94 c-10 0-15 7.5-15 16 0 6.5-3.2 10.5-5.5 18 h41 c-2.3-7.5-5.5-11.5-5.5-18 0-8.5-5-16-15-16z"
        fill="#F6EFE5"
        stroke="#E4D7C5"
        strokeWidth="1"
      />
      <path d="M-20 -60 h40 l1 4.5 h-42 z" fill="#E9DEC9" />
      <ellipse cx="3" cy="-77" rx="7" ry="8" fill={SKIN} />
      <circle cx="5.5" cy="-78" r="1" fill="#1E293B" />
      {happy ? (
        <path d="M2.5 -73.5 q2.5 2.5 5 0" stroke="#9A5B3E" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M3 -73 h4" stroke="#9A5B3E" strokeWidth="1.1" strokeLinecap="round" />
      )}
      {/* Lengan kanan + HP */}
      <g className="ls-phone-arm">
        <path
          d="M9 -57 L16 -45 L25 -56"
          stroke="#2AA193"
          strokeWidth="6.5"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <g transform="rotate(14 26 -64)">
          <rect x="22" y="-73" width="10" height="17" rx="2.4" fill="#1E293B" />
          <rect x="23.4" y="-70.8" width="7.2" height="12" rx="1.2" fill="#7DD3FC" />
          <path d="M24.8 -67 h4.4 M24.8 -64 h3" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" />
        </g>
        <circle cx="25.5" cy="-56" r="3.3" fill={SKIN} />
      </g>
    </g>
  );
}

/** Petugas lapangan PDAM, menghadap kiri, kaki di y=0 */
function OfficerFigure({ pose }: { pose: "walk" | "stand" | "repair" }) {
  const isWalk = pose === "walk";
  return (
    <g>
      <ellipse cx="0" cy="1" rx="17" ry="3" fill="#0B1F33" opacity="0.12" />
      {/* Kaki */}
      <g className={isWalk ? "ls-leg-b" : undefined}>
        <rect x="1" y="-39" width="7.5" height="36" rx="3.2" fill="#152E4D" />
        <rect x="-2" y="-5" width="12" height="5" rx="2.2" fill="#0F172A" />
      </g>
      <g className={isWalk ? "ls-leg-a" : undefined}>
        <rect x="-7.5" y="-39" width="7.5" height="36" rx="3.2" fill="#1D3E66" />
        <rect x="-11" y="-5" width="12" height="5" rx="2.2" fill="#0F172A" />
      </g>
      {/* Lengan belakang */}
      {pose !== "repair" && (
        <path d="M7 -63 L10 -44" stroke="#1E5590" strokeWidth="6" strokeLinecap="round" />
      )}
      {/* Rompi / seragam */}
      <rect x="-11" y="-70" width="22" height="35" rx="7" fill="url(#ls-uniform)" />
      {/* Garis reflektif keselamatan */}
      <rect x="-11" y="-53" width="22" height="4.2" fill="#FACC15" />
      <rect x="-6" y="-70" width="3.2" height="17" fill="#FACC15" />
      <rect x="3.5" y="-70" width="3.2" height="17" fill="#FACC15" />
      {/* Leher & kepala */}
      <rect x="-2.8" y="-75" width="5.6" height="7" fill={SKIN_SHADE} />
      <circle cx="-0.5" cy="-82" r="8.6" fill={SKIN} />
      <circle cx="-4" cy="-83" r="1" fill="#1E293B" />
      {/* Helm proyek */}
      <path d="M-10.5 -83 a10 10 0 0 1 20 0 z" fill="#F59E0B" />
      <path d="M-6 -91 a7 5 0 0 1 8 0" fill="none" stroke="#FDE68A" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="-14.5" y="-84.5" width="16.5" height="3.2" rx="1.6" fill="#D97706" />

      {pose === "walk" && (
        <>
          <path d="M-6 -63 L-11 -45" stroke="#2D74BC" strokeWidth="6" strokeLinecap="round" />
          <circle cx="-11.5" cy="-42.5" r="3" fill={SKIN} />
          {/* Kotak perkakas */}
          <rect x="3" y="-44" width="16" height="11" rx="2.2" fill="#DC2626" />
          <rect x="3" y="-40" width="16" height="2.2" fill="#991B1B" />
          <path d="M7 -44 v-3 h8 v3" fill="none" stroke="#7F1D1D" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}

      {pose === "stand" && (
        <>
          <path
            d="M-6 -63 L-10 -50 L-19 -52"
            stroke="#2D74BC"
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Tablet / clipboard pencatatan */}
          <rect x="-31" y="-64" width="14" height="18" rx="2" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />
          <rect x="-27.5" y="-66" width="7" height="3.5" rx="1" fill="#475569" />
          <path d="M-28 -58 h8 M-28 -54 h8 M-28 -50 h5" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="-19" cy="-52" r="3" fill={SKIN} />
        </>
      )}

      {pose === "repair" && (
        <>
          <path
            d="M-6 -63 L-16 -51 L-27 -44"
            stroke="#2D74BC"
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g transform="translate(-27 -44)">
            <g className="ls-wrench-turn">
              <rect x="-22" y="-2.4" width="24" height="4.8" rx="2.4" fill="#64748B" />
              <path d="M-28 -6.5 a6.5 6.5 0 1 0 0 13 l4.2-3.2 v-6.6 z" fill="#475569" />
            </g>
            {/* Percikan kerja */}
            <g className="ls-spark" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round">
              <path d="M-32 -10 L-36 -14" />
              <path d="M-34 0 L-39 0" />
              <path d="M-31 9 L-35 13" />
            </g>
          </g>
          <circle cx="-27" cy="-44" r="3" fill={SKIN} />
        </>
      )}
    </g>
  );
}

export function LoginScene() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      setStep(4);
      return;
    }
    const t = window.setTimeout(() => {
      setStep((s) => (s + 1) % STEP_DURATION_MS.length);
    }, STEP_DURATION_MS[step]);
    return () => window.clearTimeout(t);
  }, [step]);

  const showReportBubble = step === 0 || step === 1;
  const showSignalArc = step >= 1 && step <= 2;
  const showOfficePing = step === 1 || step === 2;
  const truckDispatched = step >= 2;
  const truckMoving = step === 2;
  const showCrew = step === 3 || step === 4;
  const isRepairing = step === 3;
  const isFixed = step === 4;
  const showWalkOfficer = step === 2;
  const showStandOfficer = step === 3 || step === 4;

  return (
    <div className="ls-wrap -mx-5 sm:-mx-9 lg:mx-0">
      <svg
        className="ls-svg"
        viewBox="0 0 1152 720"
        preserveAspectRatio="xMinYMax slice"
        role="img"
        aria-label="Ilustrasi alur layanan SIAGA TIARA: pelanggan melapor, kantor PDAM meneruskan, regu memperbaiki pipa, air mengalir normal"
      >
        <defs>
          <linearGradient id="ls-sky" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="505">
            <stop offset="0%" stopColor="#050F24" />
            <stop offset="42%" stopColor="#0E2548" />
            <stop offset="70%" stopColor="#2A3F78" />
            <stop offset="86%" stopColor="#8A5F8E" />
            <stop offset="95%" stopColor="#E98F6C" />
            <stop offset="100%" stopColor="#FFC98A" />
          </linearGradient>
          <radialGradient id="ls-sun" gradientUnits="userSpaceOnUse" cx="470" cy="500" r="420">
            <stop offset="0%" stopColor="#FFD9A0" stopOpacity="0.75" />
            <stop offset="40%" stopColor="#F59B7A" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#F59B7A" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ls-mountain" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2A3A6E" />
            <stop offset="100%" stopColor="#5A5488" />
          </linearGradient>
          <linearGradient id="ls-hills" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#14284E" />
            <stop offset="100%" stopColor="#1C3460" />
          </linearGradient>
          <linearGradient id="ls-soil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#16233D" />
            <stop offset="45%" stopColor="#0F1A30" />
            <stop offset="100%" stopColor="#070E1D" />
          </linearGradient>
          <linearGradient id="ls-lamp-cone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFE3A3" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FFE3A3" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ls-beam" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFF1B8" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#FFF1B8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ls-tank" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F4F8FD" />
            <stop offset="100%" stopColor="#B9C9DF" />
          </linearGradient>
          <filter id="ls-blur-lg" filterUnits="userSpaceOnUse" x="-50" y="250" width="1450" height="260">
            <feGaussianBlur stdDeviation="9" />
          </filter>
          <filter id="ls-glow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="3.2" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <linearGradient id="ls-pipe-water" gradientUnits="userSpaceOnUse" x1="0" y1={PIPE_Y - 8} x2="0" y2={PIPE_Y + 8}>
            <stop offset="0%" stopColor="#9BE3FF" />
            <stop offset="50%" stopColor="#35B6F5" />
            <stop offset="100%" stopColor="#1677D4" />
          </linearGradient>
          <linearGradient id="ls-pipe-dry" gradientUnits="userSpaceOnUse" x1="0" y1={PIPE_Y - 8} x2="0" y2={PIPE_Y + 8}>
            <stop offset="0%" stopColor="#6C7D96" />
            <stop offset="100%" stopColor="#3F4E66" />
          </linearGradient>
          <linearGradient id="ls-dress" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2FA99B" />
            <stop offset="100%" stopColor="#218478" />
          </linearGradient>
          <linearGradient id="ls-uniform" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2E75C1" />
            <stop offset="100%" stopColor="#1B5596" />
          </linearGradient>
          <linearGradient id="ls-office-glass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFE7AE" />
            <stop offset="100%" stopColor="#FFB45E" />
          </linearGradient>
          <filter id="ls-card-shadow" x="-15%" y="-15%" width="130%" height="145%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#0B2A4A" floodOpacity="0.14" />
          </filter>
        </defs>

        {/* Langit & sinar pagi */}
        <rect x="0" y="0" width="1152" height="505" fill="url(#ls-sky)" />
        <rect x="0" y="0" width="1152" height="505" fill="url(#ls-sun)" />
        <g fill="#FFFFFF">
          <circle key="0" className="ls-star" cx="53" cy="17" r="0.7" style={{ animationDelay: "0.00s" }} />
          <circle key="1" className="ls-star" cx="250" cy="106" r="1.4" style={{ animationDelay: "0.45s" }} />
          <circle key="2" className="ls-star" cx="447" cy="195" r="1.1" style={{ animationDelay: "0.90s" }} />
          <circle key="3" className="ls-star" cx="644" cy="284" r="0.8" style={{ animationDelay: "1.35s" }} />
          <circle key="4" className="ls-star" cx="841" cy="43" r="1.5" style={{ animationDelay: "1.80s" }} />
          <circle key="5" className="ls-star" cx="1038" cy="132" r="1.2" style={{ animationDelay: "2.25s" }} />
          <circle key="6" className="ls-star" cx="83" cy="221" r="0.9" style={{ animationDelay: "2.70s" }} />
          <circle key="7" className="ls-star" cx="280" cy="310" r="1.6" style={{ animationDelay: "3.15s" }} />
          <circle key="8" className="ls-star" cx="477" cy="69" r="1.3" style={{ animationDelay: "3.60s" }} />
          <circle key="9" className="ls-star" cx="674" cy="158" r="1.0" style={{ animationDelay: "0.00s" }} />
          <circle key="10" className="ls-star" cx="871" cy="247" r="0.7" style={{ animationDelay: "0.45s" }} />
          <circle key="11" className="ls-star" cx="1068" cy="6" r="1.4" style={{ animationDelay: "0.90s" }} />
          <circle key="12" className="ls-star" cx="113" cy="95" r="1.1" style={{ animationDelay: "1.35s" }} />
          <circle key="13" className="ls-star" cx="310" cy="184" r="0.8" style={{ animationDelay: "1.80s" }} />
          <circle key="14" className="ls-star" cx="507" cy="273" r="1.5" style={{ animationDelay: "2.25s" }} />
          <circle key="15" className="ls-star" cx="704" cy="32" r="1.2" style={{ animationDelay: "2.70s" }} />
          <circle key="16" className="ls-star" cx="901" cy="121" r="0.9" style={{ animationDelay: "3.15s" }} />
          <circle key="17" className="ls-star" cx="1098" cy="210" r="1.6" style={{ animationDelay: "3.60s" }} />
          <circle key="18" className="ls-star" cx="143" cy="299" r="1.3" style={{ animationDelay: "0.00s" }} />
          <circle key="19" className="ls-star" cx="340" cy="58" r="1.0" style={{ animationDelay: "0.45s" }} />
          <circle key="20" className="ls-star" cx="537" cy="147" r="0.7" style={{ animationDelay: "0.90s" }} />
          <circle key="21" className="ls-star" cx="734" cy="236" r="1.4" style={{ animationDelay: "1.35s" }} />
          <circle key="22" className="ls-star" cx="931" cy="325" r="1.1" style={{ animationDelay: "1.80s" }} />
          <circle key="23" className="ls-star" cx="1128" cy="84" r="0.8" style={{ animationDelay: "2.25s" }} />
          <circle key="24" className="ls-star" cx="173" cy="173" r="1.5" style={{ animationDelay: "2.70s" }} />
          <circle key="25" className="ls-star" cx="370" cy="262" r="1.2" style={{ animationDelay: "3.15s" }} />
          <circle key="26" className="ls-star" cx="567" cy="21" r="0.9" style={{ animationDelay: "3.60s" }} />
          <circle key="27" className="ls-star" cx="764" cy="110" r="1.6" style={{ animationDelay: "0.00s" }} />
          <circle key="28" className="ls-star" cx="961" cy="199" r="1.3" style={{ animationDelay: "0.45s" }} />
          <circle key="29" className="ls-star" cx="6" cy="288" r="1.0" style={{ animationDelay: "0.90s" }} />
          <circle key="30" className="ls-star" cx="203" cy="47" r="0.7" style={{ animationDelay: "1.35s" }} />
          <circle key="31" className="ls-star" cx="400" cy="136" r="1.4" style={{ animationDelay: "1.80s" }} />
          <circle key="32" className="ls-star" cx="597" cy="225" r="1.1" style={{ animationDelay: "2.25s" }} />
          <circle key="33" className="ls-star" cx="794" cy="314" r="0.8" style={{ animationDelay: "2.70s" }} />
          <circle key="34" className="ls-star" cx="991" cy="73" r="1.5" style={{ animationDelay: "3.15s" }} />
          <circle key="35" className="ls-star" cx="36" cy="162" r="1.2" style={{ animationDelay: "3.60s" }} />
          <circle key="36" className="ls-star" cx="233" cy="251" r="0.9" style={{ animationDelay: "0.00s" }} />
          <circle key="37" className="ls-star" cx="430" cy="10" r="1.6" style={{ animationDelay: "0.45s" }} />
          <circle key="38" className="ls-star" cx="627" cy="99" r="1.3" style={{ animationDelay: "0.90s" }} />
          <circle key="39" className="ls-star" cx="824" cy="188" r="1.0" style={{ animationDelay: "1.35s" }} />
          <circle key="40" className="ls-star" cx="1021" cy="277" r="0.7" style={{ animationDelay: "1.80s" }} />
          <circle key="41" className="ls-star" cx="66" cy="36" r="1.4" style={{ animationDelay: "2.25s" }} />
          <circle key="42" className="ls-star" cx="263" cy="125" r="1.1" style={{ animationDelay: "2.70s" }} />
          <circle key="43" className="ls-star" cx="460" cy="214" r="0.8" style={{ animationDelay: "3.15s" }} />
          <circle key="44" className="ls-star" cx="657" cy="303" r="1.5" style={{ animationDelay: "3.60s" }} />
          <circle key="45" className="ls-star" cx="854" cy="62" r="1.2" style={{ animationDelay: "0.00s" }} />
        </g>
        {/* Bulan sabit */}
        <g filter="url(#ls-glow)">
          <path d="M642 96 a30 30 0 1 0 26 44 a24 24 0 1 1 -26 -44 z" fill="#FFF3D0" />
        </g>
        <g transform="translate(0 257) scale(0.875)">

        {/* Siluet Gunung Rinjani di kejauhan */}
        <path
          d="M0 245 L110 176 L195 204 L315 112 L428 192 L525 148 L650 202 L800 164 L930 212 L1060 150 L1200 206 L1320 178 V278 H0 Z"
          fill="url(#ls-mountain)"
        />
        <path
          d="M286 135 L315 112 L347 136 L328 144 L315 132 L301 142 Z"
          fill="#FFD2B8"
          opacity="0.55"
        />
        <path d="M0 262 L150 214 L300 240 L470 196 L640 244 L820 208 L1000 246 L1160 214 L1320 240 V278 H0 Z" fill="#1F3466" opacity="0.9" />

        {/* Perbukitan hijau lembut */}
        <path
          d="M0 248 Q160 208 320 242 T660 232 T1000 246 T1320 236 V278 H0 Z"
          fill="url(#ls-hills)"
        />

        {/* Awan bervolume */}
        <g transform="translate(330 -70)"><g className="ls-cloud-a" fill="#F7B79A" opacity="0.28">
          <ellipse cx="148" cy="64" rx="34" ry="12" />
          <circle cx="132" cy="57" r="14" />
          <circle cx="154" cy="52" r="18" />
          <circle cx="172" cy="60" r="11" />
        </g></g>
        <g transform="translate(120 -170)"><g className="ls-cloud-b" fill="#C9B3E6" opacity="0.22">
          <ellipse cx="592" cy="52" rx="30" ry="10" />
          <circle cx="578" cy="46" r="12" />
          <circle cx="598" cy="42" r="15" />
          <circle cx="614" cy="49" r="10" />
        </g></g>

        {/* Pepohonan & lampu jalan */}
        <Tree x={42} s={0.95} />
        <Tree x={274} s={0.82} />
        <Tree x={548} s={0.86} />
        <Tree x={800} s={0.95} />
        <StreetLamp x={244} />
        <StreetLamp x={516} />

        {/* Lingkungan di sisi kanan */}
        <g>
          <rect x="880" y="206" width="104" height="72" rx="4" fill="#C7D3E8" stroke="#8698B8" strokeWidth="1.4" />
          <path d="M870 210 L932 176 L994 210 Z" fill="#2B9A8E" />
          <rect x="896" y="226" width="26" height="22" rx="3" fill="url(#ls-office-glass)" />
          <rect x="942" y="238" width="24" height="40" rx="3" fill="#6F8AA6" />
          <rect x="1090" y="190" width="120" height="88" rx="4" fill="#C7D3E8" stroke="#8698B8" strokeWidth="1.4" />
          <path d="M1080 194 L1150 156 L1220 194 Z" fill="#1E4B7A" />
          <rect x="1106" y="212" width="28" height="24" rx="3" fill="url(#ls-office-glass)" />
          <rect x="1166" y="212" width="28" height="24" rx="3" fill="url(#ls-office-glass)" />
          <rect x="1136" y="244" width="26" height="34" rx="3" fill="#6F8AA6" />
        </g>
        <Tree x={846} s={0.9} />
        <Tree x={1030} />
        <Tree x={1256} s={0.88} />
        <StreetLamp x={1010} />
        <StreetLamp x={1236} />

        {/* Rumah warga pengganti menara */}
        <g>
          <rect x="676" y="212" width="96" height="66" rx="4" fill="#C7D3E8" stroke="#8698B8" strokeWidth="1.4" />
          <path d="M666 216 L724 182 L782 216 Z" fill="#1E4B7A" />
          <rect x="690" y="230" width="26" height="22" rx="3" fill="url(#ls-office-glass)" />
          <rect x="734" y="240" width="24" height="38" rx="3" fill="#6F8AA6" />
        </g>

        {/* Rumah Pelanggan (kiri) */}
        <g transform="translate(56 0)">
          {/* Dinding */}
          <rect x="0" y="168" width="152" height="110" rx="5" fill="#C7D3E8" stroke="#8698B8" strokeWidth="1.4" />
          {/* Atap pelana tropis */}
          <path d="M-14 172 L76 126 L166 172 Z" fill="#1E4B7A" />
          <path d="M-14 172 L76 126 L76 135 L-5 176 Z" fill="#2A629A" />
          <rect x="-6" y="168" width="164" height="6" rx="2" fill="#163A61" />
          {/* Jendela atas */}
          <rect x="16" y="186" width="32" height="26" rx="3" fill="url(#ls-office-glass)" stroke="#F6C57A" />
          <rect x="60" y="186" width="32" height="26" rx="3" fill="url(#ls-office-glass)" stroke="#F6C57A" />
          <rect x="104" y="186" width="32" height="26" rx="3" fill="url(#ls-office-glass)" stroke="#F6C57A" />
          {/* Kanopi teras */}
          <path d="M8 224 H144 L152 238 H0 Z" fill="#2B9A8E" />
          <path d="M8 224 H144 L146 228 H6 Z" fill="#3AB3A6" />
          {/* Jendela & pintu bawah */}
          <rect x="18" y="246" width="44" height="26" rx="3" fill="url(#ls-office-glass)" stroke="#F6C57A" />
          <rect x="96" y="236" width="32" height="42" rx="3" fill="#6F8AA6" />
          <circle cx="122" cy="258" r="2" fill="#FDE68A" />
        </g>

        {/* Kantor PDAM TIARA (tengah) */}
        <g transform="translate(300 0)">
          <rect x="0" y="132" width="196" height="146" rx="6" fill="#CFDAEC" stroke="#8698B8" strokeWidth="1.5" />
          {/* Header bangunan biru PDAM */}
          <path d="M0 138 a6 6 0 0 1 6-6 h184 a6 6 0 0 1 6 6 v26 H0 Z" fill="#0B5CAB" />
          <rect x="0" y="160" width="196" height="4" fill="#084685" />
          <text
            x="98"
            y="151"
            textAnchor="middle"
            fontSize="12.5"
            fontWeight="800"
            fill="#FFFFFF"
            letterSpacing="2"
            fontFamily="var(--font-display), system-ui, sans-serif"
          >
            PDAM TIARA
          </text>
          {/* Jendela kaca lantai 2 & 1 */}
          {[14, 50, 86, 122, 158].map((wx) => (
            <rect key={`r1-${wx}`} x={wx} y="176" width="24" height="24" rx="2.5" fill="url(#ls-office-glass)" />
          ))}
          {[14, 50, 122, 158].map((wx) => (
            <rect key={`r2-${wx}`} x={wx} y="212" width="24" height="24" rx="2.5" fill="url(#ls-office-glass)" />
          ))}
          {/* Pintu lobi */}
          <rect x="78" y="216" width="40" height="62" rx="3" fill="#0B5CAB" />
          <path d="M98 216 v62" stroke="#5EA6E8" strokeWidth="1.6" />
          <rect x="70" y="208" width="56" height="7" rx="2.5" fill="#B8CDE2" />

          {/* Antena & radar ping saat laporan diterima */}
          <path d="M98 132 V114" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="98" cy="112" r="4" fill={showOfficePing ? "#EF4444" : "#64748B"} />
          {showOfficePing && (
            <g>
              <circle cx="98" cy="112" r="10" fill="none" stroke="#7DD3FC" strokeWidth="2" className="ls-radar-ring" />
              <circle cx="98" cy="112" r="10" fill="none" stroke="#38BDF8" strokeWidth="1.6" className="ls-radar-ring-2" />
            </g>
          )}
        </g>

        {/* Trotoar, jalan beraspal, & penampang tanah */}
        <rect x="0" y={GROUND} width="1320" height="8" fill="#4A5D7E" />
        <rect x="0" y={ROAD_Y} width="1320" height="36" fill="#1D2B45" />
        <rect x="0" y={ROAD_Y} width="1320" height="3" fill="#131F35" />
        <path
          d={`M0 ${ROAD_Y + 18} H1320`}
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeDasharray="24 18"
          opacity="0.5"
        />
        <rect x="0" y={SOIL_Y} width="1320" height={532 - SOIL_Y} fill="url(#ls-soil)" />
        <rect x="0" y={SOIL_Y} width="1320" height="5" fill="#2C3D5C" />
        {/* Tekstur lapisan tanah */}
        <g fill="#22324E" opacity="0.9">
          <rect x="44" y="344" width="46" height="7" rx="3.5" />
          <rect x="295" y="402" width="64" height="7" rx="3.5" />
          <rect x="470" y="338" width="40" height="7" rx="3.5" />
          <rect x="712" y="400" width="52" height="7" rx="3.5" />
          <rect x="120" y="470" width="70" height="7" rx="3.5" />
          <rect x="420" y="486" width="48" height="7" rx="3.5" />
          <rect x="640" y="462" width="60" height="7" rx="3.5" />
          <rect x="900" y="346" width="50" height="7" rx="3.5" />
          <rect x="1010" y="452" width="66" height="7" rx="3.5" />
          <rect x="1200" y="404" width="54" height="7" rx="3.5" />
        </g>

        {/* Lubang galian perbaikan di bawah jalan */}
        <g
          className="ls-anim-group"
          style={{ opacity: showCrew ? 1 : 0 }}
        >
          <rect x="526" y={SOIL_Y} width="106" height="86" rx="4" fill="#0A1426" stroke="#3D5273" strokeWidth="1.5" />
          <rect x="526" y={SOIL_Y} width="106" height="8" fill="#1B2B47" />
        </g>

        {/* PIPA BAWAH TANAH */}
        {/* Pipa kering (hilir dari titik bocor ke rumah pelanggan) */}
        <g fill="none" strokeLinecap="round">
          <path d={`M196 ${PIPE_Y} H1320`} stroke="url(#ls-pipe-dry)" strokeWidth="16" />
          <path d={`M196 ${PIPE_Y - 4} H1320`} stroke="#A9B8CE" strokeWidth="2.5" opacity="0.45" />
          <path d={`M196 ${PIPE_Y + 6} V${GROUND - 24}`} stroke="#5D6E88" strokeWidth="8" />

          {/* Bagian hulu (dari menara air sampai titik bocor 566) selalu berair */}
          <path d={`M566 ${PIPE_Y} H1320`} stroke="#38BDF8" strokeWidth="30" opacity="0.5" filter="url(#ls-blur-lg)" />
          <path
            pathLength={100}
            className="ls-pipe-fill"
            d={`M566 ${PIPE_Y} H196`}
            stroke="#38BDF8"
            strokeWidth="30"
            opacity="0.5"
            filter="url(#ls-blur-lg)"
            style={{ strokeDashoffset: isFixed ? 0 : 100 }}
          />
          <path d={`M566 ${PIPE_Y} H1320`} stroke="url(#ls-pipe-water)" strokeWidth="16" />
          <path d={`M566 ${PIPE_Y - 4} H1320`} stroke="#E6F8FF" strokeWidth="2.5" opacity="0.8" />
          <path
            className="ls-water-flow"
            d={`M1320 ${PIPE_Y} H566`}
            stroke="#E0F2FE"
            strokeWidth="3.2"
            strokeDasharray="12 16"
          />

          {/* Bagian hilir terisi air saat selesai diperbaiki (step === 4) */}
          <path
            pathLength={100}
            className="ls-pipe-fill"
            d={`M566 ${PIPE_Y} H196`}
            stroke="url(#ls-pipe-water)"
            strokeWidth="16"
            style={{ strokeDashoffset: isFixed ? 0 : 100 }}
          />
          <path
            pathLength={100}
            className="ls-riser-fill"
            d={`M196 ${PIPE_Y + 6} V${GROUND - 24}`}
            stroke="#2A84D6"
            strokeWidth="8"
            style={{ strokeDashoffset: isFixed ? 0 : 100 }}
          />
          {isFixed && (
            <path
              className="ls-water-flow"
              d={`M566 ${PIPE_Y} H196`}
              stroke="#E0F2FE"
              strokeWidth="3.2"
              strokeDasharray="12 16"
            />
          )}
        </g>

        {/* Sambungan flens pipa */}
        <g fill="#8FB2DD">
          {[280, 390, 488, 646, 790, 930, 1070, 1210].map((fx) => (
            <rect key={fx} x={fx} y={PIPE_Y - 11} width="7" height="22" rx="2" />
          ))}
        </g>

        {/* Titik Bocor (menyemprot saat step < 4) */}
        <g className="ls-anim-group" style={{ opacity: isFixed ? 0 : 1 }}>
          {/* Genangan di bawah pipa */}
          <ellipse cx="566" cy={PIPE_Y + 18} rx="34" ry="5" fill="#38BDF8" opacity="0.7" />
          <ellipse cx="566" cy={PIPE_Y + 18} rx="24" ry="3.5" fill="none" stroke="#E0F2FE" strokeWidth="1.5" className="ls-puddle-ripple" />
          {/* Semprotan air dinamis */}
          <g fill="#7DD3FC" filter="url(#ls-glow)">
            <circle className="ls-spray-drop" cx="566" cy={PIPE_Y - 8} r="3.6" style={{ ["--dx" as string]: "-18px", ["--dy" as string]: "-34px" }} />
            <circle className="ls-spray-drop ls-spray-b" cx="566" cy={PIPE_Y - 8} r="3" style={{ ["--dx" as string]: "-4px", ["--dy" as string]: "-42px" }} />
            <circle className="ls-spray-drop ls-spray-c" cx="566" cy={PIPE_Y - 8} r="3.4" style={{ ["--dx" as string]: "14px", ["--dy" as string]: "-36px" }} />
            <circle className="ls-spray-drop ls-spray-d" cx="566" cy={PIPE_Y - 8} r="2.6" style={{ ["--dx" as string]: "22px", ["--dy" as string]: "-26px" }} />
          </g>
        </g>

        {/* Klem Perbaikan Kuningan (muncul saat step === 4) */}
        <g
          className="ls-pop"
          style={{
            opacity: isFixed ? 1 : 0,
            transform: isFixed ? "scale(1)" : "scale(0.65)",
          }}
        >
          <rect x="554" y={PIPE_Y - 12} width="24" height="24" rx="4" fill="#F5B82E" stroke="#C98A12" strokeWidth="1.5" />
          <path d={`M561 ${PIPE_Y - 12} v24 M571 ${PIPE_Y - 12} v24`} stroke="#C98A12" strokeWidth="1.8" />
          <circle cx="566" cy={PIPE_Y - 16} r="4" fill="#FEF08A" className="ls-clamp-glint" />
        </g>

        {/* Keran & Ember di depan rumah pelanggan */}
        <g>
          <path
            d={`M196 ${GROUND - 24} h16 v7`}
            stroke="#6F859C"
            strokeWidth="5.5"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="189" y={GROUND - 34} width="14" height="5.5" rx="2.7" fill="#DC2626" />
          {/* Aliran air dari keran saat normal */}
          <g className="ls-anim-group" style={{ opacity: isFixed ? 1 : 0 }}>
            <path
              className="ls-tap-stream"
              d={`M212 ${GROUND - 15} v14`}
              stroke="#3898EC"
              strokeWidth="4"
              strokeDasharray="6 4"
              strokeLinecap="round"
            />
            <circle cx="208" cy={GROUND - 14} r="2" fill="#7DD3FC" className="ls-bucket-splash" />
            <circle cx="216" cy={GROUND - 14} r="1.8" fill="#7DD3FC" className="ls-bucket-splash" />
          </g>
          {/* Ember */}
          <path d={`M201 ${GROUND} l3-16 h16 l3 16 Z`} fill="#3B8FD6" />
          <path d={`M203 ${GROUND - 16} h18`} stroke="#1D6BB3" strokeWidth="2" strokeLinecap="round" />
        </g>

        {/* Pelanggan di depan rumah */}
        <g transform={`translate(242 ${GROUND + 4}) scale(0.84)`}>
          <CustomerFigure happy={isFixed} />
        </g>

        {/* Balon Laporan dari HP Pelanggan */}
        <g transform="translate(262 154)" filter="url(#ls-card-shadow)">
          <g
            className="ls-pop"
            style={{
              opacity: showReportBubble ? 1 : 0,
              transform: showReportBubble ? "translateY(0) scale(1)" : "translateY(8px) scale(0.75)",
            }}
          >
            <path
              d="M10 0 h74 a10 10 0 0 1 10 10 v20 a10 10 0 0 1-10 10 H22 l-10 9 v-9 H10 a10 10 0 0 1-10-10 V10 a10 10 0 0 1 10-10 Z"
              fill="#FFFFFF"
              stroke="#CBD8E6"
              strokeWidth="1.2"
            />
            <circle cx="17" cy="20" r="5" fill="#EF4444" />
            <path d="M29 15 h52 M29 25 h36" stroke="#94A3B8" strokeWidth="3.2" strokeLinecap="round" />
          </g>
        </g>

        {/* Sinyal melengkung dari pelanggan ke Kantor PDAM TIARA */}
        <path
          pathLength={100}
          className="ls-arc-draw"
          d="M270 194 C298 98 352 84 394 112"
          fill="none"
          stroke="#7DD3FC"
          strokeWidth="2.8"
          filter="url(#ls-glow)"
          strokeLinecap="round"
          style={{
            strokeDashoffset: showSignalArc ? 0 : 100,
            opacity: showSignalArc ? 1 : 0,
          }}
        />

        {/* Lencana Centang Hijau saat Selesai */}
        <g transform="translate(224 146)" filter="url(#ls-card-shadow)">
          <g
            className="ls-pop"
            style={{
              opacity: isFixed ? 1 : 0,
              transform: isFixed ? "scale(1)" : "scale(0.5)",
            }}
          >
            <circle cx="18" cy="18" r="18" fill="#10B981" />
            <path
              d="M10 18.5 l5.5 5.5 11-12"
              stroke="#FFFFFF"
              strokeWidth="3.4"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>

        {/* Rambu Pengaman & Petugas Perbaikan di Galian */}
        <g className="ls-anim-group" style={{ opacity: showCrew ? 1 : 0 }}>
          {/* Barikade merah-putih */}
          <rect x="520" y={GROUND - 25} width="118" height="11" rx="2.5" fill="#FFFFFF" stroke="#B6C6D8" />
          <path
            d={`M532 ${GROUND - 25} l-7 11 M552 ${GROUND - 25} l-7 11 M572 ${GROUND - 25} l-7 11 M592 ${GROUND - 25} l-7 11 M612 ${GROUND - 25} l-7 11 M632 ${GROUND - 25} l-7 11`}
            stroke="#EF4444"
            strokeWidth="5"
          />
          <path d={`M526 ${GROUND - 14} v14 M632 ${GROUND - 14} v14`} stroke="#74889E" strokeWidth="3" />
          {/* Traffic cone */}
          <path d={`M646 ${GROUND + 8} l7-24 h4 l7 24 Z`} fill="#F97316" />
          <rect x="650" y={GROUND - 6} width="10" height="3.2" fill="#FFFFFF" />
          {/* Petugas memperbaiki pipa */}
          <g transform={`translate(604 ${PIPE_Y + 31}) scale(0.72)`}>
            <OfficerFigure pose={isRepairing ? "repair" : "stand"} />
          </g>
        </g>

        {/* Mobil Layanan SIAGA TIARA */}
        <g
          className="ls-truck-move"
          style={{
            transform: truckDispatched ? "translateX(126px)" : "translateX(0px)",
          }}
        >
          <g className={truckMoving ? "ls-truck-bob" : undefined}>
            <g transform={`translate(344 ${ROAD_Y + 26}) scale(0.84)`}>
              <ellipse cx="86" cy="4" rx="96" ry="5" fill="#0B1F33" opacity="0.3" />
              {/* Tangki air */}
              <rect x="6" y="-26" width="100" height="6" rx="2" fill="#475569" />
              <rect x="-4" y="-76" width="116" height="52" rx="26" fill="url(#ls-tank)" stroke="#8698B8" strokeWidth="1.4" />
              <rect x="-4" y="-56" width="116" height="15" fill="#0B5CAB" />
              <text
                x="54"
                y="-45"
                textAnchor="middle"
                fontSize="9"
                fontWeight="800"
                fill="#FFFFFF"
                letterSpacing="1.6"
                fontFamily="var(--font-display), system-ui, sans-serif"
              >
                AIR BERSIH
              </text>
              <rect x="16" y="-71" width="76" height="4.5" rx="2.2" fill="#FFFFFF" opacity="0.75" />
              <rect x="42" y="-83" width="24" height="8" rx="3" fill="#8698B8" />
              <path d="M22 -76 v52 M84 -76 v52" stroke="#8698B8" strokeWidth="1.6" opacity="0.7" />
              <rect x="-11" y="-34" width="9" height="7" rx="2" fill="#64748B" />
              {/* Kabin */}
              <path d="M116 -62 h29 l22 21 v23 h-51 Z" fill="#0B5CAB" />
              <path d="M122 -55 h20 l16 15 h-36 Z" fill="#D4ECFF" />
              <path d="M166 -31 L300 -52 V2 L166 -24 Z" fill="url(#ls-beam)" />
              <rect x="160" y="-31" width="8" height="6.5" rx="2" fill="#FFF1B8" filter="url(#ls-glow)" />
              <rect
                x="126"
                y="-69"
                width="14"
                height="7"
                rx="3.5"
                fill="#F97316"
                className={truckDispatched ? "ls-beacon-flash" : undefined}
              />
              <rect x="-3" y="-20" width="172" height="6.5" rx="2.5" fill="#334155" />
              {/* Roda berputar saat melaju */}
              <g transform="translate(30 -11)">
                <g className={truckMoving ? "ls-wheel-spin" : undefined}>
                  <circle r="13.5" fill="#1E293B" />
                  <circle r="5.5" fill="#CBD5E1" />
                  <path d="M-5 0 H5 M0 -5 V5" stroke="#64748B" strokeWidth="1.6" />
                </g>
              </g>
              <g transform="translate(136 -11)">
                <g className={truckMoving ? "ls-wheel-spin" : undefined}>
                  <circle r="13.5" fill="#1E293B" />
                  <circle r="5.5" fill="#CBD5E1" />
                  <path d="M-5 0 H5 M0 -5 V5" stroke="#64748B" strokeWidth="1.6" />
                </g>
              </g>
            </g>
          </g>
        </g>

        {/* Petugas berjalan menghampiri pelanggan, lalu berkoordinasi */}
        <g
          className="ls-walk-move"
          style={{
            opacity: showWalkOfficer ? 1 : 0,
            transform: showWalkOfficer ? "translateX(-124px)" : "translateX(0px)",
          }}
        >
          <g transform={`translate(432 ${GROUND + 6}) scale(0.84)`}>
            <OfficerFigure pose="walk" />
          </g>
        </g>
        <g
          className="ls-anim-group"
          style={{ opacity: showStandOfficer ? 1 : 0 }}
        >
          <g transform={`translate(306 ${GROUND + 6}) scale(0.84)`}>
            <OfficerFigure pose="stand" />
          </g>
        </g>
        </g>
      </svg>
    </div>
  );
}

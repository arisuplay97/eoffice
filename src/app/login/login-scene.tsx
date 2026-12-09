import "./login-scene.css";

const SKIN = "#E8B48C";
const SKIN_SHADE = "#D49A72";

const FROND =
  "M0 0 C28 -36 80 -38 108 2 L95 -5 L91 10 L79 -7 L73 10 L61 -9 L54 8 L43 -9 L34 6 L24 -7 L14 4 Z";

function Palm({ x, y, s = 1, lean = 1, delay = 0 }: { x: number; y: number; s?: number; lean?: 1 | -1; delay?: number }) {
  const fronds: { r: number; f: string; d: number; flip?: boolean }[] = [
    { r: 28, f: "#2E8B57", d: 0 },
    { r: 152, f: "#2E8B57", d: 0.7, flip: true },
    { r: -8, f: "#3BA568", d: 1.3 },
    { r: 188, f: "#3BA568", d: 0.4, flip: true },
    { r: -42, f: "#4DB878", d: 0.9 },
    { r: 222, f: "#4DB878", d: 1.8, flip: true },
    { r: -84, f: "#3BA568", d: 0.2 },
  ];
  return (
    <g transform={`translate(${x} ${y}) scale(${s * lean} ${s})`}>
      <ellipse cx="6" cy="2" rx="40" ry="6" fill="#1F6B45" opacity="0.18" />
      <g className="sk-sway-s" style={{ animationDelay: `${-delay}s` }}>
        <path d="M0 0 C4 -70 22 -130 46 -190" fill="none" stroke="#A9764A" strokeWidth="13" strokeLinecap="round" />
        <path
          d="M0 0 C4 -70 22 -130 46 -190"
          fill="none"
          stroke="#8C5E38"
          strokeWidth="13"
          strokeLinecap="butt"
          strokeDasharray="3 15"
          opacity="0.55"
        />
        <g transform="translate(46 -190)">
          {fronds.map((f, i) => (
            <g key={i} transform={`rotate(${f.r})`}>
              <g className="sk-sway" style={{ animationDelay: `${-(delay + f.d)}s`, animationDuration: `${4.8 + (i % 3) * 0.8}s` }}>
                <path d={FROND} fill={f.f} transform={f.flip ? "scale(1 -1)" : undefined} />
              </g>
            </g>
          ))}
          <circle cx="-5" cy="6" r="6.5" fill="#8C5E38" />
          <circle cx="6" cy="8" r="6" fill="#A9764A" />
        </g>
      </g>
    </g>
  );
}

function Cloud({ x, y, s = 1, o = 0.95 }: { x: number; y: number; s?: number; o?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={o} fill="#FFFFFF">
      <rect x="0" y="18" width="170" height="20" rx="10" />
      <rect x="34" y="4" width="92" height="22" rx="11" />
      <rect x="92" y="30" width="126" height="18" rx="9" />
    </g>
  );
}

function Bird({ x, y, s = 1, d = 0 }: { x: number; y: number; s?: number; d?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke="#4E7C8C" strokeWidth="2" strokeLinecap="round">
      <path className="sk-flap" style={{ animationDelay: `${-d}s` }} d="M0 0 q-7 -8 -15 -3" />
      <path className="sk-flap" style={{ animationDelay: `${-d}s` }} d="M0 0 q7 -8 15 -3" />
    </g>
  );
}

function Tuft({ x, y, s = 1, c = "#3F9B63", d = 0 }: { x: number; y: number; s?: number; c?: string; d?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="sk-sway-s" style={{ animationDelay: `${-d}s`, animationDuration: "3.8s" }}>
        <path d="M0 0 q-7 -9 -9 -17 q7 5 9 17z M0 0 q0 -13 2 -22 q4 9 -2 22z M0 0 q7 -8 11 -14 q-2 9 -11 14z" fill={c} />
      </g>
    </g>
  );
}

/** Pelanggan berhijab memegang HP, kaki di y=0 */
function Customer() {
  return (
    <g>
      <ellipse cx="0" cy="1" rx="20" ry="3.4" fill="#1F6B45" opacity="0.22" />
      <rect x="-10" y="-5" width="9" height="5" rx="2.5" fill="#33414F" />
      <rect x="2" y="-5" width="9" height="5" rx="2.5" fill="#33414F" />
      <path d="M-9 -58 L-13 -35" stroke="#C2577A" strokeWidth="6.5" strokeLinecap="round" />
      <path d="M-11 -63 C-14 -40 -16 -18 -17 -3 H17 C16 -18 14 -40 11 -63 Z" fill="#D9688C" />
      <path d="M-16.5 -9 H16.5 L17 -3 H-17 Z" fill="#C2577A" />
      <path
        d="M0 -94 c-10 0-15 7.5-15 16 0 6.5-3.2 10.5-5.5 18 h41 c-2.3-7.5-5.5-11.5-5.5-18 0-8.5-5-16-15-16z"
        fill="#FBF3E4"
      />
      <path d="M-20 -60 h40 l1 4.5 h-42 z" fill="#EFE2C8" />
      <ellipse cx="3" cy="-77" rx="7" ry="8" fill={SKIN} />
      <circle cx="5.5" cy="-78" r="1" fill="#2B3440" />
      <path d="M2.5 -73.5 q2.5 2.5 5 0" stroke="#9A5B3E" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      <g className="sk-nod">
        <path d="M9 -57 L16 -45 L25 -56" stroke="#E27C9D" strokeWidth="6.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <g transform="rotate(14 26 -64)">
          <rect x="22" y="-73" width="10" height="17" rx="2.4" fill="#22303C" />
          <rect x="23.4" y="-70.8" width="7.2" height="12" rx="1.2" fill="#8FD3F4" />
        </g>
        <circle cx="25.5" cy="-56" r="3.3" fill={SKIN} />
      </g>
      <g transform="translate(34 -104)">
      <g className="sk-pop">
        <path d="M-17 -13 h34 a7 7 0 0 1 7 7 v12 a7 7 0 0 1 -7 7 h-22 l-8 8 v-8 h-4 a7 7 0 0 1 -7 -7 v-12 a7 7 0 0 1 7 -7z" fill="#FFFFFF" />
        <circle cx="-9" cy="0" r="6" fill="#1FA37A" />
        <path d="M-12 0 l2.2 2.4 l4 -4.6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M2 -3 h14 M2 3 h9" stroke="#B8C7D3" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      </g>
    </g>
  );
}

/** Petugas lapangan memutar katup, menghadap kiri, kaki di y=0 */
function Technician() {
  return (
    <g>
      <ellipse cx="-6" cy="1" rx="30" ry="3.6" fill="#1F6B45" opacity="0.22" />
      {/* Katup */}
      <rect x="-37" y="-34" width="14" height="9" rx="2" fill="#1977B8" />
      <rect x="-32.5" y="-50" width="5" height="18" fill="#7C8FA0" />
      <g transform="translate(-30 -52)">
        <g className="sk-turn">
          <circle r="11" fill="none" stroke="#E0453A" strokeWidth="3.4" />
          <path d="M-11 0 H11 M0 -11 V11" stroke="#E0453A" strokeWidth="2.6" />
          <circle r="3" fill="#B5302A" />
        </g>
      </g>
      {/* Kaki */}
      <rect x="1" y="-39" width="8" height="36" rx="3.2" fill="#17385E" />
      <rect x="-3" y="-5" width="13" height="5" rx="2.2" fill="#22303C" />
      <rect x="-8" y="-39" width="8" height="36" rx="3.2" fill="#1F4A7A" />
      <rect x="-13" y="-5" width="13" height="5" rx="2.2" fill="#22303C" />
      <g className="sk-lean">
        <rect x="-11" y="-71" width="22" height="36" rx="7" fill="#2A7FC4" />
        <rect x="-11" y="-54" width="22" height="4.2" fill="#FFD23F" />
        <rect x="-6" y="-71" width="3.2" height="17" fill="#FFD23F" />
        <rect x="3.5" y="-71" width="3.2" height="17" fill="#FFD23F" />
        <rect x="-2.8" y="-76" width="5.6" height="7" fill={SKIN_SHADE} />
        <circle cx="-0.5" cy="-83" r="8.6" fill={SKIN} />
        <circle cx="-4.5" cy="-84" r="1" fill="#2B3440" />
        <path d="M-6 -79.5 q2 1.6 4 0" stroke="#9A5B3E" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        <path d="M-10.5 -84 a10 10 0 0 1 20 0 z" fill="#FFB020" />
        <rect x="-14.5" y="-85.5" width="16.5" height="3.2" rx="1.6" fill="#E08A00" />
        <g className="sk-arm">
          <path d="M-5 -63 L-16 -53 L-27 -55" stroke="#3E95DA" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="-28" cy="-55" r="3.2" fill={SKIN} />
        </g>
      </g>
      {/* Tetes air di sambungan */}
      <g fill="#6EC5F0">
        <circle className="sk-drip" cx="-44" cy="-22" r="2.2" />
        <circle className="sk-drip" style={{ animationDelay: "-0.5s" }} cx="-48" cy="-24" r="1.6" />
        <circle className="sk-drip" style={{ animationDelay: "-0.9s" }} cx="-40" cy="-23" r="1.4" />
      </g>
    </g>
  );
}

/** Petugas berjalan membawa kotak perkakas, menghadap kanan, kaki di y=0 */
function Walker() {
  return (
    <g className="sk-bob-fast">
      <ellipse cx="0" cy="1" rx="17" ry="3" fill="#B79A5E" opacity="0.35" />
      <g className="sk-leg-b">
        <rect x="-8" y="-39" width="7.5" height="36" rx="3.2" fill="#17385E" />
        <rect x="-9" y="-5" width="12" height="5" rx="2.2" fill="#22303C" />
      </g>
      <g className="sk-leg-a">
        <rect x="0" y="-39" width="7.5" height="36" rx="3.2" fill="#1F4A7A" />
        <rect x="-1" y="-5" width="12" height="5" rx="2.2" fill="#22303C" />
      </g>
      <rect x="-11" y="-71" width="22" height="36" rx="7" fill="#2A7FC4" />
      <rect x="-11" y="-54" width="22" height="4.2" fill="#FFD23F" />
      <rect x="-6.7" y="-71" width="3.2" height="17" fill="#FFD23F" />
      <rect x="2.8" y="-71" width="3.2" height="17" fill="#FFD23F" />
      <rect x="-2.8" y="-76" width="5.6" height="7" fill={SKIN_SHADE} />
      <circle cx="0.5" cy="-83" r="8.6" fill={SKIN} />
      <circle cx="4.5" cy="-84" r="1" fill="#2B3440" />
      <path d="M-9.5 -84 a10 10 0 0 1 20 0 z" fill="#FFB020" />
      <rect x="-2" y="-85.5" width="16.5" height="3.2" rx="1.6" fill="#E08A00" />
      <g className="sk-arm-swing">
        <path d="M2 -63 L4 -44" stroke="#3E95DA" strokeWidth="6" strokeLinecap="round" />
        <circle cx="4" cy="-42" r="3" fill={SKIN} />
        <path d="M-1 -39 v-3 h10 v3" fill="none" stroke="#8E1F1A" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="-5" y="-39" width="18" height="12" rx="2.2" fill="#E0453A" />
        <rect x="-5" y="-35" width="18" height="2.2" fill="#B5302A" />
      </g>
    </g>
  );
}

function Wheel({ cx }: { cx: number }) {
  return (
    <g transform={`translate(${cx} -13)`}>
      <g className="sk-spin">
        <circle r="13" fill="#22303C" />
        <circle r="6.5" fill="#C9D4DD" />
        <path d="M-6.5 0 H6.5 M0 -6.5 V6.5" stroke="#7C8FA0" strokeWidth="1.8" />
      </g>
    </g>
  );
}

/** Mobil tangki air bersih, menghadap kanan, roda di y=0 */
function Truck() {
  return (
    <g>
      <ellipse cx="0" cy="1" rx="96" ry="5" fill="#B79A5E" opacity="0.35" />
      <g className="sk-rumble">
        <rect x="-90" y="-26" width="176" height="9" rx="3" fill="#33414F" />
        <rect x="-86" y="-74" width="112" height="50" rx="24" fill="#FFFFFF" />
        <rect x="-86" y="-55" width="112" height="13" fill="#2A7FC4" />
        <text x="-30" y="-45" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#fff" letterSpacing="1.2" fontFamily="inherit">
          AIR BERSIH
        </text>
        <rect x="-44" y="-80" width="24" height="8" rx="3" fill="#C9D4DD" />
        <path d="M32 -76 h30 q8 0 13 9 l11 20 v23 h-54 z" fill="#1977B8" />
        <path d="M40 -68 h20 q5 0 8 6 l7 13 h-35 z" fill="#CDEBFA" />
        <rect x="80" y="-34" width="7" height="6" rx="2" fill="#FFE08A" />
      </g>
      <Wheel cx={-56} />
      <Wheel cx={56} />
    </g>
  );
}

/** Petugas layanan berheadset di meja, menghadap kanan; lantai di y=0 */
function DeskOfficer() {
  return (
    <g>
      {/* Kursi */}
      <rect x="-22" y="-52" width="7" height="34" rx="3" fill="#33414F" />
      <rect x="-22" y="-24" width="30" height="7" rx="3.5" fill="#33414F" />
      <rect x="-6" y="-18" width="4" height="14" fill="#5B6B7A" />
      <path d="M-16 -2 h24" stroke="#5B6B7A" strokeWidth="4" strokeLinecap="round" />
      {/* Kaki */}
      <path d="M-8 -26 H12 V-3" stroke="#17385E" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="8" y="-5" width="13" height="5" rx="2.2" fill="#22303C" />
      {/* Badan */}
      <rect x="-15" y="-60" width="21" height="36" rx="8" fill="#1FA39A" />
      <rect x="-7" y="-65" width="5.6" height="7" fill={SKIN_SHADE} />
      <g className="sk-nod">
        <circle cx="-4" cy="-72" r="8.6" fill={SKIN} />
        <path d="M-13 -72 a9.4 9.4 0 0 1 18 -3 q-7 2 -10 -3 q-2 5 -8 6z" fill="#3A2A22" />
        <circle cx="-12" cy="-67" r="4.6" fill="#3A2A22" />
        <circle cx="-0.5" cy="-73" r="1" fill="#2B3440" />
        <path d="M-2.5 -68.5 q2 1.6 4 0" stroke="#9A5B3E" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        <path d="M-12 -74 a8.6 8.6 0 0 1 15 -5" fill="none" stroke="#22303C" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="-9.5" y="-76" width="5" height="8" rx="2.5" fill="#22303C" />
        <path d="M-7 -68 q2 6 8 3" fill="none" stroke="#22303C" strokeWidth="1.5" strokeLinecap="round" />
      </g>
      <g className="sk-type">
        <path d="M-2 -52 L10 -40 L24 -42" stroke="#27BDB2" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="25" cy="-42" r="3" fill={SKIN} />
      </g>
    </g>
  );
}

export function LoginScene() {
  return (
    <div className="ls-wrap" aria-hidden="true">
      <svg className="ls-svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="sk-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#B4DEEC" />
            <stop offset="0.5" stopColor="#D9EFEA" />
            <stop offset="0.72" stopColor="#FBF2D9" />
          </linearGradient>
          <linearGradient id="sk-meadow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#A5DA9B" />
            <stop offset="1" stopColor="#74C27C" />
          </linearGradient>
          <linearGradient id="sk-rinjani" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9CC6CF" />
            <stop offset="1" stopColor="#C4E0DA" />
          </linearGradient>
          <clipPath id="sk-tank">
            <rect x="328" y="438" width="104" height="76" />
          </clipPath>
          <radialGradient id="sk-halo">
            <stop offset="0" stopColor="#FFF4C7" stopOpacity="0.9" />
            <stop offset="1" stopColor="#FFF4C7" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Langit */}
        <rect x="-400" y="-600" width="2240" height="1500" fill="url(#sk-sky)" />
        <circle className="sk-pulse" cx="930" cy="560" r="130" fill="url(#sk-halo)" />
        <circle cx="930" cy="560" r="46" fill="#FFF8DF" />

        {/* Awan */}
        <g className="sk-drift" style={{ animationDuration: "240s", animationDelay: "-60s" }}>
          <Cloud x={0} y={250} />
        </g>
        <g className="sk-drift" style={{ animationDuration: "300s", animationDelay: "-190s" }}>
          <Cloud x={0} y={310} s={0.8} o={0.85} />
        </g>
        <g className="sk-drift" style={{ animationDuration: "180s", animationDelay: "-130s" }}>
          <Cloud x={0} y={120} s={0.7} o={0.8} />
        </g>
        <g className="sk-drift" style={{ animationDuration: "270s", animationDelay: "-15s" }}>
          <Cloud x={0} y={400} s={0.6} o={0.75} />
        </g>

        {/* Burung */}
        <g className="sk-drift" style={{ animationDuration: "90s", animationDelay: "-22s" }}>
          <g className="sk-bob">
            <Bird x={0} y={300} />
            <Bird x={26} y={316} s={0.8} d={0.3} />
            <Bird x={-22} y={322} s={0.7} d={0.55} />
          </g>
        </g>

        {/* Rinjani */}
        <path
          d="M90 620 L300 452 L372 408 L420 372 L448 384 L474 362 L506 388 L570 428 L720 520 L900 620 Z"
          fill="url(#sk-rinjani)"
        />
        <path d="M420 372 L448 384 L474 362 L506 388 L540 409 L500 404 L470 392 L446 404 L404 398 Z" fill="#EAF5F2" opacity="0.85" />
        <path d="M474 362 L506 388 L570 428 L720 520 L900 620 H640 L520 470 Z" fill="#86B7C2" opacity="0.35" />
        <path
          d="M-400 620 L-40 540 L150 500 L270 548 L430 486 L610 566 L770 510 L990 596 L1210 520 L1480 590 L1840 540 V640 H-400 Z"
          fill="#A9D3C6"
        />
        <g className="sk-mist">
          <rect x="140" y="500" width="520" height="14" rx="7" fill="#fff" opacity="0.32" />
          <rect x="560" y="530" width="380" height="11" rx="5.5" fill="#fff" opacity="0.26" />
        </g>

        {/* Bukit dan padang */}
        <ellipse cx="260" cy="668" rx="520" ry="92" fill="#B4DFA8" />
        <ellipse cx="1180" cy="676" rx="620" ry="104" fill="#A3D79F" />
        <rect x="-400" y="640" width="2240" height="270" fill="url(#sk-meadow)" />
        <g fill="#8FD08C" opacity="0.7">
          <ellipse cx="450" cy="700" rx="230" ry="16" />
          <ellipse cx="1120" cy="690" rx="260" ry="14" />
        </g>

        {/* Kelapa belakang */}
        <Palm x={30} y={726} s={1.2} delay={1.2} />
        <Palm x={985} y={716} s={1.05} lean={-1} delay={2.4} />
        <Palm x={1300} y={708} s={0.9} delay={0.5} />
        <Palm x={1415} y={732} s={1.3} lean={-1} delay={3.1} />

        {/* Rumah pelanggan */}
        <g>
          <rect x="86" y="648" width="150" height="76" fill="#FBF1DC" />
          <rect x="86" y="648" width="150" height="9" fill="#E9DABB" />
          <path d="M62 652 L108 590 H214 L260 652 Z" fill="#C98A54" />
          <path d="M108 590 H214 L222 601 H100 Z" fill="#B0743F" />
          <path d="M70 641 H252 L260 652 H62 Z" fill="#B0743F" />
          <rect x="108" y="676" width="30" height="48" rx="2" fill="#A9764A" />
          <circle cx="132" cy="702" r="2" fill="#F6D68A" />
          <rect x="160" y="672" width="52" height="30" rx="2" fill="#8FD3F4" />
          <path d="M186 672 V702 M160 687 H212" stroke="#FBF1DC" strokeWidth="3" />
          <rect x="78" y="722" width="166" height="6" rx="2" fill="#D9C9A6" />
        </g>

        {/* Menara air */}
        <g transform="translate(515 0)">
          <path d="M344 520 L334 724 M416 520 L426 724 M380 520 V724" stroke="#6B8496" strokeWidth="6" strokeLinecap="round" />
          <path d="M342 570 L420 620 M418 570 L340 620 M338 640 L424 700 M422 640 L336 700" stroke="#8AA1B1" strokeWidth="3" />
          <path d="M340 570 H420 M337 630 H423 M335 700 H425" stroke="#6B8496" strokeWidth="4" />
          <path d="M398 520 V722 M410 520 V722" stroke="#C9D4DD" strokeWidth="1.6" />
          <path d="M398 540 h12 M398 560 h12 M398 580 h12 M398 600 h12 M398 620 h12 M398 640 h12 M398 660 h12 M398 680 h12 M398 700 h12" stroke="#C9D4DD" strokeWidth="1.6" />
          <rect x="322" y="512" width="116" height="10" rx="3" fill="#56707F" />
          <rect x="328" y="438" width="104" height="76" rx="10" fill="#F4FAFC" />
          <rect x="328" y="476" width="104" height="38" fill="#2A7FC4" />
          <g clipPath="url(#sk-tank)">
            <path className="sk-wave" d="M328 478 q13 -7 26 0 t26 0 t26 0 t26 0 t26 0 t26 0 v8 h-156z" fill="#3E95DA" />
          </g>
          <rect x="328" y="504" width="104" height="10" rx="0" fill="#1F6FA5" />
          <path d="M320 440 L380 412 L440 440 Z" fill="#1F6FA5" />
          <rect x="377" y="402" width="6" height="12" fill="#56707F" />
          <path d="M380 448 q10 13 0 22 q-10 -9 0 -22z" fill="#2A7FC4" />
          <text x="380" y="499" textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff" letterSpacing="2" fontFamily="inherit">
            PDAM
          </text>
        </g>

        {/* Pipa induk */}
        <g>
          <path d="M262 722 H598 q10 0 10 10 v12" fill="none" stroke="#1977B8" strokeWidth="12" strokeLinecap="round" />
          <path d="M262 719 H596" stroke="#6EC5F0" strokeWidth="3" strokeLinecap="round" />
          <path className="sk-flow" d="M270 723 H596" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="10 26" opacity="0.75" />
          <g fill="#0F5E96">
            <rect x="300" y="714" width="6" height="16" rx="2" />
            <rect x="452" y="714" width="6" height="16" rx="2" />
            <rect x="586" y="714" width="6" height="16" rx="2" />
          </g>
          <g fill="#C9BE9F">
            <rect x="330" y="728" width="14" height="10" rx="2" />
            <rect x="470" y="728" width="14" height="10" rx="2" />
          </g>
          <ellipse cx="608" cy="746" rx="20" ry="6" fill="#B79A5E" opacity="0.55" />
          {/* Keran umum */}
          <path d="M262 724 V690 h12" fill="none" stroke="#7C8FA0" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="258" y="684" width="9" height="4" rx="2" fill="#E0453A" />
          <path className="sk-flow" d="M275 694 V736" stroke="#6EC5F0" strokeWidth="3.4" strokeLinecap="round" strokeDasharray="8 4" />
          <path d="M263 732 h24 l-3 18 h-18 z" fill="#FFB020" />
          <rect x="262" y="730" width="26" height="4" rx="2" fill="#E08A00" />
          <ellipse className="sk-ripple" cx="275" cy="733" rx="8" ry="1.6" fill="#CDEBFA" />
        </g>

        {/* Kantor layanan */}
        <g>
          <path d="M745 736 H795 L822 764 H718 Z" fill="#F1DFB4" />
          <rect x="652" y="602" width="236" height="108" fill="#FDF6E6" />
          <rect x="652" y="602" width="236" height="12" fill="#EADBBB" />
          <rect x="672" y="632" width="54" height="36" rx="2" fill="#BFE6F7" />
          <path d="M699 632 V668" stroke="#FDF6E6" strokeWidth="3" />
          {/* Isi ruangan */}
          <rect x="858" y="660" width="26" height="50" rx="2" fill="#E3D2AE" />
          <path d="M858 677 h26 M858 693 h26" stroke="#C9B588" strokeWidth="1.6" />
          <rect x="862" y="648" width="7" height="12" fill="#E0453A" />
          <rect x="870" y="645" width="6" height="15" fill="#2A7FC4" />
          <rect x="877" y="650" width="5" height="10" fill="#FFB020" />
          <g transform="translate(758 710)">
            <DeskOfficer />
          </g>
          <rect x="776" y="672" width="76" height="6" rx="2" fill="#B0743F" />
          <rect x="782" y="678" width="5" height="32" fill="#9A6336" />
          <rect x="842" y="678" width="5" height="32" fill="#9A6336" />
          <rect x="812" y="662" width="5" height="10" fill="#5B6B7A" />
          <rect x="802" y="668" width="25" height="4" rx="2" fill="#5B6B7A" />
          <rect x="798" y="632" width="34" height="30" rx="3" fill="#22303C" />
          <rect className="sk-screen" x="801" y="635" width="28" height="24" rx="1.5" fill="#8FD3F4" />
          <path d="M805 642 h14 M805 648 h20 M805 654 h10" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity="0.9" />
          {/* Tanaman */}
          <path d="M664 710 h18 l-3 -16 h-12 z" fill="#C98A54" />
          <g transform="translate(673 694)">
            <g className="sk-sway-s">
              <path d="M0 0 q-14 -14 -12 -30 q10 10 12 30z M0 0 q0 -22 6 -34 q6 16 -6 34z M0 0 q14 -10 18 -24 q-12 4 -18 24z" fill="#2E8B57" />
            </g>
          </g>
          {/* Tiang, pagar, lantai */}
          <g fill="#FFFFFF">
            <rect x="648" y="600" width="9" height="110" />
            <rect x="735" y="600" width="7" height="110" />
            <rect x="883" y="600" width="9" height="110" />
          </g>
          <path d="M657 684 H735 M664 684 V710 M676 684 V710 M688 684 V710 M700 684 V710 M712 684 V710 M724 684 V710" stroke="#fff" strokeWidth="3" />
          <rect x="636" y="708" width="268" height="12" rx="2" fill="#D9A066" />
          <rect x="644" y="720" width="252" height="8" fill="#B0743F" />
          <rect x="738" y="720" width="64" height="8" rx="1" fill="#E8B985" />
          <rect x="732" y="728" width="76" height="8" rx="1" fill="#D9A066" />
          {/* Atap bertingkat */}
          <path d="M612 604 L664 552 H876 L928 604 Z" fill="#1F6FA5" />
          <path d="M612 604 H928 L920 596 H620 Z" fill="#17588A" />
          <path d="M690 552 L724 516 H816 L850 552 Z" fill="#2A7FC4" />
          <rect x="716" y="510" width="108" height="8" rx="4" fill="#17588A" />
          <g stroke="#17588A" strokeWidth="1.4" opacity="0.5">
            <path d="M650 566 H890 M636 580 H904 M624 592 H916" />
          </g>
          <rect x="690" y="606" width="160" height="22" rx="4" fill="#0F4C81" />
          <text x="770" y="621.5" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#fff" letterSpacing="1.6" fontFamily="inherit">
            PERUMDAM TIARA
          </text>
          <path d="M700 628 v8 M840 628 v8" stroke="#0F4C81" strokeWidth="2" />
        </g>

        {/* Pelanggan dan petugas */}
        <g transform="translate(316 752)">
          <Customer />
        </g>
        <g transform="translate(556 750)">
          <Technician />
        </g>

        <Tuft x={210} y={752} d={0.4} />
        <Tuft x={430} y={756} s={0.8} d={1.4} />
        <Tuft x={640} y={752} s={0.9} d={2.1} />
        <Tuft x={905} y={754} d={0.9} />
        <Tuft x={1130} y={748} s={0.9} d={1.7} />
        <Tuft x={1260} y={756} d={2.6} />

        {/* Jalan */}
        <rect x="-400" y="764" width="2240" height="52" fill="#F4E4BC" />
        <rect x="-400" y="764" width="2240" height="4" fill="#E6D2A2" />
        <rect x="-400" y="812" width="2240" height="5" fill="#E0C993" />
        <g className="sk-walk">
          <g transform="translate(0 794)">
            <Walker />
          </g>
        </g>
        <g className="sk-drive">
          <g transform="translate(0 808)">
            <Truck />
          </g>
        </g>

        {/* Latar depan */}
        <rect x="-400" y="816" width="2240" height="90" fill="#58B070" />
        <path d="M-400 862 Q200 838 720 860 T1840 852 V906 H-400 Z" fill="#3F9B63" />
        <g>
          <ellipse cx="470" cy="884" rx="120" ry="9" fill="#2B7A4C" opacity="0.45" />
          {[
            [404, 868], [440, 868], [476, 868], [512, 868], [548, 868],
            [422, 838], [458, 838], [494, 838], [530, 838],
            [440, 808], [476, 808], [512, 808],
          ].map(([cx, cy], i) => (
            <g key={i} transform={`translate(${cx} ${cy})`}>
              <circle r="17.5" fill={i % 3 === 0 ? "#1977B8" : "#2A7FC4"} />
              <circle r="11.5" fill="#0F4C81" />
              <path d="M-13 -9 a16 16 0 0 1 12 -7" fill="none" stroke="#8FD3F4" strokeWidth="2.4" strokeLinecap="round" />
            </g>
          ))}
          <g className="sk-shim" fill="#fff">
            <path d="M566 812 l2.5 6 l6 2.5 l-6 2.5 l-2.5 6 l-2.5 -6 l-6 -2.5 l6 -2.5z" />
            <path style={{ animationDelay: "-2s" }} className="sk-shim" d="M392 838 l2 4.6 l4.6 2 l-4.6 2 l-2 4.6 l-2 -4.6 l-4.6 -2 l4.6 -2z" />
          </g>
        </g>
        <g transform="translate(610 880)">
          <path d="M-13 0 h26 l-2 -5 h-22 z" fill="#E0453A" />
          <path d="M-8 -5 L-2 -34 h4 L8 -5 Z" fill="#FF7A3D" />
          <path d="M-5.5 -17 h11 l-1.3 -7 h-8.4 z" fill="#fff" />
        </g>
        <Tuft x={300} y={878} s={1.5} c="#2B7A4C" d={0.6} />
        <Tuft x={690} y={886} s={1.3} c="#2B7A4C" d={1.9} />
        <Tuft x={80} y={870} s={1.4} c="#2B7A4C" d={2.8} />
        <Tuft x={980} y={880} s={1.5} c="#2B7A4C" d={1.1} />
        <Tuft x={1220} y={872} s={1.3} c="#2B7A4C" d={0.2} />
        <Tuft x={1390} y={884} s={1.6} c="#2B7A4C" d={2.3} />
      </svg>
    </div>
  );
}

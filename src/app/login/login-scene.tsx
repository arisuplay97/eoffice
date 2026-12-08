import "./login-scene.css";

const SKIN = "#E3AE88";
const NAVY = "#1B365D";
const GROUND = 250;
const PIPE = 322;

const FAR: [number, number, number][] = [
  [0, 70, 54], [78, 46, 82], [130, 64, 40], [420, 58, 66], [484, 40, 96], [530, 66, 48],
  [840, 52, 74], [898, 44, 110], [948, 70, 56], [1150, 48, 88], [1204, 62, 52], [1370, 70, 70],
];
const MID: [number, number, number][] = [
  [36, 60, 34], [352, 74, 44], [520, 54, 30], [806, 66, 40], [1010, 58, 52], [1290, 64, 36],
];

function Tree({ x, s = 1 }: { x: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${GROUND}) scale(${s})`}>
      <rect x="-1.5" y="-22" width="3" height="22" rx="1.5" fill="#7C8FA6" />
      <circle cx="0" cy="-34" r="16" fill="#8FCBB0" />
      <circle cx="-10" cy="-24" r="10" fill="#7DBFA1" />
      <circle cx="10" cy="-25" r="11" fill="#9AD3B9" />
    </g>
  );
}

function Lamp({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} ${GROUND})`}>
      <path d="M0 0V-62q0-8 8-8h6" fill="none" stroke="#9FB2C7" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="12" y="-73" width="12" height="5" rx="2.5" fill="#7C8FA6" />
    </g>
  );
}

type Pose = "stand" | "walk" | "repair";

/** Petugas lapangan, menghadap kiri, kaki di y=0. */
function Officer({ pose }: { pose: Pose }) {
  const walk = pose === "walk";
  return (
    <g>
      <ellipse cx="0" cy="0" rx="16" ry="2.5" fill="#0B1F33" opacity="0.1" />
      <g className={walk ? "ls-leg ls-leg-b" : undefined}>
        <rect x="1" y="-38" width="7" height="36" rx="3" fill="#16304F" />
        <rect x="-2" y="-4" width="11" height="4" rx="2" fill="#111827" />
      </g>
      <g className={walk ? "ls-leg" : undefined}>
        <rect x="-7" y="-38" width="7" height="36" rx="3" fill={NAVY} />
        <rect x="-10" y="-4" width="11" height="4" rx="2" fill="#111827" />
      </g>
      {pose !== "repair" && <path d="M6 -62L9 -44" stroke="#245E9C" strokeWidth="5.5" strokeLinecap="round" />}
      <rect x="-10" y="-68" width="21" height="34" rx="7" fill="#2B6CB0" />
      <rect x="-10" y="-52" width="21" height="4" fill="#F5C542" />
      <rect x="-5.5" y="-68" width="3" height="16" fill="#F5C542" />
      <rect x="3.5" y="-68" width="3" height="16" fill="#F5C542" />
      <rect x="-2.5" y="-73" width="5" height="7" fill={SKIN} />
      <circle cx="-0.5" cy="-79" r="8" fill={SKIN} />
      <path d="M-9.5 -80a9 9 0 0 1 18 0z" fill="#F2B01E" />
      <rect x="-13" y="-81.5" width="15" height="3" rx="1.5" fill="#D99A10" />
      {pose === "stand" && (
        <>
          <path d="M-6 -62L-9 -50L-17 -51" stroke="#3478C0" strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="-28" y="-62" width="12" height="16" rx="1.5" fill="#fff" stroke="#94A3B8" />
          <rect x="-25" y="-64" width="6" height="3.5" rx="1" fill="#64748B" />
          <path d="M-25.5 -57h7M-25.5 -53h7M-25.5 -49h4" stroke="#B4C0CE" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="-17" cy="-51" r="2.8" fill={SKIN} />
        </>
      )}
      {walk && (
        <>
          <path d="M-6 -62L-10 -45" stroke="#3478C0" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="-10.5" cy="-42.5" r="2.8" fill={SKIN} />
          <rect x="3" y="-42" width="14" height="10" rx="2" fill="#D9534F" />
          <rect x="7" y="-45" width="6" height="3" rx="1.5" fill="none" stroke="#8B2F2C" strokeWidth="1.5" />
        </>
      )}
      {pose === "repair" && (
        <>
          <path d="M-6 -62L-15 -51L-25 -45" stroke="#3478C0" strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <g transform="translate(-25 -45)">
            <g className="ls-wrench">
              <rect x="-20" y="-2" width="22" height="4" rx="2" fill="#64748B" />
              <path d="M-26 -6a6 6 0 1 0 0 12l4-3v-6z" fill="#64748B" />
            </g>
          </g>
          <circle cx="-25" cy="-45" r="2.8" fill={SKIN} />
        </>
      )}
    </g>
  );
}

/** Pelanggan berhijab memegang HP, menghadap kanan, kaki di y=0. */
function Customer() {
  return (
    <g>
      <ellipse cx="0" cy="0" rx="19" ry="2.5" fill="#0B1F33" opacity="0.1" />
      <rect x="-9" y="-4" width="8" height="4" rx="2" fill="#3B4252" />
      <rect x="2" y="-4" width="8" height="4" rx="2" fill="#3B4252" />
      <path d="M-9 -58L-12 -36" stroke="#23877B" strokeWidth="6" strokeLinecap="round" />
      <path d="M-11 -62C-13 -40-15 -18-16 -3H16C15 -18 13 -40 11 -62z" fill="#2A9D8F" />
      <path d="M-15.6 -9H15.6L16 -3H-16z" fill="#23877B" />
      <path d="M0 -92c-9 0-14 7-14 15 0 6-3 10-5 17h38c-2-7-5-11-5-17 0-8-5-15-14-15z" fill="#F3E9DC" />
      <path d="M-19 -60h38l1 4h-40z" fill="#E6D9C8" />
      <ellipse cx="2.5" cy="-76" rx="6.5" ry="7.5" fill={SKIN} />
      <g className="ls-phone-arm">
        <path d="M8 -57L15 -45L23 -55" stroke="#2FA899" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <g transform="rotate(14 24 -62)">
          <rect x="20" y="-70" width="8.5" height="15" rx="2" fill="#1F2937" />
          <rect x="21.3" y="-68" width="6" height="10.5" rx="1" fill="#7CC4F5" />
        </g>
        <circle cx="23.5" cy="-55" r="3" fill={SKIN} />
      </g>
    </g>
  );
}

/** Latar login: satu ilustrasi penuh selayar yang memutar alur aduan sampai air mengalir. */
export function LoginScene() {
  return (
    <div className="ls-wrap" aria-hidden="true">
      <svg className="ls-svg" viewBox="0 0 1440 360" preserveAspectRatio="xMidYMax slice" focusable="false">
        <defs>
          <linearGradient id="ls-soil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#DCE7F2" />
            <stop offset="1" stopColor="#CBDAEA" />
          </linearGradient>
          <linearGradient id="ls-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#DDEBF7" />
            <stop offset="1" stopColor="#EAF3FB" />
          </linearGradient>
          <clipPath id="ls-truck-box">
            <rect x="0" y="-74" width="112" height="56" rx="6" />
          </clipPath>
        </defs>

        {/* Awan */}
        <g className="ls-cloud" fill="#fff">
          <rect x="220" y="62" width="120" height="22" rx="11" />
          <rect x="250" y="46" width="64" height="26" rx="13" />
        </g>
        <g className="ls-cloud ls-cloud-b" fill="#fff" opacity="0.9">
          <rect x="930" y="36" width="96" height="18" rx="9" />
          <rect x="952" y="24" width="50" height="20" rx="10" />
        </g>

        {/* Siluet kota, dua lapis */}
        <g fill="url(#ls-far)">
          {FAR.map(([x, w, h]) => (
            <rect key={x} x={x} y={GROUND - h - 60} width={w} height={h + 60} rx="3" />
          ))}
        </g>
        <g fill="#CFE2F3">
          {MID.map(([x, w, h]) => (
            <rect key={x} x={x} y={GROUND - h - 44} width={w} height={h + 44} rx="3" />
          ))}
        </g>
        <g fill="#E4EFF9">
          {MID.map(([x, w, h]) =>
            [0, 1, 2].map((r) => <rect key={`${x}-${r}`} x={x + 10} y={GROUND - h - 34 + r * 18} width={w - 20} height="6" rx="1.5" />),
          )}
        </g>

        {/* Menara air */}
        <g>
          <path d="M1240 150 L1228 250 M1300 150 L1312 250 M1234 200 H1306 M1240 150 L1308 200 M1300 150 L1232 200" stroke="#9DB6D2" strokeWidth="3" fill="none" />
          <rect x="1220" y="92" width="100" height="60" rx="10" fill="#F2F7FC" stroke="#A9C1DB" strokeWidth="1.5" />
          <rect x="1220" y="116" width="100" height="14" fill="#0B5CAB" />
          <path d="M1270 99c3.6 5 5.8 7.2 5.8 10.600a5.8 5.8 0 0 1-11.6 0c0-3.4 2.2-5.6 5.8-10.600z" fill="#2E8DE0" />
          <path d={`M1270 152 V${PIPE}`} stroke="#7EA6CF" strokeWidth="7" />
        </g>

        <Tree x={262} s={0.9} />
        <Tree x={880} s={0.85} />
        <Tree x={1150} />
        <Tree x={1380} />
        <Lamp x={222} />
        <Lamp x={960} />

        {/* Rumah pelanggan */}
        <g transform="translate(130 0)">
          <rect x="170" y="150" width="150" height="100" rx="4" fill="#fff" stroke="#D5E0EC" />
          <rect x="162" y="142" width="166" height="12" rx="4" fill="#C7D6E6" />
          <rect x="186" y="166" width="34" height="26" rx="2" fill="#CDE7FA" />
          <rect x="228" y="166" width="34" height="26" rx="2" fill="#CDE7FA" />
          <rect x="270" y="166" width="34" height="26" rx="2" fill="#CDE7FA" />
          <path d="M178 204h134l8 14H170z" fill="#37A396" />
          <rect x="190" y="222" width="40" height="28" rx="2" fill="#CDE7FA" />
          <rect x="262" y="212" width="28" height="38" rx="2" fill="#8FA5BD" />
          <circle cx="285" cy="232" r="1.6" fill="#fff" />
        </g>

        {/* Kantor PDAM TIARA */}
        <g>
          <rect x="610" y="118" width="200" height="132" rx="4" fill="#fff" stroke="#D5E0EC" />
          <path d="M610 122a4 4 0 0 1 4-4h192a4 4 0 0 1 4 4v24H610z" fill="#0B5CAB" />
          <text x="710" y="137" textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff" letterSpacing="2.2" fontFamily="var(--font-display), system-ui, sans-serif">
            PDAM TIARA
          </text>
          <g fill="#CDE7FA">
            {[626, 664, 702, 740, 778].map((x) => (
              <rect key={x} x={x} y="158" width="24" height="22" rx="2" />
            ))}
            <rect x="626" y="194" width="24" height="22" rx="2" />
            <rect x="664" y="194" width="24" height="22" rx="2" />
            <rect x="740" y="194" width="24" height="22" rx="2" />
            <rect x="778" y="194" width="24" height="22" rx="2" />
          </g>
          <rect x="696" y="196" width="34" height="54" rx="2" fill="#0B5CAB" />
          <path d="M713 196v54" stroke="#3F86CC" strokeWidth="1.5" />
          <rect x="690" y="188" width="46" height="6" rx="2" fill="#C7D6E6" />
          <circle className="ls-ping" cx="710" cy="108" r="9" fill="none" stroke="#0B5CAB" strokeWidth="2" />
          <circle className="ls-ping-dot" cx="710" cy="108" r="4" fill="#E0533D" />
        </g>

        {/* Trotoar, jalan, tanah */}
        <rect x="0" y={GROUND} width="1440" height="6" fill="#E6EDF5" />
        <rect x="0" y={GROUND + 6} width="1440" height="30" fill="#B9C7D7" />
        <path d={`M0 ${GROUND + 21}H1440`} stroke="#fff" strokeWidth="2" strokeDasharray="26 20" opacity="0.9" />
        <rect x="0" y={GROUND + 36} width="1440" height="80" fill="url(#ls-soil)" />
        <rect x="0" y={GROUND + 36} width="1440" height="5" fill="#C4D3E3" />
        <g fill="#D3E0EE">
          <rect x="90" y="304" width="44" height="8" rx="4" />
          <rect x="560" y="344" width="60" height="8" rx="4" />
          <rect x="860" y="300" width="36" height="8" rx="4" />
          <rect x="1340" y="346" width="50" height="8" rx="4" />
        </g>

        {/* Sinyal laporan dari HP ke kantor */}
        <path className="ls-arc" pathLength="100" d="M560 188C580 92 660 66 706 106" fill="none" stroke="#0B5CAB" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="100" />

        {/* Galian (di belakang pipa) */}
        <g className="ls-crew">
          <rect x="1006" y={GROUND + 36} width="104" height="74" fill="#EEF4FA" stroke="#B4C6DA" />
        </g>

        {/* Pipa: hulu selalu berair, hilir kering sampai diperbaiki */}
        <g fill="none">
          <path d={`M478 ${PIPE}H1440`} stroke="#AEBBCA" strokeWidth="14" />
          <path d={`M478 ${PIPE - 4}H1440`} stroke="#C3CEDB" strokeWidth="2.5" />
          <path d={`M478 ${PIPE + 7}V${GROUND - 22}`} stroke="#AEBBCA" strokeWidth="7" />
          <path d={`M1040 ${PIPE}H1440`} stroke="#7EA6CF" strokeWidth="14" />
          <path d={`M1040 ${PIPE - 4}H1440`} stroke="#A3C3E4" strokeWidth="2.5" />
          <path className="ls-flow" d={`M1440 ${PIPE}H1040`} stroke="#EAF6FF" strokeWidth="3" strokeDasharray="12 16" strokeLinecap="round" />
          <g className="ls-fill">
            <path pathLength="100" strokeDasharray="100" className="ls-fill-pipe" d={`M1040 ${PIPE}H478`} stroke="#7EA6CF" strokeWidth="14" />
            <path pathLength="100" strokeDasharray="100" className="ls-fill-riser" d={`M478 ${PIPE + 7}V${GROUND - 22}`} stroke="#7EA6CF" strokeWidth="7" />
            <path className="ls-flow ls-fill-dash" d={`M1040 ${PIPE}H478`} stroke="#EAF6FF" strokeWidth="3" strokeDasharray="12 16" strokeLinecap="round" />
          </g>
        </g>
        <g fill="#5C82AD">
          {[620, 780, 920, 1200, 1360].map((x) => (
            <rect key={x} x={x} y={PIPE - 10} width="7" height="20" rx="1.5" />
          ))}
        </g>

        {/* Titik bocor */}
        <g className="ls-leak">
          <rect x="1008" y={PIPE + 12} width="64" height="6" rx="3" fill="#9CCBF0" />
          <g fill="#3C97E0">
            <circle className="ls-spray" cx="1040" cy={PIPE - 8} r="3" style={{ ["--dx" as string]: "-14px", ["--dy" as string]: "-26px" }} />
            <circle className="ls-spray ls-spray-b" cx="1040" cy={PIPE - 8} r="2.4" style={{ ["--dx" as string]: "4px", ["--dy" as string]: "-32px" }} />
            <circle className="ls-spray ls-spray-c" cx="1040" cy={PIPE - 8} r="2.6" style={{ ["--dx" as string]: "18px", ["--dy" as string]: "-22px" }} />
          </g>
        </g>
        <g className="ls-clamp">
          <rect x="1030" y={PIPE - 10} width="20" height="20" rx="3" fill="#F5C542" />
          <path d={`M1036 ${PIPE - 10}v20M1044 ${PIPE - 10}v20`} stroke="#C99A1E" strokeWidth="1.5" />
        </g>

        {/* Keran dan ember */}
        <g>
          <path d={`M478 ${GROUND - 22}h14v6`} stroke="#8496AA" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="472" y={GROUND - 32} width="12" height="5" rx="2.5" fill="#D9534F" />
          <path className="ls-stream" d={`M492 ${GROUND - 14}v10`} stroke="#3C97E0" strokeWidth="3.5" strokeDasharray="4 3" strokeLinecap="round" />
          <path d={`M483 ${GROUND}l2.5-14h13l2.5 14z`} fill="#5AA9E6" />
          <path d={`M485.5 ${GROUND - 14}h13`} stroke="#3F86CC" strokeWidth="1.5" />
        </g>

        {/* Pelanggan */}
        <g transform={`translate(536 ${GROUND + 4}) scale(0.86)`}>
          <Customer />
        </g>
        <g transform="translate(552 124)">
          <g className="ls-bubble">
            <path d="M8 0h46a8 8 0 0 1 8 8v14a8 8 0 0 1-8 8H18l-9 8v-8H8a8 8 0 0 1-8-8V8a8 8 0 0 1 8-8z" fill="#fff" stroke="#CFDBE8" />
            <circle cx="14" cy="15" r="4" fill="#E0533D" />
            <path d="M24 11h28M24 19h18" stroke="#B4C0CE" strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>
        <g transform="translate(520 122)">
          <g className="ls-check">
            <circle cx="16" cy="16" r="16" fill="#12A572" />
            <path d="M8.5 16.5l5 5 10-11" stroke="#fff" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>

        {/* Rambu dan petugas perbaikan di galian */}
        <g className="ls-crew">
          <rect x="1000" y={GROUND - 24} width="116" height="10" rx="2" fill="#fff" stroke="#C3CEDB" />
          <path d={`M1012 ${GROUND - 24}l-7 10M1032 ${GROUND - 24}l-7 10M1052 ${GROUND - 24}l-7 10M1072 ${GROUND - 24}l-7 10M1092 ${GROUND - 24}l-7 10M1112 ${GROUND - 24}l-7 10`} stroke="#E0533D" strokeWidth="5" />
          <path d={`M1006 ${GROUND - 14}v14M1110 ${GROUND - 14}v14`} stroke="#8496AA" strokeWidth="3" />
          <path d={`M1126 ${GROUND + 8}l6-22h4l6 22z`} fill="#F28C28" />
          <rect x="1129.5" y={GROUND - 5} width="9" height="3" fill="#fff" />
          <g transform={`translate(1078 ${PIPE + 30}) scale(0.74)`}>
            <Officer pose="repair" />
          </g>
        </g>

        {/* Mobil layanan */}
        <g className="ls-truck">
          <g className="ls-truck-bob">
            <g transform={`translate(650 ${GROUND + 27}) scale(0.9)`}>
              <ellipse cx="84" cy="2" rx="94" ry="4" fill="#0B1F33" opacity="0.12" />
              <rect x="0" y="-74" width="112" height="56" rx="6" fill="#fff" stroke="#D5E0EC" />
              <g clipPath="url(#ls-truck-box)">
                <rect x="0" y="-36" width="112" height="18" fill="#0B5CAB" />
              </g>
              <path d="M22 -62c5 7 8 10 8 15a8 8 0 0 1-16 0c0-5 3-8 8-15z" fill="#2E8DE0" />
              <rect x="40" y="-60" width="52" height="5" rx="2.5" fill="#CBD5E1" />
              <rect x="40" y="-50" width="34" height="5" rx="2.5" fill="#E2E8F0" />
              <path d="M112 -60h30l22 20v22h-52z" fill="#0B5CAB" />
              <path d="M118 -54h22l15 14h-37z" fill="#CDE7FA" />
              <rect x="158" y="-30" width="7" height="6" rx="2" fill="#FFE08A" />
              <rect className="ls-beacon" x="124" y="-66" width="12" height="6" rx="3" fill="#F28C28" />
              <rect x="-2" y="-20" width="168" height="6" rx="2" fill="#334155" />
              <circle cx="30" cy="-12" r="13" fill="#1F2937" />
              <circle cx="30" cy="-12" r="5" fill="#CBD5E1" />
              <circle cx="134" cy="-12" r="13" fill="#1F2937" />
              <circle cx="134" cy="-12" r="5" fill="#CBD5E1" />
            </g>
          </g>
        </g>

        {/* Petugas berjalan dari mobil ke pelanggan, lalu mencatat keluhan */}
        <g className="ls-walk">
          <g className="ls-walk-bob">
            <g transform={`translate(806 ${GROUND + 6}) scale(0.86)`}>
              <Officer pose="walk" />
            </g>
          </g>
        </g>
        <g className="ls-stand">
          <g transform={`translate(596 ${GROUND + 6}) scale(0.86)`}>
            <Officer pose="stand" />
          </g>
        </g>
        <g transform="translate(551 132)">
          <g className="ls-talk">
            <path d="M8 0h40a8 8 0 0 1 8 8v14a8 8 0 0 1-8 8H16l-8 8v-8a8 8 0 0 1-8-8V8a8 8 0 0 1 8-8z" fill="#0B5CAB" />
            <path d="M12 15.5l4 4 7-8" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M30 11h16M30 19h10" stroke="#9CC4EC" strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>
      </svg>
    </div>
  );
}

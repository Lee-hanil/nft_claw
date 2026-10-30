// 클라이언트·서버 공용. 그림 자체(PenguinSvg)는 훅을 쓰지 않아서
// 라우트 핸들러(/api/penguin/[tokenId])에서도 renderToStaticMarkup으로 SVG 파일을 만들 수 있다
import { useId } from "react";
import { decodeDna } from "@/lib/dna/decode";
import { TRAIT_KEYS, type TraitKey } from "@/lib/dna/traits";
import type { Rarity } from "@/lib/gacha/types";

/*
 * 펭귄 SVG 파츠. viewBox 0 0 120 120.
 * 레이어 순서: 배경 → 망토 → 풍선 → 지느러미·발 → 몸 → 흰 얼굴/배 → 배 무늬 → 볼 → 눈 → 부리 → 목 장식 → 모자 → 손 소품
 */

const LINE = "#1C1A24";

const BODY: Record<string, { fill: string; line: string; belly: string }> = {
  navy: { fill: "#2E3A5C", line: LINE, belly: "#FFFDF6" },
  charcoal: { fill: "#3B3A42", line: LINE, belly: "#FFFDF6" },
  sky: { fill: "#5FA8DC", line: LINE, belly: "#FFFDF6" },
  mint: { fill: "#57C4A4", line: LINE, belly: "#FFFDF6" },
  peach: { fill: "#F29C7E", line: LINE, belly: "#FFFDF6" },
  berry: { fill: "#D9476F", line: LINE, belly: "#FFFDF6" },
  matcha: { fill: "#7FAE4E", line: LINE, belly: "#FFFDF6" },
  cosmic: { fill: "#1E2152", line: LINE, belly: "#FFFDF6" },
  ice: { fill: "#A8DDF0", line: "#2B5A6E", belly: "#F1FBFF" },
  gold: { fill: "#FFC21A", line: "#7A4E00", belly: "#FFE9A3" },
};

const BEAK_FILL: Record<string, string> = {
  orange: "#F39A2B",
  yellow: "#FFD23F",
  pink: "#F59BB0",
  open: "#F39A2B",
  tongue: "#F39A2B",
  whistle: "#F39A2B",
  mustache: "#F39A2B",
  golden: "#FFD84A",
};

const star = (cx: number, cy: number, r: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`);
  }
  return pts.join(" ");
};

const heart = (cx: number, cy: number, s: number) =>
  `M${cx} ${cy + s * 0.9} C${cx - s * 1.4} ${cy - s * 0.1} ${cx - s * 0.7} ${cy - s} ${cx} ${cy - s * 0.35} C${cx + s * 0.7} ${cy - s} ${cx + s * 1.4} ${cy - s * 0.1} ${cx} ${cy + s * 0.9} Z`;

/* ── 배경 (카드 그림칸이 4:3이라 viewBox 좌우 바깥 -40~160까지 칠한다) ── */
function Background({ id }: { id: string }) {
  const flat: Record<string, string> = { cream: "#FFF1D6", mint: "#CFF0E1", sky: "#CDE6F8", peach: "#FFDCCB" };
  if (flat[id]) return <rect x="-40" width="200" height="120" fill={flat[id]} />;
  if (id === "snow")
    return (
      <g>
        <rect x="-40" width="200" height="120" fill="#BBD9EE" />
        {[[12, 14], [30, 30], [96, 12], [108, 40], [16, 60], [104, 76], [20, 98], [88, 104], [52, 8], [74, 22], [-22, 34], [-30, 88], [136, 22], [146, 70], [130, 104]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="2.4" fill="#fff" />
        ))}
      </g>
    );
  if (id === "iceberg")
    return (
      <g>
        <rect x="-40" width="200" height="120" fill="#CBE9F6" />
        <path d="M-6 70 L14 40 L26 56 L36 34 L48 70 Z" fill="#fff" />
        <path d="M78 70 L90 46 L100 58 L112 38 L130 54 L142 44 L156 70 Z" fill="#fff" />
        <rect x="-40" y="70" width="200" height="50" fill="#6BB3D6" />
      </g>
    );
  if (id === "night")
    return (
      <g>
        <rect x="-40" width="200" height="120" fill="#1B2347" />
        <circle cx="98" cy="20" r="9" fill="#FFF4C2" />
        <circle cx="102" cy="17" r="8" fill="#1B2347" />
        {[[14, 16], [34, 10], [20, 40], [106, 52], [10, 84], [110, 94], [64, 6], [86, 40], [-22, 24], [-28, 70], [134, 34], [144, 86]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" fill="#FFF4C2" />
        ))}
      </g>
    );
  if (id === "aurora")
    return (
      <g>
        <rect x="-40" width="200" height="120" fill="#0E2533" />
        <g transform="translate(60 0) scale(1.7 1) translate(-60 0)">
        <path d="M0 30 Q30 10 60 28 T120 22 L120 38 Q90 30 60 44 T0 46 Z" fill="#3DDC97" opacity="0.75" />
        <path d="M0 52 Q30 36 60 52 T120 46 L120 58 Q90 52 60 64 T0 64 Z" fill="#2FC6F2" opacity="0.6" />
        <path d="M0 72 Q30 60 60 74 T120 68 L120 76 Q90 72 60 82 T0 80 Z" fill="#FF7AB6" opacity="0.5" />
        </g>
      </g>
    );
  if (id === "aura") {
    const rays = Array.from({ length: 16 }, (_, i) => {
      const a1 = (Math.PI * 2 * i) / 16;
      const a2 = a1 + Math.PI / 16;
      return `M60 64 L${60 + Math.cos(a1) * 120} ${64 + Math.sin(a1) * 120} L${60 + Math.cos(a2) * 120} ${64 + Math.sin(a2) * 120} Z`;
    });
    return (
      <g>
        <rect x="-40" width="200" height="120" fill="#2A1600" />
        {rays.map((d) => (
          <path key={d} d={d} fill="#FFC21A" opacity="0.55" />
        ))}
        <circle cx="60" cy="64" r="50" fill="none" stroke="#FFE04A" strokeWidth="2" opacity="0.8" />
        <circle cx="60" cy="64" r="44" fill="none" stroke="#FFE04A" strokeWidth="1.2" opacity="0.6" />
      </g>
    );
  }
  return null;
}

/* ── 배 무늬 (배 영역에 잘려서 그려진다) ─────────────── */
function BellyPattern({ id, belly, line }: { id: string; belly: string; line: string }) {
  switch (id) {
    case "heart":
      return <path d={heart(60, 87, 8)} fill="#FF7AA0" />;
    case "stripes":
      return (
        <g fill="#9FD3F0">
          <rect x="30" y="78" width="60" height="4" rx="2" />
          <rect x="30" y="87" width="60" height="4" rx="2" />
          <rect x="30" y="96" width="60" height="4" rx="2" />
        </g>
      );
    case "dots":
      return (
        <g fill="#9FD3F0">
          {[[51, 79], [67, 81], [58, 89], [71, 93], [48, 94], [61, 99]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.8" />
          ))}
        </g>
      );
    case "star":
      return <polygon points={star(60, 87, 9)} fill="#FFCC1F" stroke={line} strokeWidth="1.5" strokeLinejoin="round" />;
    case "buttons":
      return (
        <g fill="#3B3A42">
          <circle cx="60" cy="79" r="2.6" />
          <circle cx="60" cy="88" r="2.6" />
          <circle cx="60" cy="97" r="2.6" />
        </g>
      );
    case "moon":
      return (
        <g>
          <circle cx="60" cy="87" r="8.5" fill="#FFD84A" />
          <circle cx="64" cy="84" r="7.5" fill={belly} />
        </g>
      );
    case "bolt":
      return <path d="M63 74 L52 89 L59 89 L56 101 L69 84 L62 84 L65 74 Z" fill="#FFCC1F" stroke={line} strokeWidth="1.5" strokeLinejoin="round" />;
    case "sun":
      return (
        <g>
          {Array.from({ length: 8 }, (_, i) => {
            const a = (Math.PI / 4) * i;
            return (
              <line key={i} x1={60 + Math.cos(a) * 9} y1={87 + Math.sin(a) * 9} x2={60 + Math.cos(a) * 13} y2={87 + Math.sin(a) * 13} stroke="#E8A200" strokeWidth="2.4" strokeLinecap="round" />
            );
          })}
          <circle cx="60" cy="87" r="7" fill="#FFC21A" stroke="#7A4E00" strokeWidth="1.5" />
        </g>
      );
    default:
      return null;
  }
}

/* ── 눈 ─────────────────────────── */
function Eyes({ id, line }: { id: string; line: string }) {
  const L = 50;
  const R = 70;
  const Y = 52;
  const dot = (x: number) => (
    <g key={x}>
      <circle cx={x} cy={Y} r="4.2" fill={LINE} />
      <circle cx={x - 1.3} cy={Y - 1.5} r="1.4" fill="#fff" />
    </g>
  );
  const arc = (x: number) => <path key={x} d={`M${x - 5} ${Y + 1} Q${x} ${Y - 5} ${x + 5} ${Y + 1}`} fill="none" stroke={LINE} strokeWidth="3" strokeLinecap="round" />;
  switch (id) {
    case "happy":
      return <>{[L, R].map(arc)}</>;
    case "sleepy":
      return (
        <>
          {[L, R].map((x) => (
            <path key={x} d={`M${x - 5} ${Y} Q${x} ${Y + 3.5} ${x + 5} ${Y}`} fill="none" stroke={LINE} strokeWidth="3" strokeLinecap="round" />
          ))}
        </>
      );
    case "wink":
      return (
        <>
          {dot(L)}
          {arc(R)}
        </>
      );
    case "sparkle":
      return (
        <>
          {[L, R].map((x) => (
            <g key={x}>
              <circle cx={x} cy={Y} r="5.6" fill={LINE} />
              <circle cx={x - 1.8} cy={Y - 2} r="2.1" fill="#fff" />
              <circle cx={x + 2} cy={Y + 2} r="1" fill="#fff" />
            </g>
          ))}
        </>
      );
    case "big":
      return (
        <>
          {[L, R].map((x) => (
            <g key={x}>
              <circle cx={x} cy={Y} r="7.5" fill="#fff" stroke={LINE} strokeWidth="2" />
              <circle cx={x + 1} cy={Y + 1} r="4" fill={LINE} />
              <circle cx={x - 0.2} cy={Y - 0.4} r="1.3" fill="#fff" />
            </g>
          ))}
        </>
      );
    case "glasses":
      return (
        <>
          {dot(L)}
          {dot(R)}
          <circle cx={L} cy={Y} r="8.5" fill="#fff" fillOpacity="0.25" stroke={LINE} strokeWidth="2.2" />
          <circle cx={R} cy={Y} r="8.5" fill="#fff" fillOpacity="0.25" stroke={LINE} strokeWidth="2.2" />
          <line x1={L + 8.5} y1={Y} x2={R - 8.5} y2={Y} stroke={LINE} strokeWidth="2.2" />
        </>
      );
    case "shades":
      return (
        <>
          <rect x={L - 9} y={Y - 5} width="18" height="10" rx="4" fill={LINE} />
          <rect x={R - 9} y={Y - 5} width="18" height="10" rx="4" fill={LINE} />
          <line x1={L + 9} y1={Y - 2} x2={R - 9} y2={Y - 2} stroke={LINE} strokeWidth="2.4" />
          <line x1={L - 5} y1={Y - 2} x2={L - 1} y2={Y - 2} stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
          <line x1={R - 5} y1={Y - 2} x2={R - 1} y2={Y - 2} stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
    case "hearts":
      return (
        <>
          {[L, R].map((x) => (
            <path key={x} d={heart(x, Y, 5)} fill="#E8403A" stroke={LINE} strokeWidth="1.2" />
          ))}
        </>
      );
    case "stars":
      return (
        <>
          {[L, R].map((x) => (
            <polygon key={x} points={star(x, Y, 6.5)} fill="#FFE04A" stroke={line} strokeWidth="1.5" strokeLinejoin="round" />
          ))}
        </>
      );
    default:
      return <>{[L, R].map(dot)}</>;
  }
}

/* ── 부리 ─────────────────────────── */
function Beak({ id, line }: { id: string; line: string }) {
  const fill = BEAK_FILL[id] ?? BEAK_FILL.orange;
  const stroke = id === "golden" ? "#7A4E00" : line;
  const basic = <path d="M53 59 Q60 55 67 59 Q60 68 53 59 Z" fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />;
  switch (id) {
    case "open":
      return (
        <g stroke={line} strokeWidth="2" strokeLinejoin="round">
          <path d="M54 60 Q60 72 66 60 Z" fill="#6B1E2A" />
          <path d="M52 58 Q60 54 68 58 Q60 62 52 58 Z" fill={fill} />
        </g>
      );
    case "tongue":
      return (
        <g>
          <path d="M56.5 63 Q60 74 63.5 63 Z" fill="#FF7AA0" stroke={line} strokeWidth="1.6" />
          {basic}
        </g>
      );
    case "whistle":
      return (
        <g>
          <circle cx="60" cy="61" r="4.6" fill={fill} stroke={line} strokeWidth="2" />
          <circle cx="60" cy="61" r="1.6" fill={LINE} />
        </g>
      );
    case "mustache":
      return (
        <g>
          {basic}
          <path d="M60 66 Q54 61 47 65 Q51 71 60 67.5 Q69 71 73 65 Q66 61 60 66 Z" fill="#3B2A20" />
        </g>
      );
    case "golden":
      return (
        <g>
          {basic}
          <path d="M56 58.5 Q59 57.5 61 58" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </g>
      );
    default:
      return basic;
  }
}

/* ── 목 장식 (망토는 몸 뒤에 따로) ─────────────── */
function Neck({ id, line }: { id: string; line: string }) {
  const s = { stroke: line, strokeWidth: 2, strokeLinejoin: "round" as const };
  switch (id) {
    case "scarf":
      return (
        <g {...s}>
          <path d="M74 70 L81 93 L71 94 L66 74 Z" fill="#C9483A" />
          <path d="M30 64 Q60 77 90 64 L89 73 Q60 86 31 73 Z" fill="#E85D4A" />
        </g>
      );
    case "bowtie":
      return (
        <g {...s}>
          <path d="M60 71 L47 63 L47 79 Z" fill="#E8403A" />
          <path d="M60 71 L73 63 L73 79 Z" fill="#E8403A" />
          <circle cx="60" cy="71" r="3.4" fill="#B82E2A" />
        </g>
      );
    case "bell":
      return (
        <g>
          <path d="M34 66 Q60 79 86 66" stroke="#E8403A" strokeWidth="4.5" fill="none" strokeLinecap="round" />
          <circle cx="60" cy="78" r="5.5" fill="#FFCC1F" {...s} />
          <line x1="60" y1="79" x2="60" y2="83" stroke={line} strokeWidth="1.6" />
        </g>
      );
    case "bandana":
      return (
        <g>
          <path d="M37 66 Q60 76 83 66 L60 90 Z" fill="#3D7BE0" {...s} />
          {[[52, 74], [66, 75], [60, 82]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" fill="#fff" />
          ))}
        </g>
      );
    case "tie":
      return (
        <g {...s}>
          <path d="M58 76 L62 76 L66 96 L60 102 L54 96 Z" fill="#2E5AAC" />
          <path d="M55.5 69 L64.5 69 L62.5 76 L57.5 76 Z" fill="#2E5AAC" />
        </g>
      );
    case "pearls":
      return (
        <g>
          {Array.from({ length: 9 }, (_, t) => (
            <circle key={t} cx={40 + 5 * t} cy={68 + 7 * Math.sin((Math.PI * t) / 8)} r="2.7" fill="#FFFDF6" stroke={line} strokeWidth="1" />
          ))}
        </g>
      );
    case "medal":
      return (
        <g>
          <path d="M51 64 L60 82 L69 64" stroke="#2FC6F2" strokeWidth="5" fill="none" strokeLinejoin="round" />
          <circle cx="60" cy="85" r="7.5" fill="#FFC21A" {...s} />
          <polygon points={star(60, 85, 4.2)} fill="#FFF3B0" />
        </g>
      );
    case "cape":
      return <circle cx="60" cy="70" r="4.5" fill="#FFD84A" {...s} />;
    default:
      return null;
  }
}

function Cape() {
  return <path d="M30 60 Q60 74 90 60 L106 114 Q60 122 14 114 Z" fill="#C2202B" stroke={LINE} strokeWidth="2.4" strokeLinejoin="round" />;
}

/* ── 모자 ─────────────────────────── */
function Hat({ id, line }: { id: string; line: string }) {
  const s = { stroke: line, strokeWidth: 2.2, strokeLinejoin: "round" as const };
  switch (id) {
    case "beanie":
      return (
        <g>
          <path d="M35 41 Q33 14 60 14 Q87 14 85 41 Z" fill="#E85D4A" {...s} />
          <path d="M34 39 Q60 29 86 39" stroke="#FFF1D6" strokeWidth="8" fill="none" strokeLinecap="round" />
          <circle cx="60" cy="12" r="6" fill="#FFF1D6" {...s} />
        </g>
      );
    case "cap":
      return (
        <g {...s}>
          <path d="M60 37 Q90 33 101 41 Q88 47 60 42 Z" fill="#2C5FB8" />
          <path d="M36 40 Q36 15 60 15 Q84 15 84 40 Z" fill="#3D7BE0" />
          <circle cx="60" cy="15" r="3" fill="#2C5FB8" />
        </g>
      );
    case "bow":
      return (
        <g {...s}>
          <path d="M78 30 L65 21 L65 39 Z" fill="#FF6FA0" />
          <path d="M78 30 L91 21 L91 39 Z" fill="#FF6FA0" />
          <circle cx="78" cy="30" r="4" fill="#E04A82" />
        </g>
      );
    case "sprout":
      return (
        <g>
          <path d="M60 29 Q59 20 60 13" stroke="#4E9A3A" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx="53" cy="12" rx="7" ry="4" fill="#7BD77A" transform="rotate(-25 53 12)" {...s} />
          <ellipse cx="67" cy="12" rx="7" ry="4" fill="#7BD77A" transform="rotate(25 67 12)" {...s} />
        </g>
      );
    case "headphones":
      return (
        <g>
          <path d="M28 52 Q28 17 60 17 Q92 17 92 52" stroke="#3B3A42" strokeWidth="5" fill="none" />
          <rect x="21" y="44" width="11" height="19" rx="5" fill="#FF4F9A" {...s} />
          <rect x="88" y="44" width="11" height="19" rx="5" fill="#FF4F9A" {...s} />
        </g>
      );
    case "party":
      return (
        <g transform="rotate(14 60 30)">
          <path d="M47 32 L60 3 L73 32 Z" fill="#FFCC1F" {...s} />
          <path d="M52 22 L68 22 M55 14 L65 14" stroke="#FF4F9A" strokeWidth="3" />
          <circle cx="60" cy="3" r="4" fill="#FF4F9A" {...s} />
        </g>
      );
    case "pirate":
      return (
        <g>
          <path d="M27 37 Q60 2 93 37 Q60 26 27 37 Z" fill="#22202A" {...s} />
          <path d="M29 36 Q60 26 91 36" stroke="#FFCC1F" strokeWidth="2.4" fill="none" />
          <circle cx="60" cy="22" r="4.4" fill="#fff" />
          <circle cx="58.4" cy="21.6" r="1" fill="#22202A" />
          <circle cx="61.6" cy="21.6" r="1" fill="#22202A" />
        </g>
      );
    case "halo":
      return <ellipse cx="60" cy="14" rx="18" ry="5" fill="none" stroke="#FFE04A" strokeWidth="4" />;
    case "crown":
      return (
        <g>
          <path d="M37 34 L39 9 L50 22 L60 4 L70 22 L81 9 L83 34 Z" fill="#FFD84A" stroke="#7A4E00" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="60" cy="26" r="3.2" fill="#E8403A" />
          <circle cx="47" cy="28" r="2.4" fill="#2FC6F2" />
          <circle cx="73" cy="28" r="2.4" fill="#2FC6F2" />
        </g>
      );
    default:
      return null;
  }
}

/* ── 손 소품 (오른쪽 지느러미 끝, 약 100,72) ─────────── */
function Hand({ id, line }: { id: string; line: string }) {
  const s = { stroke: line, strokeWidth: 1.8, strokeLinejoin: "round" as const };
  switch (id) {
    case "fish":
      return (
        <g {...s}>
          <path d="M110 68 L117 62 L117 76 Z" fill="#4E93C7" />
          <ellipse cx="102" cy="69" rx="9" ry="5.5" fill="#6FB7E8" />
          <circle cx="97" cy="68" r="1" fill={LINE} stroke="none" />
        </g>
      );
    case "icecream":
      return (
        <g {...s}>
          <path d="M95 72 L105 72 L100 90 Z" fill="#E8B46A" />
          <circle cx="100" cy="68" r="6.5" fill="#FF9DB8" />
          <circle cx="100" cy="61" r="2" fill="#E8403A" />
        </g>
      );
    case "balloon":
      return (
        <g>
          <path d="M99 78 Q108 56 104 38" stroke={line} strokeWidth="1.4" fill="none" />
          <ellipse cx="104" cy="27" rx="10" ry="12" fill="#FF4F9A" {...s} />
          <path d="M102 39 L106 39 L104 36 Z" fill="#FF4F9A" {...s} />
          <path d="M99 21 Q101 18 104 18" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      );
    case "lollipop":
      return (
        <g>
          <line x1="100" y1="82" x2="100" y2="64" stroke="#FFFDF6" strokeWidth="3" />
          <circle cx="100" cy="58" r="8" fill="#FF7AB6" {...s} />
          <path d="M100 58 m-4 0 a4 4 0 1 1 4 4" stroke="#fff" strokeWidth="2" fill="none" />
        </g>
      );
    case "flower":
      return (
        <g>
          <path d="M100 82 Q100 70 102 62" stroke="#4E9A3A" strokeWidth="2.5" fill="none" />
          {Array.from({ length: 5 }, (_, i) => {
            const a = (Math.PI * 2 * i) / 5;
            return <circle key={i} cx={102 + Math.cos(a) * 5} cy={57 + Math.sin(a) * 5} r="3.8" fill="#FFCC1F" {...s} strokeWidth="1.2" />;
          })}
          <circle cx="102" cy="57" r="2.8" fill="#E8590C" />
        </g>
      );
    case "mug":
      return (
        <g>
          <path d="M98 62 Q96 58 98 54 M103 62 Q101 58 103 54" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.9" />
          <path d="M106 69 Q112 69 112 74 Q112 79 106 78" fill="none" stroke={line} strokeWidth="2" />
          <rect x="93" y="65" width="14" height="14" rx="2.5" fill="#E85D4A" {...s} />
        </g>
      );
    case "gamepad":
      return (
        <g>
          <rect x="88" y="72" width="24" height="12" rx="6" fill="#3B3A42" {...s} />
          <path d="M94 78 h5 M96.5 75.5 v5" stroke="#FFFDF6" strokeWidth="1.8" />
          <circle cx="105" cy="76.5" r="1.6" fill="#FF4F9A" />
          <circle cx="108" cy="79.5" r="1.6" fill="#2FC6F2" />
        </g>
      );
    case "wand":
      return (
        <g>
          <line x1="97" y1="86" x2="106" y2="60" stroke="#8A5A2B" strokeWidth="3" strokeLinecap="round" />
          <polygon points={star(107, 55, 8)} fill="#FFE04A" {...s} />
        </g>
      );
    case "scepter":
      return (
        <g>
          <line x1="97" y1="92" x2="104" y2="52" stroke="#FFC21A" strokeWidth="4" strokeLinecap="round" />
          <line x1="97" y1="92" x2="104" y2="52" stroke="#7A4E00" strokeWidth="1" />
          <circle cx="105" cy="46" r="7" fill="#FFD84A" stroke="#7A4E00" strokeWidth="2" />
          <circle cx="105" cy="46" r="3" fill="#E8403A" />
          <path d="M105 39 V34 M102.5 36.5 H107.5" stroke="#7A4E00" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    default:
      return null;
  }
}

/* ── 조립 ─────────────────────────── */
type Ids = Record<TraitKey, string>;

const BODY_PATH = "M60 27 C84 27 94 50 94 72 C94 95 80 109 60 109 C40 109 26 95 26 72 C26 50 36 27 60 27 Z";

/** 도감 미리보기에서 바꿀 부위 외에 쓰는 기본 펭귄 */
const BASE_IDS: Ids = { body: "navy", belly: "plain", eyes: "dot", beak: "orange", hat: "none", neck: "none", hand: "none", background: "cream" };

/**
 * 펭귄 레이어를 그린다.
 * only: 그 부위만 그린다 (도감 실루엣용)
 */
function Figure({ ids, showBg, only, uid }: { ids: Ids; showBg: boolean; only?: TraitKey; uid: string }) {
  const body = BODY[ids.body] ?? BODY.navy;
  const line = body.line;
  const feet = ids.body === "gold" || ids.beak === "golden" ? "#FFB000" : "#F39A2B";
  const bodyClip = `pb${uid}`;
  const bellyClip = `pl${uid}`;
  const has = (k: TraitKey) => !only || only === k;

  return (
    <>
      <defs>
        <clipPath id={bodyClip}>
          <path d={BODY_PATH} />
        </clipPath>
        <clipPath id={bellyClip}>
          <ellipse cx="60" cy="87" rx="23" ry="21" />
        </clipPath>
      </defs>
      {showBg && has("background") && <Background id={ids.background} />}
      {ids.neck === "cape" && has("neck") && <Cape />}

      {has("body") && (
        <>
          {/* 발·지느러미 (몸 뒤로 살짝 숨김) */}
          <ellipse cx="47" cy="107" rx="10" ry="5" fill={feet} stroke={line} strokeWidth="2.4" />
          <ellipse cx="73" cy="107" rx="10" ry="5" fill={feet} stroke={line} strokeWidth="2.4" />
          <ellipse cx="29" cy="78" rx="7.5" ry="15" fill={body.fill} stroke={line} strokeWidth="2.4" transform="rotate(22 29 78)" />
          <ellipse cx="92" cy="72" rx="7.5" ry="15" fill={body.fill} stroke={line} strokeWidth="2.4" transform="rotate(-42 92 72)" />

          {/* 몸 */}
          <path d={BODY_PATH} fill={body.fill} />
          <g clipPath={`url(#${bodyClip})`}>
            {ids.body === "cosmic" &&
              [[36, 46], [84, 56], [31, 80], [89, 88], [44, 36], [79, 38]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" fill="#FFF4C2" />)}
            <ellipse cx="60" cy="54" rx="22" ry="16" fill={body.belly} />
            <ellipse cx="60" cy="87" rx="23" ry="21" fill={body.belly} />
            {!only && (
              <g clipPath={`url(#${bellyClip})`}>
                <BellyPattern id={ids.belly} belly={body.belly} line={line} />
              </g>
            )}
          </g>
          {(ids.body === "ice" || ids.body === "gold") && (
            <path d="M36 50 Q38 39 46 33" stroke={ids.body === "gold" ? "#FFF3B0" : "#fff"} strokeWidth="3" fill="none" strokeLinecap="round" />
          )}
          <path d={BODY_PATH} fill="none" stroke={line} strokeWidth="2.6" />
        </>
      )}

      {/* 배 무늬만 그릴 때: 무늬 없는 흰 배는 배 모양 자체를 보여준다 */}
      {only === "belly" &&
        (ids.belly === "plain" ? (
          <ellipse cx="60" cy="87" rx="23" ry="21" fill={body.belly} />
        ) : (
          <g clipPath={`url(#${bellyClip})`}>
            <BellyPattern id={ids.belly} belly={body.belly} line={line} />
          </g>
        ))}

      {/* 얼굴 */}
      {!only && ids.eyes !== "shades" && (
        <>
          <ellipse cx="43" cy="60" rx="4.5" ry="2.8" fill="#FF9DB0" opacity="0.75" />
          <ellipse cx="77" cy="60" rx="4.5" ry="2.8" fill="#FF9DB0" opacity="0.75" />
        </>
      )}
      {has("eyes") && <Eyes id={ids.eyes} line={line} />}
      {has("beak") && <Beak id={ids.beak} line={line} />}
      {has("neck") && <Neck id={ids.neck} line={line} />}
      {has("hat") && <Hat id={ids.hat} line={line} />}
      {has("hand") && <Hand id={ids.hand} line={line} />}
    </>
  );
}

interface Props {
  dna: string;
  grade: Rarity;
  /** 카드에서는 배경까지, 기계 안에서는 펭귄만 */
  showBg?: boolean;
  className?: string;
  title?: string;
  /** 단독 SVG 파일로 쓸 때 픽셀 크기 */
  size?: number;
}

/** 같은 문서에 펭귄이 여러 마리 있어도 clipPath id가 겹치지 않게 */
const cleanId = (id: string) => id.replace(/[^a-zA-Z0-9]/g, "");

/** 펭귄 그림 (훅 없음). uid는 문서 안에서 겹치지 않는 문자열 */
export function PenguinSvg({ dna, grade, showBg = false, className, title, size, uid }: Props & { uid: string }) {
  const t = decodeDna(dna, grade);
  const ids = Object.fromEntries(TRAIT_KEYS.map((k) => [k, t[k].id])) as Ids;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <Figure ids={ids} showBg={showBg} uid={cleanId(uid)} />
    </svg>
  );
}

export function PenguinArt(props: Props) {
  return <PenguinSvg {...props} uid={useId()} />;
}

/** 도감 타일에서 부위별로 잘라 보여줄 영역 */
const CROP: Record<TraitKey, string> = {
  body: "4 0 112 118",
  belly: "30 60 60 50",
  eyes: "32 34 56 36",
  beak: "40 42 40 34",
  hat: "12 -4 96 72",
  neck: "8 52 104 68",
  hand: "70 10 50 88",
  background: "0 0 120 120",
};

/**
 * 특성 도감 타일 그림.
 * 발견: 기본 펭귄에 그 특성을 입혀 해당 부위만 잘라 보여준다.
 * 미발견: 그 부위의 모양만 검은 실루엣으로 ("없음"은 기본 펭귄 전체 실루엣).
 */
export function TraitPreview({ part, variantId, found, className }: { part: TraitKey; variantId: string; found: boolean; className?: string }) {
  const uid = cleanId(useId());
  const ids = { ...BASE_IDS, [part]: variantId };
  const none = variantId === "none";
  const only: TraitKey = none ? "body" : part;
  // 배경은 모양이 모두 사각형이라 검게 칠하면 구분이 안 된다 → 무늬만 흐린 회색으로
  const hidden = part === "background" ? "silhouette-bg" : "silhouette";
  return (
    <svg viewBox={none ? CROP.body : CROP[part]} className={`${className ?? ""} ${found ? "" : hidden}`} aria-hidden>
      {found ? <Figure ids={ids} showBg={part === "background"} uid={uid} /> : <Figure ids={ids} showBg={part === "background"} only={only} uid={uid} />}
    </svg>
  );
}

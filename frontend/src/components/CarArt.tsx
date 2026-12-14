// Side view of a car (SVG), drawn like in the UI mock-up. Shown when the photo of a car cannot be
// loaded (no internet), see CarPhoto.tsx.
// The database has no car type or colour, so the body is chosen from the seats / model name
// and the colour from the car id (always the same colour for the same car).
import { useId } from "react";

type Shape = {
  body: string;
  windows: string[];
  wheels: number[];
  wy: number;
  r: number;
  door: number;
  tail: [number, number];
  head: [number, number];
  rails?: boolean;
};

const SHAPES: Record<"hatch" | "sedan" | "suv" | "van" | "ev", Shape> = {
  hatch: {
    body: "M14 74 L14 56 Q14 49 21 47 L42 31 Q47 27 54 27 L124 26 Q133 26 139 31 L166 47 L208 51 Q221 53 225 61 L227 69 Q227 75 221 75 L200 75 A18 18 0 0 0 164 75 L78 75 A18 18 0 0 0 42 75 L20 75 Q14 75 14 74 Z",
    windows: ["M48 34 Q51 31 56 31 L94 30.6 L94 48 L48 48 Z", "M100 30.5 L122 30 Q129 30 134 34 L155 47 L100 47.7 Z"],
    wheels: [60, 182], wy: 75, r: 14, door: 100, tail: [14, 52], head: [209, 53],
  },
  sedan: {
    body: "M10 72 L10 58 Q10 52 17 51 L44 48 L68 30 Q73 26 80 26 L134 25 Q142 25 148 30 L170 47 L212 51 Q224 53 227 61 L229 69 Q229 74 223 74 L203 74 A18 18 0 0 0 167 74 L75 74 A18 18 0 0 0 39 74 L16 74 Q10 74 10 72 Z",
    windows: ["M74 33 Q77 30 82 30 L108 29.6 L108 47.6 L64 48 Z", "M114 29.5 L133 29 Q140 29 144 33 L160 47 L114 47.5 Z"],
    wheels: [57, 185], wy: 74, r: 14, door: 114, tail: [10, 53], head: [212, 53],
  },
  suv: {
    body: "M12 72 L12 50 Q12 42 20 40 L36 22 Q40 17 48 17 L134 16 Q143 16 148 22 L170 40 L210 44 Q224 46 227 56 L229 68 Q229 74 222 74 L202 74 A20 20 0 0 0 162 74 L80 74 A20 20 0 0 0 40 74 L18 74 Q12 74 12 72 Z",
    windows: ["M42 25 Q45 21 51 21 L93 20.6 L93 40 L42 40 Z", "M99 20.5 L132 20 Q139 20 143 25 L160 39 L99 39.6 Z"],
    wheels: [60, 182], wy: 74, r: 16, door: 100, tail: [12, 46], head: [210, 47], rails: true,
  },
  van: {
    body: "M10 72 L10 22 Q10 14 18 14 L150 14 Q160 14 166 22 L190 44 L216 48 Q226 50 228 58 L229 68 Q229 74 222 74 L203 74 A18 18 0 0 0 167 74 L73 74 A18 18 0 0 0 37 74 L16 74 Q10 74 10 72 Z",
    windows: ["M22 20 L88 20 L88 38 L22 38 Z", "M104 20 L150 20 Q156 20 160 26 L176 42 L104 42 Z"],
    wheels: [55, 185], wy: 74, r: 14, door: 96, tail: [10, 44], head: [214, 50],
  },
  ev: {
    body: "M14 72 L14 56 Q14 48 22 46 L46 28 Q52 24 60 24 L120 24 Q130 24 138 30 L172 48 L212 52 Q224 54 226 62 L227 69 Q227 74 221 74 L200 74 A18 18 0 0 0 164 74 L78 74 A18 18 0 0 0 42 74 L20 74 Q14 74 14 72 Z",
    windows: ["M52 31 Q56 28 62 28 L95 28 L95 47 L50 47 Z", "M101 28 L120 28 Q128 28 134 32 L160 47 L101 47 Z"],
    wheels: [60, 182], wy: 74, r: 14, door: 102, tail: [14, 50], head: [210, 54],
  },
};

const COLOURS = ["#B8332B", "#2C5AA0", "#E9ECEF", "#2B2F36", "#7F8893", "#C3C8CF", "#2F6B4F", "#E3B23C", "#D9772B"];
const SUV = /rav4|x[1-7]\b|q[2-8]\b|tiguan|kodiaq|karoq|qashqai|cr-?v|sportage|tucson|3008|5008|duster|kuga|captur|xc[4-9]0|touareg|range|land|jeep|niro/i;
const EV = /model [3sxy]|id\.?\d|zoe|leaf|ioniq|ev\d|e-golf|e-208|mach-e|enyaq|taycan|polestar/i;
const VAN = /trafic|transit|vito|sprinter|master|kangoo|caddy|transporter|multivan|jumper|boxer|ducato|berlingo|vivaro/i;
const PREMIUM = /bmw|mercedes|audi|volvo|lexus|tesla|jaguar|porsche/i;

export type CarLike = { id?: number; brand: string; model: string; seats?: number };

function carShape(car: CarLike): keyof typeof SHAPES {
  if ((car.seats ?? 5) >= 7 || VAN.test(car.model)) return "van";
  if (EV.test(car.model)) return "ev";
  if (SUV.test(car.model)) return "suv";
  if (PREMIUM.test(car.brand)) return "sedan";
  return "hatch";
}

function carColour(car: CarLike): string {
  const seed = car.id ?? [...`${car.brand}${car.model}`].reduce((a, c) => a + c.charCodeAt(0), 0);
  return COLOURS[(seed * 7) % COLOURS.length];
}

export default function CarArt({ car, className, label }: { car: CarLike; className?: string; label?: string }) {
  const gradient = `car${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const s = SHAPES[carShape(car)];
  return (
    <svg
      viewBox="0 0 240 96"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.24" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.14" />
        </linearGradient>
      </defs>
      <ellipse cx="120" cy={s.wy + 14} rx="100" ry="4" fill="rgba(0,0,0,.16)" />
      {s.rails && <path d="M50 14 H132" stroke="#2a2f37" strokeWidth="3" strokeLinecap="round" />}
      <path d={s.body} fill={carColour(car)} stroke="rgba(0,0,0,.35)" strokeWidth="1.2" />
      <path d={s.body} fill={`url(#${gradient})`} />
      {s.windows.map((w) => <path key={w} d={w} fill="#2b3440" />)}
      <path d={`M${s.door} 50 L${s.door + 2} 72`} stroke="rgba(0,0,0,.28)" strokeWidth="1.2" />
      <rect x={s.door + 8} y="53" width="10" height="2.6" rx="1.3" fill="rgba(0,0,0,.35)" />
      <rect x={s.tail[0]} y={s.tail[1]} width="4.5" height="8" rx="1.5" fill="#d23a2f" />
      <rect x={s.head[0]} y={s.head[1]} width="12" height="4.5" rx="2" fill="#fff4c2" stroke="rgba(0,0,0,.25)" strokeWidth="0.6" />
      {s.wheels.map((x) => {
        const arch = s.r + 3.5;
        return (
          <g key={x}>
            <path d={`M${x - arch} ${s.wy + 1} A${arch} ${arch} 0 0 1 ${x + arch} ${s.wy + 1} Z`} fill="#1b1f25" />
            <circle cx={x} cy={s.wy} r={s.r} fill="#22262d" />
            <circle cx={x} cy={s.wy} r={s.r * 0.52} fill="#c4cad2" />
            <circle cx={x} cy={s.wy} r="2.4" fill="#5a616b" />
          </g>
        );
      })}
    </svg>
  );
}

import { memo, useId } from "react";
import type { Light, Place, Scene, Weather } from "@/lib/scene";

const W = 1280;
const H = 260;
const GROUND = 240;
/** For a whole screen: more sky above, some ground below for the subtitles, and a little closer by. */
const TALL = -250;
const LOW = 330;
const boxOf = (tall: boolean) => (tall ? `124 ${TALL} 1031 ${LOW - TALL}` : `0 0 ${W} ${H}`);

/** The same "random" numbers every time, so a place always looks the same. */
function dice(seed: number) {
  let s = seed;
  return (from: number, to: number) => {
    s = (s * 16807) % 2147483647;
    return from + (s / 2147483647) * (to - from);
  };
}

interface Layers {
  far: string;
  near: string;
  /** Lit windows. */
  lights: [number, number][];
  /** Extra lines, such as masts. */
  lines?: string;
}

function gables(): Layers {
  const roll = dice(41);
  let far = "";
  let near = "";
  const lights: [number, number][] = [];
  for (let x = 0; x < W;) {
    const w = Math.round(roll(40, 68));
    const top = GROUND - roll(50, 96);
    far += `M${x} ${H}V${top}l${w / 2} -26l${w / 2} 26V${H}Z`;
    x += w;
  }
  far += `M596 ${H}V76l16 -56l16 56V${H}Z`;
  for (let x = 0; x < W;) {
    const s = Math.round(roll(9, 14));
    const top = GROUND - roll(20, 58);
    // Stepped gables, three steps up and three down.
    near += `M${x} ${H}V${top}h${s}v-10h${s}v-10h${s}v-10h${s}v10h${s}v10h${s}v10h${s}V${H}Z`;
    for (const k of [1.4, 4.6]) if (roll(0, 1) < 0.6) lights.push([x + k * s, top + 10]);
    x += s * 7;
  }
  return { far, near, lights };
}

function towers(): Layers {
  const roll = dice(7);
  let far = "";
  let near = "";
  const lights: [number, number][] = [];
  for (let x = 0; x < W;) {
    const w = Math.round(roll(34, 70));
    const top = GROUND - roll(70, 185);
    far += `M${x} ${H}V${top}h${w}V${H}Z`;
    if (roll(0, 1) < 0.25) far += `M${x + w / 2 - 1} ${top}v-24h2v24Z`;
    x += w + Math.round(roll(0, 10));
  }
  for (let x = 0; x < W;) {
    const w = Math.round(roll(56, 104));
    const top = GROUND - roll(20, 96);
    near += `M${x} ${H}V${top}h${w}V${H}Z`;
    for (let y = top + 12; y < GROUND - 12; y += 20)
      for (let c = x + 10; c < x + w - 12; c += 18) if (roll(0, 1) < 0.33) lights.push([c, y]);
    x += w + 3;
  }
  return { far, near, lights };
}

function harbour(): Layers {
  const town = gables();
  const roll = dice(19);
  let near = `M0 ${H}V222h${W}V${H}Z`;
  let lines = "";
  for (const x of [150, 380, 700, 930, 1130]) {
    const size = roll(0.8, 1.25);
    const mast = 222 - 130 * size;
    near += `M${x - 70 * size} 204h${140 * size}l${-18 * size} 24h${-104 * size}Z`;
    lines += `M${x} 206V${mast}M${x - 34 * size} 206V${mast + 26}M${x - 24 * size} ${mast + 30}h${48 * size}M${x - 30 * size} ${mast + 62}h${60 * size}M${x} ${mast}l${66 * size} ${204 - mast}M${x - 34 * size} ${mast + 26}l${-34 * size} ${178 - mast}`;
  }
  return {
    far: town.far,
    near,
    lines,
    lights: town.lights.slice(4, 14).map(([x], i) => [x, 206 - (i % 3) * 14]),
  };
}

function sea(): Layers {
  const wave = (y: number, step: number, rise: number) => {
    let d = `M0 ${H}V${y}`;
    for (let x = 0; x < W; x += step) d += `q${step / 4} ${-rise} ${step / 2} 0t${step / 2} 0`;
    return `${d}V${H}Z`;
  };
  return {
    far: `${wave(178, 160, 5)}M870 180l10 12h74l12 -12ZM900 176v-44l34 40ZM898 176v-34l-22 32Z`,
    near: wave(212, 220, 12),
    lights: [[918, 184]],
  };
}

function hills(seed: number, y: number, rise: number, step: number): string {
  const roll = dice(seed);
  let d = `M0 ${H}V${y}`;
  for (let x = 0; x < W; x += step) {
    const top = y - roll(rise * 0.3, rise);
    d += `C${x + step * 0.3} ${top} ${x + step * 0.6} ${top} ${x + step} ${y - roll(0, rise * 0.3)}`;
  }
  return `${d}V${H}Z`;
}

function country(): Layers {
  let near = hills(23, 226, 26, 320);
  const tree = (x: number, y: number, r: number) =>
    `M${x - 2} ${y}h4v${-r}h-4ZM${x - r} ${y - r * 1.5}a${r} ${r * 1.1} 0 1 0 ${2 * r} 0a${r} ${r * 1.1} 0 1 0 ${-2 * r} 0Z`;
  for (const [x, y, r] of [
    [120, 222, 20],
    [160, 224, 15],
    [540, 220, 17],
    [980, 220, 22],
    [1022, 222, 16],
    [1210, 222, 19],
  ])
    near += tree(x, y, r);
  near += "M720 224v-34l34 -20l34 20v34ZM788 224v-22h46v22Z";
  return {
    far: hills(5, 196, 60, 426),
    near,
    lights: [
      [738, 200],
      [760, 200],
    ],
  };
}

function forest(): Layers {
  const firs = (seed: number, base: number, low: number, high: number, gap: number) => {
    const roll = dice(seed);
    let d = `M0 ${H}V${base}h${W}V${H}Z`;
    for (let x = -10; x < W; x += roll(gap * 0.6, gap * 1.3)) {
      const h = roll(low, high);
      const w = h * 0.36;
      d += `M${x} ${base + 4}l${w / 2} ${-h * 0.45}h${-w * 0.16}l${w * 0.3} ${-h * 0.32}h${-w * 0.12}l${w * 0.25} ${-h * 0.3}l${w * 0.25} ${h * 0.3}h${-w * 0.12}l${w * 0.3} ${h * 0.32}h${-w * 0.16}l${w / 2} ${h * 0.45}Z`;
    }
    return d;
  };
  return { far: firs(11, 214, 80, 150, 38), near: firs(29, 238, 90, 170, 74), lights: [] };
}

function peaks(seed: number, base: number, low: number, high: number, step: number): string {
  const roll = dice(seed);
  let d = `M0 ${H}V${base - low}`;
  for (let x = 0; x < W; x += step)
    d += `L${x + step * roll(0.35, 0.6)} ${base - roll(low, high)}L${x + step} ${base - roll(low * 0.3, low)}`;
  return `${d}V${H}Z`;
}

const dunes = (): Layers => ({
  far: hills(31, 206, 44, 512),
  near: hills(8, 234, 34, 640),
  lights: [],
});
const mountains = (): Layers => ({
  far: peaks(3, 220, 60, 180, 214),
  near: peaks(17, 246, 24, 84, 160),
  lights: [],
});

const DRAW: Record<Exclude<Place, "indoors">, () => Layers> = {
  town: gables,
  city: towers,
  harbour,
  sea,
  country,
  forest,
  mountains,
  desert: dunes,
};
const drawn = new Map<string, Layers>();
function layersOf(place: Exclude<Place, "indoors">): Layers {
  if (!drawn.has(place)) drawn.set(place, DRAW[place]());
  return drawn.get(place)!;
}

interface Sky {
  top: string;
  low: string;
  far: string;
  near: string;
  /** Sun or moon. */
  orb: { x: number; y: number; r: number; color: string };
  windows: number;
}

const SKIES: Record<Light, Sky> = {
  morning: {
    top: "#5d7f95",
    low: "#e9bf94",
    far: "#7d7b7c",
    near: "#453f3d",
    orb: { x: 250, y: 96, r: 26, color: "#ffe9b8" },
    windows: 0,
  },
  day: {
    top: "#4f7ea3",
    low: "#c4d6da",
    far: "#7f929c",
    near: "#3e484c",
    orb: { x: 980, y: 52, r: 24, color: "#fff6d8" },
    windows: 0,
  },
  evening: {
    top: "#2b2036",
    low: "#c8683a",
    far: "#5a3438",
    near: "#24171a",
    orb: { x: 880, y: 92, r: 26, color: "#f6a552" },
    windows: 0.9,
  },
  night: {
    top: "#090d18",
    low: "#2c4059",
    far: "#18222f",
    near: "#0c1119",
    orb: { x: 960, y: 56, r: 22, color: "#e6e4d4" },
    windows: 1,
  },
};

/** Clouds take the color out of the sky, and the sun with it. */
function under(weather: Weather, light: Light): Sky {
  const sky = SKIES[light];
  if (weather === "clear") return sky;
  const grey: Record<Light, [string, string]> = {
    morning: ["#6a7479", "#a9aca9"],
    day: ["#66727a", "#a3adb1"],
    evening: ["#2c2b35", "#6f5650"],
    night: ["#111722", "#33414f"],
  };
  const stormy: Record<Light, [string, string]> = {
    morning: ["#3d464c", "#7f8584"],
    day: ["#3a444c", "#7a858a"],
    evening: ["#1d1c25", "#4f4044"],
    night: ["#0a0e16", "#232e3a"],
  };
  const [top, low] = (weather === "storm" ? stormy : grey)[light];
  return {
    ...sky,
    top,
    low,
    orb: { ...sky.orb, r: 0 },
    windows: Math.max(0.5, sky.windows),
  };
}

/** Stars that twinkle, a few at a time. */
const stars = (() => {
  const roll = dice(77);
  return Array.from({ length: 110 }, (_, i) => ({
    x: roll(0, W),
    y: roll(TALL, 150),
    r: roll(0.5, 1.5),
    group: i % 3,
  }));
})();

/** A few birds that cross the sky by day. */
const FLOCK = [
  [0, 0, 1],
  [26, 12, 0.8],
  [44, -7, 0.9],
  [78, 9, 0.7],
]
  .map(([x, y, s]) => `M${x} ${y}q${5 * s} ${-6 * s} ${10 * s} 0q${5 * s} ${-6 * s} ${10 * s} 0`)
  .join("");

function View({
  place,
  light,
  sky,
  top,
  fill,
}: {
  place: Exclude<Place, "indoors">;
  light: Light;
  sky: Sky;
  /** Where the sky starts. */
  top: number;
  fill: string;
}) {
  const { far, near, lights, lines } = layersOf(place);
  // With a whole screen of sky, the sun or moon stands higher.
  const y = sky.orb.y + top * (light === "night" ? 0.5 : light === "day" ? 0.6 : 0.1);
  const open = sky.orb.r > 0;
  return (
    <>
      <rect y={top} width={W} height={H - top} fill={fill} />
      {open && light === "night" && (
        <g fill="#e9ecf2">
          {[0, 1, 2].map((group) => (
            <g key={group} className="scene-stars" style={{ animationDelay: `${group * -2.3}s` }}>
              {stars
                .filter((s) => s.group === group && s.y > top)
                .map((s) => (
                  <circle key={s.x} cx={s.x} cy={s.y} r={s.r} />
                ))}
            </g>
          ))}
        </g>
      )}
      {open && (
        <>
          <circle cx={sky.orb.x} cy={y} r={sky.orb.r * 2.4} fill={sky.orb.color} opacity="0.12" />
          <circle cx={sky.orb.x} cy={y} r={sky.orb.r} fill={sky.orb.color} />
        </>
      )}
      {open && (light === "morning" || light === "day") && (
        <g className="scene-birds">
          <path
            d={FLOCK}
            transform={`translate(0 ${72 + top * 0.35})`}
            stroke={sky.near}
            strokeWidth="1.8"
            fill="none"
          />
        </g>
      )}
      <path d={far} fill={sky.far} />
      {lines && <path d={lines} stroke={sky.near} strokeWidth="2.5" fill="none" />}
      <path d={near} fill={sky.near} />
      {top < 0 && <rect y={H - 1} width={W} height={LOW - H + 1} fill={sky.near} />}
      <g fill="#f3c264" opacity={sky.windows}>
        {lights.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="7" height="11" />
        ))}
      </g>
    </>
  );
}

/** How far everything falls before it starts again, without a visible seam. */
const FALL = 260;
const drops = Array.from({ length: 90 }, (_, i) => [(i * 97) % (W + 100), (i * 53) % FALL]);

/** Copies of what falls, below each other, from above the top of the view down to the ground. */
function copies(top: number): number[] {
  const found = [];
  for (let y = top - FALL; y < (top < 0 ? LOW : H); y += FALL) found.push(y);
  return found;
}

/** One curtain of rain. It moves 70 to the left while it falls once, along its own slant. */
function Rain({ top, className, long, opacity }: { top: number; className: string; long: number; opacity: number }) {
  return (
    <path
      className={className}
      d={copies(top)
        .flatMap((from) =>
          drops.map(([x, y]) => {
            // Every copy continues the slant of the one above it.
            const at = (((x - (70 / FALL) * (from - top)) % (W + 100)) + W + 100) % (W + 100);
            return `M${at.toFixed(1)} ${from + y}l${(-0.27 * long).toFixed(1)} ${long}`;
          }),
        )
        .join("")}
      stroke="#b7c5cf"
      strokeWidth="1.2"
      opacity={opacity}
    />
  );
}

function Snow({ top, className, size }: { top: number; className: string; size: number }) {
  return (
    <g className={className} fill="#f2f4f5" opacity="0.8">
      {copies(top).flatMap((from) =>
        drops.map(([x, y], i) => (
          <circle key={`${from}-${x}`} cx={x} cy={from + y} r={size * (1.2 + (i % 3) * 0.6)} />
        )),
      )}
    </g>
  );
}

function Falling({ weather, top = 0 }: { weather: Weather; top?: number }) {
  const fog = useId();
  const wet = weather === "rain" || weather === "storm";
  return (
    <>
      {wet && (
        <>
          <Rain top={top} className="scene-rain-far" long={17} opacity={0.28} />
          <Rain top={top} className="scene-rain" long={weather === "storm" ? 38 : 27} opacity={0.5} />
        </>
      )}
      {weather === "storm" && (
        <rect y={top} width={W} height={LOW - top} fill="#dfe8f5" className="scene-lightning" />
      )}
      {weather === "snow" && (
        <>
          <Snow top={top} className="scene-snow-far" size={0.7} />
          <Snow top={top} className="scene-snow" size={1.1} />
        </>
      )}
      {weather === "fog" && (
        <>
          <defs>
            <radialGradient id={fog}>
              <stop offset="0" stopColor="#c9ced0" stopOpacity="0.55" />
              <stop offset="1" stopColor="#c9ced0" stopOpacity="0" />
            </radialGradient>
          </defs>
          <g className="scene-fog" fill={`url(#${fog})`}>
            <ellipse cx="180" cy="190" rx="520" ry="80" />
            <ellipse cx="860" cy="150" rx="560" ry="70" />
            <ellipse cx="1300" cy="205" rx="460" ry="75" />
          </g>
          <g className="scene-fog-far" fill={`url(#${fog})`}>
            <ellipse cx="480" cy="110" rx="600" ry="70" />
            <ellipse cx="1080" cy="215" rx="520" ry="60" />
          </g>
        </>
      )}
    </>
  );
}

const PLACED = {
  preserveAspectRatio: "xMidYMax slice",
  "aria-hidden": true,
  className: "absolute inset-0 h-full w-full",
} as const;

/** Only the rain, snow or fog, to lay over a painted view. */
export function SceneWeather({ weather, tall = false }: { weather: Weather; tall?: boolean }) {
  if (weather === "clear") return null;
  const top = tall ? TALL : 0;
  return (
    <svg viewBox={boxOf(tall)} {...PLACED}>
      <Falling weather={weather} top={top} />
    </svg>
  );
}

/** A drawn view of where and when the story is. */
export const SceneBackdrop = memo(function SceneBackdrop({
  place,
  light,
  weather,
  modern,
  tall = false,
}: Pick<Scene, "place" | "light" | "weather" | "modern"> & {
  /** For a whole screen instead of a band above the story. */
  tall?: boolean;
}) {
  // The same view can be on the page twice.
  const id = useId();
  const sky = under(weather, light);
  const inside = place === "indoors";
  const top = tall ? TALL : 0;
  // Windows and curtains reach up to here.
  const lintel = tall ? -170 : -10;
  return (
    <svg viewBox={boxOf(tall)} {...PLACED}>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={sky.top} />
          <stop offset="1" stopColor={sky.low} />
        </linearGradient>
        <linearGradient id={`${id}fade`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0.72" stopColor="var(--background)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--background)" />
        </linearGradient>
        <radialGradient id={`${id}lamp`}>
          <stop offset="0" stopColor="#f0b050" stopOpacity="0.55" />
          <stop offset="1" stopColor="#f0b050" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}panes`}>
          <path d={[470, 590, 710].map((x) => `M${x} ${lintel}h100V190h-100Z`).join("")} />
        </clipPath>
      </defs>

      {inside ? (
        <>
          <rect y={top} width={W} height={LOW - top} fill="#1d1511" />
          {tall && <path d={`M0 ${H - 10}h${W}v${LOW}H0Z`} fill="#130d0a" />}
          <g clipPath={`url(#${id}panes)`}>
            <View
              place={modern ? "city" : "town"}
              light={light}
              sky={sky}
              top={lintel}
              fill={`url(#${id}sky)`}
            />
            {weather !== "clear" && <Falling weather={weather} top={lintel} />}
          </g>
          <path
            d={`M458 ${lintel}v${196 - lintel}h364v${lintel - 196}M580 ${lintel}v${190 - lintel}M700 ${lintel}v${190 - lintel}M458 92h364${tall ? `M452 ${lintel}h376M458 -40h364` : ""}`}
            stroke="#3b2a1e"
            strokeWidth="12"
            fill="none"
          />
          <path d="M440 190h400v14h-400Z" fill="#4a3525" />
          <path
            d={`M390 ${lintel}h62c6 ${0.37 * (214 - lintel)} -4 ${0.7 * (214 - lintel)} -30 ${214 - lintel}h-46c14 ${-0.33 * (214 - lintel)} 18 ${-0.65 * (214 - lintel)} 14 ${lintel - 214}ZM890 ${lintel}h-62c-6 ${0.37 * (214 - lintel)} 4 ${0.7 * (214 - lintel)} 30 ${214 - lintel}h46c-14 ${-0.33 * (214 - lintel)} -18 ${-0.65 * (214 - lintel)} -14 ${lintel - 214}Z${tall ? `M370 ${lintel - 16}h540v14h-540Z` : ""}`}
            fill="#4a1f22"
          />
          {[...(tall ? [-140, -70] : []), 0].map((up) => (
            <g key={up} transform={`translate(0 ${up})`}>
              <path d={up ? "M60 96h210v8H60Z" : "M60 96h210v8H60ZM60 166h210v8H60Z"} fill="#3b2a1e" />
              <path
                d={`M72 96v-40h12v40ZM88 96v-48h16v48ZM108 96v-36h10v36ZM124 96v-44h14v44ZM196 96v-46h12v46ZM212 96v-38h16v38Z${up ? "" : "M80 166v-42h14v42ZM98 166v-36h10v36ZM170 166v-46h16v46ZM190 166v-38h12v38ZM206 166v-44h14v44Z"}`}
                fill="#5c4230"
              />
            </g>
          ))}
          <circle cx="1080" cy="120" r={tall ? 300 : 190} fill={`url(#${id}lamp)`} />
          <path
            d="M1052 96h56l16 38h-88ZM1076 134h8v52h-8ZM1056 186h48v8h-48ZM980 194h200v12H980Z"
            fill="#c8923a"
          />
        </>
      ) : (
        <>
          <View place={place} light={light} sky={sky} top={top} fill={`url(#${id}sky)`} />
          {weather !== "clear" && <Falling weather={weather} top={top} />}
        </>
      )}
      {!tall && <rect width={W} height={H} fill={`url(#${id}fade)`} />}
    </svg>
  );
});

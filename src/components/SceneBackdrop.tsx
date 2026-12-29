import { memo } from "react";
import type { Light, Place, Scene, Weather } from "@/lib/scene";

const W = 1280;
const H = 260;
const GROUND = 240;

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
  return {
    ...sky,
    top: grey[light][0],
    low: grey[light][1],
    orb: { ...sky.orb, r: 0 },
    windows: Math.max(0.5, sky.windows),
  };
}

function View({ place, sky }: { place: Exclude<Place, "indoors">; sky: Sky }) {
  const { far, near, lights, lines } = layersOf(place);
  return (
    <>
      <rect width={W} height={H} fill="url(#scene-sky)" />
      <circle cx={sky.orb.x} cy={sky.orb.y} r={sky.orb.r} fill={sky.orb.color} />
      <path d={far} fill={sky.far} />
      {lines && <path d={lines} stroke={sky.near} strokeWidth="2.5" fill="none" />}
      <path d={near} fill={sky.near} />
      <g fill="#f3c264" opacity={sky.windows}>
        {lights.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="7" height="11" />
        ))}
      </g>
    </>
  );
}

const drops = Array.from({ length: 80 }, (_, i) => [(i * 97) % (W + 10), (i * 53) % 220]);

function Falling({ weather }: { weather: Weather }) {
  return (
    <>
      {weather === "rain" && (
        <path
          d={drops.map(([x, y]) => `M${x} ${y}l-7 26`).join("")}
          stroke="#b7c5cf"
          strokeWidth="1.2"
          opacity="0.55"
        />
      )}
      {weather === "snow" && (
        <g fill="#f2f4f5" opacity="0.8">
          {drops.map(([x, y], i) => (
            <circle key={x} cx={x} cy={y} r={1.4 + (i % 3) * 0.7} />
          ))}
        </g>
      )}
      {weather === "fog" && (
        <path d={`M0 120h${W}v34H0ZM0 172h${W}v40H0Z`} fill="#c9ced0" opacity="0.25" />
      )}
    </>
  );
}

/** Only the rain, snow or fog, to lay over a painted view. */
export function SceneWeather({ weather }: { weather: Weather }) {
  if (weather === "clear") return null;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="absolute inset-0 h-full w-full"
    >
      <Falling weather={weather} />
    </svg>
  );
}

/** A drawn view of where and when the story is. */
export const SceneBackdrop = memo(function SceneBackdrop({
  place,
  light,
  weather,
  modern,
}: Pick<Scene, "place" | "light" | "weather" | "modern">) {
  const sky = under(weather, light);
  const inside = place === "indoors";
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="absolute inset-0 h-full w-full"
    >
      <defs>
        <linearGradient id="scene-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={sky.top} />
          <stop offset="1" stopColor={sky.low} />
        </linearGradient>
        <linearGradient id="scene-fade" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0.72" stopColor="var(--background)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--background)" />
        </linearGradient>
        <radialGradient id="scene-lamp">
          <stop offset="0" stopColor="#f0b050" stopOpacity="0.55" />
          <stop offset="1" stopColor="#f0b050" stopOpacity="0" />
        </radialGradient>
        <clipPath id="scene-panes">
          <path d="M470 -10h100v200h-100ZM590 -10h100v200h-100ZM710 -10h100v200h-100Z" />
        </clipPath>
      </defs>

      {inside ? (
        <>
          <rect width={W} height={H} fill="#1d1511" />
          <g clipPath="url(#scene-panes)">
            <View place={modern ? "city" : "town"} sky={sky} />
          </g>
          <path
            d="M458 -10v206h364v-206M580 -10v200M700 -10v200M458 92h364"
            stroke="#3b2a1e"
            strokeWidth="12"
            fill="none"
          />
          <path d="M440 190h400v14h-400Z" fill="#4a3525" />
          <path
            d="M390 -10h62c6 80 -4 150 -30 214h-46c14 -70 18 -140 14 -214ZM890 -10h-62c-6 80 4 150 30 214h46c-14 -70 -18 -140 -14 -214Z"
            fill="#4a1f22"
          />
          <path d="M60 96h210v8H60ZM60 166h210v8H60Z" fill="#3b2a1e" />
          <path
            d="M72 96v-40h12v40ZM88 96v-48h16v48ZM108 96v-36h10v36ZM124 96v-44h14v44ZM196 96v-46h12v46ZM212 96v-38h16v38ZM80 166v-42h14v42ZM98 166v-36h10v36ZM170 166v-46h16v46ZM190 166v-38h12v38ZM206 166v-44h14v44Z"
            fill="#5c4230"
          />
          <circle cx="1080" cy="120" r="190" fill="url(#scene-lamp)" />
          <path
            d="M1052 96h56l16 38h-88ZM1076 134h8v52h-8ZM1056 186h48v8h-48ZM980 194h200v12H980Z"
            fill="#c8923a"
          />
        </>
      ) : (
        <View place={place} sky={sky} />
      )}

      {weather !== "clear" && (
        <g clipPath={inside ? "url(#scene-panes)" : undefined}>
          <Falling weather={weather} />
        </g>
      )}
      <rect width={W} height={H} fill="url(#scene-fade)" />
    </svg>
  );
});

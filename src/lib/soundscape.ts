import type { Scene } from "./scene";

/** The layers of sound that a scene can have, each with how loud it is. */
export type Layer =
  | "rain"
  | "rainOnWindow"
  | "wind"
  | "waves"
  | "lapping"
  | "creaks"
  | "foghorn"
  | "traffic"
  | "voices"
  | "clinks"
  | "steps"
  | "bell"
  | "leaves"
  | "birds"
  | "crickets"
  | "fire"
  | "clock"
  | "pages"
  | "room"
  | "train"
  | "clubBeat"
  | "slowMusic"
  | "heartbeat"
  | "sheets";

export type Soundscape = Partial<Record<Layer, number>>;

const any = (words: string) => new RegExp(`\\b(?:${words})\\b`, "i");
const COMPANY = any(
  "tavern|inn|pub|bar|caf[eé]|coffee ?house|diner|deli|restaurant|club|casino|kroeg|herberg|hall|lobby|theatre|theater|party|ballroom|canteen",
);
const BOOKS = any(
  "study|library|office|archive|bookshop|school|university|bank|chancery|kantoor|bibliotheek|counting house|scriptorium",
);
const NIGHTLIFE = any(
  "strip ?clubs?|night ?clubs?|nachtclub|disco|discotheque|discotheek|dance floor|go-go bar|lap dance|peep ?show|cabaret|burlesque|brothel|bordello|bordeel",
);
/** Clubs of another kind. */
const QUIET_CLUB = any(
  "(?:golf|tennis|country|book|chess|yacht|rowing|sports?|football|gentlem[ae]n['’]?s|social|bridge) club",
);
const TRAIN = any("train|carriage|railway car|compartment|tram|subway|metro|trein");
const SHIP = any("ships?|boat|deck|cabin|aboard|schip");

type Heard = Pick<Scene, "where" | "place" | "light" | "weather" | "modern" | "intimate">;

/** What can be heard where the story is, and in a love scene mostly the music. */
export function soundscapeOf(scene: Heard): Soundscape {
  const s = soundsOfPlace(scene);
  if (!scene.intimate) return s;
  for (const layer of Object.keys(s) as Layer[]) s[layer]! *= 0.3;
  delete s.clock;
  delete s.pages;
  s.slowMusic = 0.8;
  s.heartbeat = 0.5;
  if (scene.place === "indoors") s.sheets = 0.5;
  return s;
}

function soundsOfPlace(scene: Heard): Soundscape {
  const { where, place, light, weather, modern } = scene;
  const dark = light === "night" || light === "evening";
  const wet = weather === "rain";
  const s: Soundscape = {};

  if (TRAIN.test(where) && !/station/i.test(where)) {
    s.train = 0.8;
    if (wet) s.rainOnWindow = 0.6;
    return s;
  }
  if (place === "indoors") {
    s.room = 0.35;
    if (NIGHTLIFE.test(where) || (modern && /\bclub\b/i.test(where) && !QUIET_CLUB.test(where))) {
      // Electronic music needs a modern club; before that a slow band plays.
      s[modern ? "clubBeat" : "slowMusic"] = modern ? 0.8 : 0.6;
      s.voices = 0.45;
      s.clinks = 0.4;
      return s;
    }
    if (COMPANY.test(where)) {
      s.voices = 0.55;
      s.clinks = 0.45;
      if (!modern) s.fire = 0.5;
    } else {
      s.clock = 0.4;
      if (!modern) s.fire = 0.75;
      if (BOOKS.test(where)) s.pages = 0.6;
      if (modern) s.traffic = 0.18;
    }
    if (wet) s.rainOnWindow = 0.9;
    if (weather === "snow") s.wind = 0.3;
    return s;
  }

  if (wet) s.rain = 0.85;
  if (weather === "snow") s.wind = 0.6;
  switch (place) {
    case "harbour":
      s.lapping = 0.8;
      s.creaks = 0.5;
      s.wind = Math.max(s.wind ?? 0, 0.2);
      s.foghorn = weather === "fog" ? 0.6 : dark ? 0.3 : 0.15;
      break;
    case "sea":
      s.waves = 0.9;
      s.wind = Math.max(s.wind ?? 0, 0.3);
      if (SHIP.test(where)) s.creaks = 0.6;
      if (weather === "fog") s.foghorn = 0.5;
      break;
    case "city":
      s.traffic = dark ? 0.45 : 0.65;
      s.voices = dark ? 0.1 : 0.22;
      s.steps = 0.3;
      break;
    case "town":
      s.voices = dark ? 0.12 : 0.35;
      s.steps = 0.45;
      s.bell = 0.35;
      s.wind = Math.max(s.wind ?? 0, 0.12);
      break;
    case "country":
    case "forest":
      s.leaves = place === "forest" ? 0.7 : 0.4;
      if (weather === "clear" || weather === "fog") s[dark ? "crickets" : "birds"] = dark ? 0.35 : 0.5;
      break;
    case "mountains":
      s.wind = 0.7;
      break;
    case "desert":
      s.wind = 0.5;
      if (dark) s.crickets = 0.2;
      break;
  }
  return s;
}

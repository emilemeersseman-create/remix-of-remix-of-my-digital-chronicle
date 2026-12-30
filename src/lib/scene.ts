import { PRESENT_DAY } from "./ready-made";
import { stripLedger } from "./speech";
import { splitSuggestions } from "./suggestions";
import type { Campaign, ChatMessage } from "./types";

export type Light = "morning" | "day" | "evening" | "night";
export type Weather = "clear" | "rain" | "snow" | "fog";
export type Place =
  "town" | "city" | "harbour" | "sea" | "country" | "forest" | "mountains" | "desert" | "indoors";

/** What the backdrop above the story shows. */
export interface Scene {
  where: string;
  when: string;
  place: Place;
  light: Light;
  /** From about 1950 on. */
  modern: boolean;
  weather: Weather;
  /** A love scene is going on. */
  intimate?: boolean;
}

const any = (words: string) => new RegExp(`\\b(?:${words})\\b`, "i");

const OUTSIDE = any(
  "outside|streets?|squares?|markets?|alleys?|lanes?|avenue|boulevard|courtyard|gardens?|parks?|bridge|rooftops?|sidewalk|pavement",
);
const INDOORS = any(
  "inside|indoors|\\w*rooms?|kitchen|offices?|parlou?r|study|library|tavern|inn|pub|bar|caf[eé]|diner|restaurant|shop|store|bakery|pharmacy|clinic|hospital|house|home|apartment|flat|cottage|cabin|villa|mansion|manor|palace|castle|hall|lobby|hotel|church|chapel|cathedral|temple|school|university|theatre|theater|bank|factory|mill|workshop|warehouse|stables?|cellars?|basement|attic|prison|cell|court|station|train|carriage|car|taxi|bus|elevator|corridor|gym|(?:strip ?|night)?clubs?|nachtclub|cabaret|brothel|bordello|bordeel|disco|discotheque|discotheek|casino|laundromat|laundry",
);
// The first that fits wins.
const PLACES: [Place, RegExp][] = [
  [
    "harbour",
    any("harbou?rs?|ports?|docks?|docklands|quays?|quayside|wharf|wharves|piers?|marina|shipyard"),
  ],
  ["sea", any("sea|ocean|at sea|aboard|deck|ships?|boat|beach|shore|coast|islands?")],
  ["mountains", any("mountains?|alps|alpine|peaks?|mountain pass|summit|ravine|glacier")],
  ["forest", any("forests?|woods?|woodland|jungle|grove|taiga")],
  ["desert", any("deserts?|dunes?|oasis|sahara|savannah?|steppe")],
  [
    "country",
    any(
      "farms?|farmyard|farmland|fields?|countryside|meadows?|pastures?|villages?|hamlet|vineyards?|orchards?|plantation|estate|country road|moors?|prairie|river ?bank",
    ),
  ],
];

/** The kind of place, from the first part of a location that says so. */
export function readPlace(location: string, modern: boolean): Place {
  const town: Place = modern ? "city" : "town";
  for (const part of location.split(/[,;.(–—]| - /)) {
    if (!part.trim()) continue;
    const kind = PLACES.find(([, words]) => words.test(part))?.[0];
    if (INDOORS.test(part) && !OUTSIDE.test(part)) return "indoors";
    if (kind) return kind;
    if (OUTSIDE.test(part)) return town;
  }
  return town;
}

const LIGHTS: [Light, RegExp][] = [
  ["night", any("midnight|night|nighttime|nightfall|small hours|after dark")],
  ["evening", any("evening|dusk|sunset|sundown|twilight")],
  ["morning", any("dawn|daybreak|sunrise|morning|early hours|breakfast")],
  ["day", any("noon|midday|afternoon|day|daytime|lunch")],
];

const atHour = (hour: number): Light =>
  hour < 5 || hour >= 21 ? "night" : hour < 11 ? "morning" : hour < 18 ? "day" : "evening";

/** The time of day named in a short text such as "Tuesday, 9:40 PM", or undefined. */
export function readLight(when: string): Light | undefined {
  const clock =
    /(?<![\d.:/-])(\d{1,2})[:.](\d{2})(?![\d.:/-])\s*([ap])?/i.exec(when) ??
    /(?<![\d.:/-])(\d{1,2})()\s*([ap])\.?m\b/i.exec(when);
  if (clock && Number(clock[1]) < 24 && Number(clock[2] || 0) < 60) {
    let hour = Number(clock[1]);
    const half = clock[3]?.toLowerCase();
    if (half === "p" && hour < 12) hour += 12;
    if (half === "a" && hour === 12) hour = 0;
    // "9:40 at night" without am or pm.
    if (!half && hour < 12 && hour >= 5 && (LIGHTS[0][1].test(when) || LIGHTS[1][1].test(when)))
      hour += 12;
    return atHour(hour);
  }
  return LIGHTS.find(([, words]) => words.test(when))?.[0];
}

const WEATHER: [Weather, RegExp][] = [
  ["rain", any("rain|rains|raining|rainy|drizzle|downpour|thunderstorm|sleet")],
  ["snow", any("snow|snows|snowing|snowfall|blizzard")],
  ["fog", any("fog|foggy|mist|misty")],
];

/** Whichever weather is named last. */
function readWeather(story: string): Weather | undefined {
  let found: Weather | undefined;
  let last = -1;
  for (const [weather, words] of WEATHER)
    for (const m of story.matchAll(new RegExp(words.source, "gi")))
      if (m.index > last) {
        last = m.index;
        found = weather;
      }
  return found;
}

function isModern(...texts: string[]): boolean {
  for (const text of texts) {
    if (
      any("present[- ]day|modern|today|contemporary|nowadays|future|futuristic|cyberpunk").test(
        text,
      )
    )
      return true;
    if (/\b(?:BCE?|century|medieval|victorian|ancient|renaissance|roman)\b/i.test(text))
      return false;
    const year = /(?<!\d)([1-9]\d{2,3})(?!\d)/.exec(text)?.[1];
    if (year) return Number(year) >= 1950;
  }
  return PRESENT_DAY;
}

/** A line of the status list under a reply, such as "- **Location**: ...". */
function fromLedger(reply: string, label: string): string {
  const line = new RegExp(
    `\\*\\*${label}\\*\\*\\s*:\\s*([^\\n]+?)(?=\\s*(?:-\\s*)?\\*\\*|\\n|$)`,
  ).exec(reply)?.[1];
  return line?.replace(/[*_]/g, "").trim() ?? "";
}

/** The scene as it is now. Read from what the AI already wrote, so it never costs an AI call. */
export function sceneOf({
  setup,
  world,
  messages,
}: Pick<Campaign, "setup" | "world" | "messages">): Scene {
  const replies = messages
    .filter((m) => m.role === "assistant")
    .slice(-3)
    .map((m) => m.content);
  // Replies in a conversation leave the ledger out while nothing in it changes, so look back to where it began.
  const told = messages.filter((m) => m.role === "assistant").reverse();
  const began = told.findIndex((m) => m.pace !== "talk");
  const latest = began === -1 ? told : told.slice(0, began + 1);
  const newest = (read: (m: ChatMessage) => string | undefined) => latest.map(read).find(Boolean);
  const stories = replies.map((r) => stripLedger(splitSuggestions(r).story)).reverse();

  const where = newest((m) => fromLedger(m.content, "Location") || m.place) || world.location || setup.setting;
  const clock = newest((m) => fromLedger(m.content, "Time")) ?? "";
  const date = world.currentDate || setup.era;
  const when =
    !clock || !date
      ? clock || date
      : date.toLowerCase().includes(clock.toLowerCase())
        ? date
        : clock.toLowerCase().includes(date.toLowerCase())
          ? clock
          : `${clock}, ${date}`;

  const firstOf = <T>(read: (story: string) => T | undefined): T | undefined => {
    for (const story of stories) {
      const found = read(story);
      if (found) return found;
    }
    return undefined;
  };
  const modern = isModern(world.currentDate, setup.era);
  return {
    where,
    when,
    modern,
    place: readPlace(where, modern),
    light: readLight(clock) ?? readLight(date) ?? firstOf(lightInStory) ?? "day",
    weather: firstOf(readWeather) ?? "clear",
    intimate: isIntimate(stories[0] ?? ""),
  };
}

const LOVE =
  /\b(kiss(?:es|ed|ing)?|caress\w*|embrac\w*|naked|undress\w*|unbutton\w*|unzip\w*|bed|sheets|mak(?:e|es|ing) love|made love|sex|moan\w*|arous\w*|desire|seduc\w*|straddl\w*|bare skin|lips|thighs?|kus(?:t|te|ten|sen)?|zoen\w*|streel\w*|omhels\w*|naakte?|uitgekleed|lakens|vrijen|vrijt|seks|kreun\w*|verlangen|verlei\w*|lippen|dijen)\b/gi;
const NOT_LOVE =
  /\b(rap(?:e|ed|ist)|assault\w*|forc(?:es|ed) (?:him|her|them|you)|scream\w*|corpse|wound\w*|blood\w*|child(?:ren)?|bo(?:y|ys)|girls?|teen\w*|verkracht\w*|aanrand\w*|schreeuw\w*|lijk|gewond\w*|bloed\w*|kind(?:eren)?|jongens?|meisjes?)\b/i;

/** One such word says little; three different ones in a reply do. */
function isIntimate(story: string): boolean {
  if (NOT_LOVE.test(story)) return false;
  return new Set((story.match(LOVE) ?? []).map((w) => w.toLowerCase().slice(0, 4))).size >= 3;
}

/** Greetings and habits don't tell the time, so in the story only clear phrases count. */
function lightInStory(story: string): Light | undefined {
  const phrase =
    /\b(?:the|this|early|late|by|at|before|after|past)\s+(dawn|daybreak|sunrise|morning|noon|midday|afternoon|evening|dusk|sunset|twilight|nightfall|night|midnight)\b/i.exec(
      story,
    );
  return phrase ? readLight(phrase[1]) : undefined;
}

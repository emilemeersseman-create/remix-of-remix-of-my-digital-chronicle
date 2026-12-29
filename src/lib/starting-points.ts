import { browserDb } from "./browser-db";
import { readForm, type CampaignForm } from "./new-campaign";

/** A form the player saved to start from again. */
export interface StartingPoint {
  id: string;
  name: string;
  form: CampaignForm;
}

const POINTS = "startingPoints";
const RULES = "houseRules";
const DRAFT = "newCampaign";

async function read(key: string): Promise<unknown> {
  try {
    return await browserDb.get("settings", key);
  } catch (e) {
    console.error(`${key} could not be read:`, e);
    return undefined;
  }
}

/** What goes to the backup folder besides the campaigns. */
export interface Kept {
  points: StartingPoint[];
  rules: string[];
}

function readKept(points: unknown, rules: unknown): Kept {
  return {
    points: (Array.isArray(points) ? points : [])
      .filter((p) => p && typeof p.id === "string" && typeof p.name === "string")
      .map((p) => ({ id: p.id, name: p.name, form: readForm(p.form) })),
    rules: Array.isArray(rules) ? rules.filter((r): r is string => typeof r === "string" && !!r.trim()) : [],
  };
}

/** The house rules and starting points in a backup file. */
export function keptFromFile(text: string): Kept {
  const file = JSON.parse(text) as Partial<Kept> | null;
  return readKept(file?.points, file?.rules);
}

/** What `from` has that is not in `here` yet. */
export function missingFrom(here: Kept, from: Kept): Kept {
  const ids = new Set(here.points.map((p) => p.id));
  return {
    points: from.points.filter((p) => !ids.has(p.id)),
    rules: from.rules.filter((r) => !here.rules.includes(r)),
  };
}

export const isEmpty = (k: Kept): boolean => k.points.length + k.rules.length === 0;

let changed: (() => void) | undefined;
async function put(key: string, value: unknown) {
  await browserDb.put("settings", key, value);
  changed?.();
}

/** What the "new campaign" page keeps in this browser. */
export const startingPoints = {
  async load(): Promise<Kept & { draft?: CampaignForm }> {
    const [points, rules, draft] = await Promise.all([read(POINTS), read(RULES), read(DRAFT)]);
    return {
      ...readKept(points, rules),
      draft: draft ? readForm(draft) : undefined,
    };
  },
  savePoints: (points: StartingPoint[]) => put(POINTS, points),
  saveRules: (rules: string[]) => put(RULES, rules),
  /** Add what came from a backup. Nothing here is replaced. Returns what was new. */
  async add(from: Kept): Promise<Kept> {
    const here = await startingPoints.load();
    const extra = missingFrom(here, from);
    if (extra.points.length) await put(POINTS, [...here.points, ...extra.points]);
    if (extra.rules.length) await put(RULES, [...here.rules, ...extra.rules]);
    return extra;
  },
  /** Called whenever the house rules or starting points were saved. */
  onChange(listener: () => void) {
    changed = listener;
  },
  /** The unfinished form, so leaving the page does not lose it. */
  saveDraft: (form: CampaignForm) => browserDb.put("settings", DRAFT, form),
  clearDraft: () => browserDb.remove("settings", DRAFT),
};

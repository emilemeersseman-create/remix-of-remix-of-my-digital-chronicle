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

/** What the "new campaign" page keeps in this browser. */
export const startingPoints = {
  async load(): Promise<{ points: StartingPoint[]; rules: string[]; draft?: CampaignForm }> {
    const [points, rules, draft] = await Promise.all([read(POINTS), read(RULES), read(DRAFT)]);
    return {
      points: (Array.isArray(points) ? (points as StartingPoint[]) : []).map((p) => ({ ...p, form: readForm(p.form) })),
      rules: Array.isArray(rules) ? rules.filter((r): r is string => typeof r === "string") : [],
      draft: draft ? readForm(draft) : undefined,
    };
  },
  savePoints: (points: StartingPoint[]) => browserDb.put("settings", POINTS, points),
  saveRules: (rules: string[]) => browserDb.put("settings", RULES, rules),
  /** The unfinished form, so leaving the page does not lose it. */
  saveDraft: (form: CampaignForm) => browserDb.put("settings", DRAFT, form),
  clearDraft: () => browserDb.remove("settings", DRAFT),
};

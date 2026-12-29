import type { Campaign, WorldState } from "./types";
import { emptyWorld } from "./types";
import { RECENT } from "./undo";
import { readCharacters } from "./characters";
import { readLeverage, readMatters } from "./dealings";
import { createSaves } from "./saves";
import type { NewCampaign } from "./new-campaign";

const KEY = "chronicle.campaigns.v1";
const BACKUP = "chronicle.campaigns.backup.v1";
const ARCHIVE = "chronicle.campaigns.archive.v1";
const DELETED = "chronicle.campaigns.deleted.v1";

/** A saved record made safe to use, also one from before some of its lists existed. */
function readWorld(saved?: WorldState): WorldState {
  const world = { ...emptyWorld(), ...(saved ?? {}) };
  return {
    ...world,
    incomeStreams: Array.isArray(world.incomeStreams) ? world.incomeStreams : [],
    expenses: Array.isArray(world.expenses) ? world.expenses : [],
    assets: Array.isArray(world.assets) ? world.assets : [],
    liabilities: Array.isArray(world.liabilities) ? world.liabilities : [],
    characters: readCharacters(world.characters),
    matters: readMatters(world.matters),
    leverage: readLeverage(world.leverage),
    relationships: Array.isArray(world.relationships) ? world.relationships : [],
    keyFacts: Array.isArray(world.keyFacts) ? world.keyFacts : [],
    chronicle: Array.isArray(world.chronicle) ? world.chronicle : [],
    generations: Array.isArray(world.generations) ? world.generations : [],
  };
}

export function normalize(c: Campaign): Campaign {
  const setup = {
    ...c.setup,
    persona: c.setup?.persona ?? c.title ?? "Unknown chronicler",
    era: c.setup?.era ?? "Unknown era",
    setting: c.setup?.setting ?? "",
    tone: c.setup?.tone ?? "Grand and historically rich.",
    pace: c.setup?.pace ?? "grounded",
  };
  return {
    ...c,
    id: c.id || crypto.randomUUID(),
    title: c.title || setup.persona.slice(0, 40) || "Untitled Chronicle",
    setup,
    createdAt: c.createdAt || Date.now(),
    updatedAt: c.updatedAt || c.createdAt || Date.now(),
    messages: Array.isArray(c.messages) ? c.messages : [],
    summary: c.summary ?? "",
    summarizedThrough: typeof c.summarizedThrough === "number" ? c.summarizedThrough : -1,
    world: readWorld(c.world),
    checkpoints: c.checkpoints?.map((k) => ({ ...k, world: readWorld(k.world) })),
  };
}

function parse(raw: string | null): Campaign[] {
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  return (Array.isArray(parsed) ? parsed : [parsed])
    .filter(Boolean)
    .map((c) => normalize(c as Campaign));
}

function readDeleted(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(DELETED) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function mergeCampaigns(list: Campaign[]): Campaign[] {
  const byId = new Map<string, Campaign>();
  for (const campaign of list.map(normalize)) {
    const existing = byId.get(campaign.id);
    const existingScore = (existing?.messages.length ?? -1) * 1_000_000 + (existing?.updatedAt ?? 0);
    const campaignScore = campaign.messages.length * 1_000_000 + campaign.updatedAt;
    if (!existing || campaignScore >= existingScore) byId.set(campaign.id, campaign);
  }
  return [...byId.values()];
}

/** Campaigns as they were saved before, in up to three copies. */
function readOld(): Campaign[] {
  const deleted = new Set(readDeleted());
  const campaigns: Campaign[] = [];
  const errors: unknown[] = [];
  for (const key of [KEY, BACKUP, ARCHIVE]) {
    try {
      campaigns.push(...parse(localStorage.getItem(key)));
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length > 0) console.warn("Some campaign storage could not be read.", errors);
  return mergeCampaigns(campaigns).filter((c) => !deleted.has(c.id));
}

const saves = createSaves(
  {
    read: readOld,
    // This small storage has no room for the older records.
    write: (list) =>
      localStorage.setItem(
        KEY,
        JSON.stringify(list.map((c) => ({ ...c, checkpoints: c.checkpoints?.slice(-RECENT), portraits: undefined, places: undefined, narrator: c.narrator && { ...c.narrator, image: undefined } }))),
      ),
    spareKeys: [BACKUP, ARCHIVE],
  },
  normalize,
  campaignFile,
  (text) => {
    const c = JSON.parse(text) as Partial<Campaign> | null;
    return c && typeof c.id === "string" && c.setup && Array.isArray(c.messages) ? normalize(c as Campaign) : null;
  },
);

/** A campaign as a file. Earlier records are only for undo, so the file goes without them. */
export function campaignFile(c: Campaign): string {
  return JSON.stringify({ ...c, checkpoints: undefined }, null, 2);
}

export const storage = {
  ...saves,
  create(start: NewCampaign): Campaign {
    const c = saves.save({
      id: crypto.randomUUID(),
      ...start,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      summary: "",
      summarizedThrough: -1,
    });
    saves.setActive(c.id);
    return c;
  },
};

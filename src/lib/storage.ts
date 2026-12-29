import type { Campaign } from "./types";
import { emptyWorld } from "./types";
import { readCharacters } from "./characters";

const KEY = "chronicle.campaigns.v1";
const ACTIVE = "chronicle.activeId.v1";
const BACKUP = "chronicle.campaigns.backup.v1";
const ARCHIVE = "chronicle.campaigns.archive.v1";
const DELETED = "chronicle.campaigns.deleted.v1";

function normalize(c: Campaign): Campaign {
  const setup = {
    persona: c.setup?.persona ?? c.title ?? "Unknown chronicler",
    era: c.setup?.era ?? "Unknown era",
    setting: c.setup?.setting ?? "",
    tone: c.setup?.tone ?? "Grand and historically rich.",
    pace: c.setup?.pace ?? "grounded",
  };
  const world = { ...emptyWorld(), ...(c.world ?? {}) };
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
    world: {
      ...world,
      incomeStreams: Array.isArray(world.incomeStreams) ? world.incomeStreams : [],
      expenses: Array.isArray(world.expenses) ? world.expenses : [],
      assets: Array.isArray(world.assets) ? world.assets : [],
      liabilities: Array.isArray(world.liabilities) ? world.liabilities : [],
      characters: readCharacters(world.characters),
      relationships: Array.isArray(world.relationships) ? world.relationships : [],
      keyFacts: Array.isArray(world.keyFacts) ? world.keyFacts : [],
      chronicle: Array.isArray(world.chronicle) ? world.chronicle : [],
      generations: Array.isArray(world.generations) ? world.generations : [],
    },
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

function writeDeleted(ids: string[]) {
  localStorage.setItem(DELETED, JSON.stringify([...new Set(ids)]));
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

function read(): Campaign[] {
  if (typeof window === "undefined") return [];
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

function write(list: Campaign[]) {
  const normalized = mergeCampaigns(list);
  const serialized = JSON.stringify(normalized);
  try {
    localStorage.setItem(KEY, serialized);
    localStorage.setItem(BACKUP, serialized);
    if (normalized.length > 0) {
      const archive = mergeCampaigns([...parse(localStorage.getItem(ARCHIVE)), ...normalized]);
      localStorage.setItem(ARCHIVE, JSON.stringify(archive));
    }
  } catch (error) {
    console.error("Could not save campaign storage.", error);
  }
}

export const storage = {
  list(): Campaign[] {
    return read().sort((a, b) => b.updatedAt - a.updatedAt);
  },
  get(id: string): Campaign | undefined {
    return read().find((c) => c.id === id);
  },
  save(c: Campaign) {
    writeDeleted(readDeleted().filter((id) => id !== c.id));
    const list = read();
    const i = list.findIndex((x) => x.id === c.id);
    c.updatedAt = Date.now();
    if (i >= 0) list[i] = c;
    else list.push(c);
    write(list);
  },
  remove(id: string) {
    writeDeleted([...readDeleted(), id]);
    write(read().filter((c) => c.id !== id));
    if (this.activeId() === id) this.setActive(null);
  },
  activeId(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(ACTIVE);
  },
  setActive(id: string | null) {
    if (id) localStorage.setItem(ACTIVE, id);
    else localStorage.removeItem(ACTIVE);
  },
  create(setup: Campaign["setup"], title: string): Campaign {
    const c: Campaign = {
      id: crypto.randomUUID(),
      title,
      setup,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      summary: "",
      summarizedThrough: -1,
      world: emptyWorld(),
    };
    this.save(c);
    this.setActive(c.id);
    return c;
  },
};

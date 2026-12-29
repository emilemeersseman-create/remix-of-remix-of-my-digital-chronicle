import { mergeCharacters, namedCard, type CharacterUpdate } from "./characters";
import { nextId } from "./dealings";
import {
  emptyWorld,
  pictureKey,
  type Campaign,
  type LedgerEntry,
  type Leverage,
  type Pace,
  type Picture,
  type Ruling,
  type WorldState,
} from "./types";

export interface PersonForm {
  id: string;
  name: string;
  /** Who they are, also to the player. */
  who: string;
  look: string;
  /** Temperament and values. Missing in forms saved before this box existed. */
  nature?: string;
  /** How they feel about the player, and what the two went through. */
  bond: string;
  /** At the player's side from the first scene on. */
  along: boolean;
}

export interface SecretForm {
  id: string;
  kind: Leverage["kind"];
  person: string;
  what: string;
  /** Names, separated by commas. */
  knownBy: string;
}

export interface MatterForm {
  id: string;
  what: string;
  who: string;
  due: string;
}

/** Everything on the "new campaign" page. Every box may stay empty. */
export interface CampaignForm {
  /** The one sentence the AI can fill in the rest from. */
  idea: string;
  title: string;
  persona: string;
  era: string;
  setting: string;
  tone: string;
  pace: Pace;
  money: string;
  /** One per line, as "a horse" or "a horse: 20 pounds". The same goes for debts. */
  belongings: string;
  debts: string;
  people: PersonForm[];
  secrets: SecretForm[];
  matters: MatterForm[];
  /** House rules that apply to this campaign. */
  rules: string[];
  scene: SceneKind;
  /** The player's own words about the first scene. */
  sceneText: string;
  /** Pictures by the box they were added to, such as "persona" or "person:<id>". */
  pictures: Record<string, Picture[]>;
  /** The earlier campaign whose world this one continues in. */
  from?: { id: string; playAs: string; oldName: string };
}

export type SceneKind = "any" | "quiet" | "trouble" | "meeting" | "own";

export const SCENES: { id: SceneKind; label: string; blurb: string; ask: string }[] = [
  { id: "any", label: "Surprise me", blurb: "The Chronicler picks a fitting start.", ask: "" },
  {
    id: "quiet",
    label: "A quiet morning",
    blurb: "An ordinary day, before anything happens.",
    ask: "It opens on a quiet, ordinary morning that shows my daily life. Nothing dramatic has happened yet; at most something small hints at what is coming.",
  },
  {
    id: "trouble",
    label: "In the middle of trouble",
    blurb: "Things are already going wrong.",
    ask: "It opens in the middle of trouble that is already happening to me. I must react at once; how it came to this shows along the way.",
  },
  {
    id: "meeting",
    label: "An important meeting",
    blurb: "Someone who can change your life is waiting.",
    ask: "It opens as I arrive at an important meeting with someone who can change my life. Make clear what is at stake for both of us.",
  },
  { id: "own", label: "My own", blurb: "Describe it yourself.", ask: "" },
];

export const emptyForm = (): CampaignForm => ({
  idea: "",
  title: "",
  persona: "",
  era: "",
  setting: "",
  tone: "",
  pace: "grounded",
  money: "",
  belongings: "",
  debts: "",
  people: [],
  secrets: [],
  matters: [],
  rules: [],
  scene: "any",
  sceneText: "",
  pictures: {},
});

export const newPerson = (): PersonForm => ({ id: crypto.randomUUID(), name: "", who: "", look: "", nature: "", bond: "", along: false });
export const newSecret = (): SecretForm => ({ id: crypto.randomUUID(), kind: "secret", person: "", what: "", knownBy: "" });
export const newMatter = (): MatterForm => ({ id: crypto.randomUUID(), what: "", who: "", due: "" });

const TEXTS = ["title", "persona", "era", "setting", "tone", "money", "belongings", "debts", "sceneText"] as const;
const LISTS = ["people", "secrets", "matters"] as const;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** A form from storage, made safe to use, also one from before a box existed. */
export function readForm(saved: unknown): CampaignForm {
  if (!isObject(saved)) return emptyForm();
  const form = { ...emptyForm(), ...(saved as Partial<CampaignForm>) };
  for (const key of LISTS) if (!Array.isArray(form[key])) form[key] = [];
  if (!Array.isArray(form.rules)) form.rules = [];
  if (!isObject(form.pictures)) form.pictures = {};
  return form;
}

/** What the AI made of the one sentence. */
export type Draft = Partial<Pick<CampaignForm, (typeof TEXTS)[number] | (typeof LISTS)[number]>>;

/** Read the AI's version of the form, skipping anything malformed. */
export function readDraft(raw: unknown): Draft {
  if (!isObject(raw)) return {};
  const draft: Draft = {};
  for (const key of TEXTS) {
    const value = Array.isArray(raw[key]) ? raw[key].map(text).filter(Boolean).join("\n") : text(raw[key]);
    if (value) draft[key] = value;
  }
  const rows = (key: string) => (Array.isArray(raw[key]) ? raw[key] : []).filter(isObject);
  const people = rows("people").map((r) => ({
    ...newPerson(),
    name: text(r.name),
    who: text(r.who),
    look: text(r.look),
    nature: text(r.nature),
    bond: text(r.bond),
    along: r.along === true,
  }));
  const secrets = rows("secrets").map((r): SecretForm => ({
    ...newSecret(),
    kind: r.kind === "own" || r.kind === "favour" ? r.kind : "secret",
    person: text(r.person),
    what: text(r.what),
    knownBy: Array.isArray(r.knownBy) ? r.knownBy.map(text).filter(Boolean).join(", ") : text(r.knownBy),
  }));
  const matters = rows("matters").map((r) => ({ ...newMatter(), what: text(r.what), who: text(r.who), due: text(r.due) }));
  if (people.some((p) => p.name || p.who)) draft.people = people.filter((p) => p.name || p.who);
  if (secrets.some((s) => s.what)) draft.secrets = secrets.filter((s) => s.what);
  if (matters.some((m) => m.what)) draft.matters = matters.filter((m) => m.what);
  return draft;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What the player filled in, without what an earlier draft wrote and the player left as it was. */
export function ownWords(form: CampaignForm, last: Draft = {}): Draft {
  const own: Draft = {};
  for (const key of TEXTS) if (form[key].trim() && form[key] !== last[key]) own[key] = form[key];
  for (const key of LISTS)
    if (form[key].length && !same(form[key], last[key])) Object.assign(own, { [key]: form[key] });
  return own;
}

/** Put a draft in the form. Whatever the player wrote or changed stays. */
export function withDraft(form: CampaignForm, draft: Draft, last: Draft = {}): CampaignForm {
  const next = { ...form, ...draft, ...ownWords(form, last) };
  if (next.sceneText && !form.sceneText && form.scene === "any") next.scene = "own";
  return next;
}

function lines(value: string, none: string): LedgerEntry[] {
  return value
    .split(/\n/)
    .map((l) => l.replace(/^\s*[-*•]\s*/, "").trim())
    .filter(Boolean)
    .map((line) => {
      const parts = /^(.+?):\s+(.+)$/.exec(line);
      return parts ? { label: parts[1], value: parts[2] } : { label: line, value: none };
    });
}

/** What someone without a name is called until the story names them. */
const personName = (p: PersonForm) => p.name.trim() || p.who.trim().slice(0, 60) || "Unnamed companion";
const isFilled = (form: CampaignForm, p: PersonForm) =>
  !!(p.name.trim() || p.who.trim() || p.look.trim() || p.nature?.trim() || p.bond.trim() || p.along || form.pictures[`person:${p.id}`]?.length);

/** The record a new campaign starts with, on top of the world it continues in. */
export function startingWorld(form: CampaignForm, base: WorldState = emptyWorld()): WorldState {
  const updates = form.people
    .filter((p) => isFilled(form, p))
    .map((p): CharacterUpdate => ({
      name: personName(p),
      who: p.who.trim(),
      look: p.look.trim(),
      nature: p.nature?.trim(),
      standing: p.bond.trim(),
      ...(p.along && { lastSeen: "at the player's side when the story starts" }),
    }));
  const characters = mergeCharacters(base.characters, updates);
  const card = (name: string) => namedCard(characters, name)?.name ?? name.trim();

  const matters = [...base.matters];
  for (const m of form.matters)
    if (m.what.trim())
      matters.push({ id: nextId(matters, "m"), what: m.what.trim(), who: m.who.trim() && card(m.who), due: m.due.trim() });

  const leverage = [...base.leverage];
  for (const s of form.secrets)
    if (s.what.trim())
      leverage.push({
        id: nextId(leverage, "s"),
        kind: s.kind,
        person: s.kind === "own" ? "" : s.person.trim() ? card(s.person) : "someone",
        what: s.what.trim(),
        knownBy: s.kind === "favour" ? [] : s.knownBy.split(/[,;\n]/).map((n) => n.trim()).filter(Boolean).map(card),
      });

  return {
    ...base,
    characters,
    matters,
    leverage,
    netWorth: form.money.trim() || base.netWorth,
    assets: [...base.assets, ...lines(form.belongings, "owned")],
    liabilities: [...base.liabilities, ...lines(form.debts, "owed")],
  };
}

const ABOUT: Record<string, string> = {
  idea: "the idea for this campaign",
  title: "the campaign as a whole",
  persona: "the player's character",
  era: "the time it is set in",
  setting: "the setting",
  tone: "the mood",
  money: "the player's money",
  belongings: "the player's belongings",
  debts: "the player's debts",
  rules: "a house rule",
  sceneText: "the first scene",
};

/** The pictures of the form, each with what it is about. Those of removed people and secrets are left out. */
export function setupPictures(form: CampaignForm, world: WorldState): Picture[] {
  const boxes = Object.keys(ABOUT).flatMap((box) => (form.pictures[box] ?? []).map((p) => ({ ...p, about: ABOUT[box] })));
  const people = form.people.flatMap((person) => {
    const name = namedCard(world.characters, personName(person))?.name ?? personName(person);
    return (form.pictures[`person:${person.id}`] ?? []).map((p): Picture => ({
      ...p,
      about: name,
      target: { list: "characters", key: name },
    }));
  });
  // Entries of the form are added in order, so they are the last ones of each list.
  const matters = form.matters.filter((m) => m.what.trim());
  const secrets = form.secrets.filter((s) => s.what.trim());
  const entries = [
    ...matters.flatMap((m, i) =>
      (form.pictures[`matter:${m.id}`] ?? []).map((p): Picture => ({
        ...p,
        about: `an open matter: ${m.what}`,
        target: { list: "matters", key: world.matters[world.matters.length - matters.length + i].id },
      })),
    ),
    ...secrets.flatMap((s, i) =>
      (form.pictures[`secret:${s.id}`] ?? []).map((p): Picture => ({
        ...p,
        about: "one of the player's secrets or favours, not to be given away",
        target: { list: "leverage", key: world.leverage[world.leverage.length - secrets.length + i].id },
      })),
    ),
  ];
  return [...boxes, ...people, ...entries];
}

/** Write what a picture showed on the card, matter or secret it belongs to. */
export function withPictured(world: WorldState, pictures: Picture[]): WorldState {
  let next = world;
  const add = (old: string, seen: string) => (old.includes(seen) ? old : `${old}${old ? " " : ""}(pictured: ${seen})`);
  for (const { target, description } of pictures) {
    if (!target || !description) continue;
    if (target.list === "characters") {
      const name = namedCard(next.characters, target.key)?.name;
      next = { ...next, characters: next.characters.map((c) => (c.name === name ? { ...c, look: add(c.look, description) } : c)) };
    } else if (target.list === "matters")
      next = { ...next, matters: next.matters.map((m) => (m.id === target.key ? { ...m, what: add(m.what, description) } : m)) };
    else next = { ...next, leverage: next.leverage.map((l) => (l.id === target.key ? { ...l, what: add(l.what, description) } : l)) };
  }
  return next;
}

/** Keep new descriptions of pictures, wherever those pictures are used. */
export function withDescriptions(c: Campaign, described: Map<string, string>): Campaign {
  if (described.size === 0) return c;
  const update = (p: Picture): Picture =>
    described.has(pictureKey(p)) ? { ...p, description: described.get(pictureKey(p)) } : p;
  const fresh = (c.setup.pictures ?? []).filter((p) => described.has(pictureKey(p))).map(update);
  const world = withPictured(c.world, fresh);
  return {
    ...c,
    world,
    // The record from the start is what a "what if" from an early point goes back to.
    origin: c.origin && withPictured(c.origin, fresh),
    setup: { ...c.setup, pictures: c.setup.pictures?.map(update) },
    messages: c.messages.map((m) => (m.pictures?.length ? { ...m, pictures: m.pictures.map(update) } : m)),
  };
}

export function titleFor(form: CampaignForm, today = new Date()): string {
  const first = [form.title, form.persona, form.idea, form.setting, form.era].map((s) => s.trim()).find(Boolean);
  const cut = form.title.trim() ? first : first?.slice(0, 40);
  return cut || `Untitled, ${today.toLocaleDateString()} ${today.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

function sceneAsk(form: CampaignForm): string {
  return [SCENES.find((s) => s.id === form.scene)?.ask, form.scene === "own" ? form.sceneText.trim() : ""].filter(Boolean).join(" ");
}

export type NewCampaign = Pick<Campaign, "setup" | "title" | "world" | "origin" | "rulings" | "form">;

/** Everything a new campaign starts with. */
export function campaignFrom(form: CampaignForm, continued?: { world: WorldState; past: string }): NewCampaign {
  const plain = startingWorld(form, continued?.world);
  const pictures = setupPictures(form, plain);
  const world = withPictured(plain, pictures);
  const now = Date.now();
  const scene = sceneAsk(form);
  return {
    title: titleFor(form),
    setup: {
      persona: form.persona.trim(),
      era: form.era.trim(),
      setting: form.setting.trim(),
      tone: form.tone.trim(),
      pace: form.pace,
      pictures,
      ...(scene && { scene }),
      ...(continued && { past: continued.past }),
    },
    world,
    origin: world,
    rulings: form.rules.map((r) => r.trim()).filter(Boolean).map((r): Ruling => ({ id: crypto.randomUUID(), text: r, ts: now })),
    form,
  };
}

/** The setup of an earlier campaign as a form, also for one made before the form was kept. */
export function formOf(c: Campaign): CampaignForm {
  const { persona, era, setting, tone, pace, pictures } = c.setup;
  if (!c.form) return { ...emptyForm(), title: c.title, persona, era, setting, tone, pace, pictures: pictures?.length ? { persona: pictures } : {} };
  // Pictures that were already put into words need not be read again.
  const known = new Map((pictures ?? []).map((p) => [pictureKey(p), p.description]));
  const form = readForm(c.form);
  return {
    ...form,
    from: undefined,
    pictures: Object.fromEntries(
      Object.entries(form.pictures).map(([box, list]) => [box, list.map((p) => ({ ...p, description: p.description ?? known.get(pictureKey(p)) }))]),
    ),
  };
}

/**
 * The message that opens the story. `begin` is the app's own request;
 * `shown` lists the pictures sent along, in the same order.
 */
export function openingAction(c: Campaign, begin: (setup: Campaign["setup"]) => string, shown: Picture[]): string {
  const { setup, world, form } = c;
  const people = (form?.people ?? []).filter((p) => isFilled(form!, p));
  const names = (along: boolean) => people.filter((p) => p.along === along).map(personName).join(", ");
  const position = form && [form.money, form.belongings, form.debts].some((s) => s.trim());
  const open = [
    !setup.era && "when it is",
    !setup.setting && "where it is",
    !setup.persona && "who I am",
    !setup.tone && "the tone",
  ].filter(Boolean);
  return [
    begin(setup),
    setup.scene && `THE FIRST SCENE: ${setup.scene}`,
    names(true) && `With me in this scene: ${names(true)}.`,
    names(false) && `I already know: ${names(false)}. They need not be here.`,
    people.some((p) => !p.name.trim()) && "Give those of them without a proper name one.",
    position && "My money, belongings and debts on record are exact. Start from them, and add nothing large that is not on record.",
    (world.matters.length > 0 || world.leverage.length > 0) &&
      "The matters, secrets and favours in your notes are true from the start. Do not lay them all out in this scene.",
    open.length > 0 && `I left open: ${open.join(", ")}. Settle that yourself with something specific that fits the rest.`,
    shown.length > 0 && `[Pictures attached, in this order: ${shown.map((p, i) => `${i + 1}. ${p.about ?? "chosen for this campaign"}`).join("; ")}]`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

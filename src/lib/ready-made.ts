import type { CampaignForm } from "./new-campaign";
import type { Campaign } from "./types";

/** What kind of game this is, for the AI that fills in the form. */
export const GAME =
  "a long historical roleplay chronicle about building a fortune and a family across years, true to the period";

/** Words of this app on the page for a new campaign. */
export const WORDS = {
  heading: "Begin a Chronicle",
  intro: "Step into a life that history forgot to record.",
  one: "chronicle",
  many: "chronicles",
  idea: "a disgraced doctor in Antwerp, 1890",
  title: "The Manchester Years",
  persona: "A 22-year-old third son of a textile merchant, freshly arrived in…",
  era: "1798",
  setting: "Manchester, England",
  money: "£60 in banknotes",
  belongings: "A silver watch: £4\nA trunk of cotton samples",
  debts: "My eldest brother: £200",
  due: "Lady Day, 25 March 1799",
};

/** What a backup file does not hold. */
export const LOAD_NOTE = "Pictures stay in the browser you added them in; only their descriptions are in the backup.";

export const DEFAULT_TONE = "Grand and historically rich.";

/** The request that opens the story. */
export const begin = (_setup: Campaign["setup"]) =>
  "Begin the chronicle. Set the scene of where I am, what I have, and what I am about to do.";

export type ReadyMade = Pick<CampaignForm, "title" | "persona" | "era" | "setting" | "tone">;

export const READY_MADE: ReadyMade[] = [
  {
    title: "A Rothschild Brother",
    persona: "Nathan Mayer Rothschild, third son of Mayer Amschel, just arrived in Manchester to trade textiles.",
    era: "1798",
    setting: "Late Georgian England, the cotton boom, looming Napoleonic Wars.",
    tone: "Grand, mercantile, conspiratorial.",
  },
  {
    title: "A Medici Banker",
    persona: "Giovanni di Bicci de' Medici, founder of the Medici Bank, scheming in the Florentine wool guilds.",
    era: "1397",
    setting: "Renaissance Florence, the rise of the merchant princes.",
    tone: "Ornate, political, patient.",
  },
  {
    title: "A Dutch East India Trader",
    persona: "A young factor newly stationed in Batavia, with a modest stake in pepper and a great deal of ambition.",
    era: "1623",
    setting: "Dutch East Indies, VOC supremacy, spice wars with the English.",
    tone: "Salt-stained, brutal, opportunistic.",
  },
  {
    title: "The Tulip Broker",
    persona: "A weaver's son in Haarlem who sold his loom to buy a share in a single bulb.",
    era: "November 1636",
    setting: "Haarlem, Dutch Republic, tavern auctions and prices that double by the week.",
    tone: "Feverish, witty, doomed.",
  },
  {
    title: "The Widow's Shipyard",
    persona: "A shipwright's widow in Bristol who inherited a half-built brig, forty workers and no buyer.",
    era: "1756",
    setting: "Bristol, England, at the outbreak of the Seven Years' War.",
    tone: "Stubborn, practical, proud.",
  },
  {
    title: "Rails West",
    persona: "An Irish surveyor in Omaha who knows where the railway will run before the landowners do.",
    era: "1865",
    setting: "Nebraska Territory, the Union Pacific, land fever after the Civil War.",
    tone: "Dusty, bold, morally grey.",
  },
  {
    title: "Silk and Salt",
    persona: "The youngest daughter of a Venetian salt merchant, keeping the books her brothers cannot read.",
    era: "1348",
    setting: "Venice, as the first plague ships come in from the east.",
    tone: "Dark, elegant, unsentimental.",
  },
  {
    title: "Black Gold",
    persona: "A failed schoolteacher in Baku with a lease on a strip of land that smells of oil.",
    era: "1873",
    setting: "Baku, Russian Empire, as the oil fields are opened to private bidders.",
    tone: "Smoky, restless, cosmopolitan.",
  },
  {
    title: "The Coffee House",
    persona: "A discharged naval purser who has just taken over a coffee house beside the Exchange.",
    era: "1688",
    setting: "London, on the eve of the Glorious Revolution, where insurance is written over coffee.",
    tone: "Gossipy, clever, hopeful.",
  },
];

interface Place {
  era: string;
  setting: string;
  tone: string;
  people: string[];
}

/** People belong to one time and place, so a random start still makes sense. */
const PLACES: Place[] = [
  { era: "1204", setting: "Constantinople, in the months after the crusaders sacked it.", tone: "Grim, splendid, lawless.", people: ["a Greek goldsmith hiding what is left of the stock", "a Venetian clerk who lists the plunder", "a midwife welcome in every quarter"] },
  { era: "1477", setting: "Bruges, Burgundian Netherlands, just after the death of Charles the Bold.", tone: "Rich, anxious, political.", people: ["a cloth dyer with a secret red", "an agent of a Florentine bank", "a printer's apprentice with a borrowed press"] },
  { era: "1545", setting: "Potosí, Viceroyalty of Peru, in the first year of the silver mountain.", tone: "Feverish, cruel, thin-aired.", people: ["a mule driver who knows the passes", "a notary who stamps the claims", "a baker selling bread for its weight in silver"] },
  { era: "1602", setting: "Amsterdam, Dutch Republic, as shares in the new East India Company go on sale.", tone: "Brisk, sober, ambitious.", people: ["a mapmaker with a stolen chart", "a widow with savings and no patience", "a refugee merchant from Antwerp"] },
  { era: "1720", setting: "Paris, Kingdom of France, as John Law's paper money begins to wobble.", tone: "Giddy, satirical, dangerous.", people: ["a lackey who has become rich on paper", "an engraver of banknotes", "a wigmaker with noble debtors"] },
  { era: "1789", setting: "Bordeaux, Kingdom of France, a wine port in the summer of the Revolution.", tone: "Hopeful, tense, sunlit.", people: ["a cooper elected to speak for the guild", "a vineyard steward whose master has fled", "a ship's cook with pamphlets in the flour"] },
  { era: "1830", setting: "Brussels, United Kingdom of the Netherlands, in the weeks before the Belgian revolt.", tone: "Rebellious, bourgeois, wry.", people: ["a lace trader who supplies both sides", "a young engineer with plans for a railway", "an opera usher who hears the plotting"] },
  { era: "1849", setting: "San Francisco, California, in the first spring of the gold rush.", tone: "Muddy, greedy, comic.", people: ["a laundress who takes payment in gold dust", "a deserted ship's carpenter", "a Chilean flour merchant"] },
  { era: "1868", setting: "Osaka, Japan, as the shogunate falls and the ports open.", tone: "Formal, uncertain, sharp.", people: ["a rice broker with worthless domain notes", "an interpreter trained in Dutch", "a masterless samurai turned bookkeeper"] },
  { era: "1890", setting: "Antwerp, Belgium, a port thick with ivory, diamonds and emigrants.", tone: "Foggy, worldly, guilty.", people: ["a disgraced doctor inspecting emigrants", "a diamond cutter working on his own account", "a shipping clerk who reads the manifests"] },
  { era: "1923", setting: "Berlin, Weimar Republic, as prices double before lunch.", tone: "Frantic, brittle, funny.", people: ["a pianist paid in potatoes", "a bank teller with a wheelbarrow and an idea", "a landlady who takes only dollars"] },
];

const TROUBLES = [
  "with one year to repay a dangerous lender",
  "newly inheriting a business and its enemies",
  "with a letter of introduction meant for somebody else",
  "secretly writing to a rival house",
  "newly engaged to a family that expects money",
  "with savings for exactly one bold venture",
  "accused of a theft that somebody else committed",
];

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** A random start from the lists above. No AI is asked. */
export function roll(): ReadyMade {
  const { people, ...place } = pick(PLACES);
  return { title: "", persona: capital(`${pick(people)}, ${pick(TROUBLES)}.`), ...place };
}

/** Whether stories here usually play today. Decides how a town looks when no year is known yet. */
export const PRESENT_DAY = false;

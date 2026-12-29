interface SetupText {
  persona: string;
  era: string;
  setting: string;
  tone: string;
}

const OPEN = "(left open by the player; keep to what the story has settled)";

/** The setup as the AI reads it. A box the player left empty is named as open, not sent as a blank. */
export function withOpenBoxes<T extends SetupText>(setup: T): T {
  return {
    ...setup,
    persona: setup.persona.trim() || OPEN,
    era: setup.era.trim() || OPEN,
    setting: setup.setting.trim() || OPEN,
    tone: setup.tone.trim() || "(left open by the player; whatever fits the setting)",
  };
}

/** For the bookkeeper: what the player left open must end up in the record once the story settles it. */
export function openBoxesRule(setup: SetupText): string {
  const open = [setup.persona === OPEN && "who the player character is (name, background, looks)", setup.era === OPEN && "the era", setup.setting === OPEN && "the setting"].filter(Boolean);
  return open.length
    ? `- The player left open: ${open.join("; ")}. Once the story settles it, put it in newKeyFacts, unless it is there already.\n`
    : "";
}

/** The world a campaign continues in, for the storyteller. Empty for a campaign of its own. */
export const pastSection = (past?: string): string => (past ? `THE WORLD BEFORE THIS CAMPAIGN:\n${past}\n\n` : "");

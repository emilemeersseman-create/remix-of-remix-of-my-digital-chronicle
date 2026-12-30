/** What the bookkeeper is asked about bonds between characters. Part of its usual call, never a call of its own. */
export const TIES_FIELD = {
  type: "array",
  description:
    "NEW or changed bonds with OTHER characters, never with the player. ONLY what the player character has seen or been told: a bond that is still a secret to the player stays out. 'none' when an earlier bond has ended",
  items: {
    type: "object",
    properties: {
      to: { type: "string", description: "The other's name, as on their card" },
      kind: { type: "string", enum: ["love", "friend", "hate", "owes", "family", "works for", "none"] },
      what: { type: "string", description: "At most six words, seen from this person, e.g. 'her elder sister'" },
    },
    required: ["to", "kind", "what"],
  },
} as const;

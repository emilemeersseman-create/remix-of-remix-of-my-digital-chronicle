import { expect, test } from "bun:test";
import { castVoices, chosenVoice, fullName, rolesOf, type Role } from "./cast";
import { emptyWorld, type Campaign, type Speaker } from "./types";

const edge = (name: string, lang = "en-US") => ({
  name: `Microsoft ${name} Online (Natural) - English (United States)`,
  lang,
});
const voices = ["Ava", "AvaMultilingual", "Emma", "Jenny", "Andrew", "Brian"].map((n) => edge(n));
const role = (name: string, gender: Role["gender"], chosen?: string): Role => ({ name, gender, chosen });
const card = (name: string) => ({
  name, aliases: [], who: "", look: "", wants: "", standing: "", history: [], knows: [], lastSeen: "",
});
const campaign = (speakers: Speaker[]): Pick<Campaign, "world" | "messages" | "voices" | "narrator"> => ({
  world: { ...emptyWorld(), characters: [card("Clara Wouters"), card("Joost Maes")] },
  messages: [{ id: "1", role: "assistant", content: "", ts: 0, speakers }],
});

test("nobody shares a voice with the narrator or each other while there are enough", () => {
  const cast = castVoices([role("A", "woman"), role("B", "woman"), role("C", "man"), role("D", "man")], voices, "en", voices[0]);
  const names = [...cast.values()].map((c) => c.voice.name);
  expect(new Set(names).size).toBe(4);
  expect(names.some((n) => n.includes("Ava"))).toBe(false);
  expect(cast.get("C")!.voice.name).toMatch(/Andrew|Brian/);
});
test("when voices run out, the next person sounds a little higher or lower", () => {
  const cast = castVoices([role("A", "man"), role("B", "man"), role("C", "man")], voices, "en", voices[0]);
  expect(cast.get("C")!.pitch).not.toBe(1);
});
test("later speakers never change the voices of earlier ones, and a chosen voice wins", () => {
  const two = [role("A", "woman"), role("B", "man")];
  const more = castVoices([...two, role("C", "woman"), role("D", "man")], voices, "en", voices[0]);
  const few = castVoices(two, voices, "en", voices[0]);
  for (const n of ["A", "B"]) expect(more.get(n)!.voice).toBe(few.get(n)!.voice);
  expect(castVoices([role("A", "woman", voices[5].name)], voices, "en").get("A")!.voice).toBe(voices[5]);
});
test("a first name finds the card, and the newest reply counts too", () => {
  const c = campaign([{ at: 0, name: "Clara", voice: "woman" }]);
  expect(fullName(c, "Clara")).toBe("Clara Wouters");
  expect(rolesOf(c, [{ at: 0, name: "Joost Maes", voice: "man" }, { at: 9, name: "Clara Wouters" }])).toEqual([
    { name: "Clara Wouters", gender: "woman", chosen: undefined },
    { name: "Joost Maes", gender: "man", chosen: undefined },
  ]);
});

test("a chosen voice may be one for the other language, the story's own language first", () => {
  const voice = (name: string, lang: string) => ({ name: `Microsoft ${name} Online (Natural) - X (Y)`, lang });
  const all = [voice("Ava", "en-US"), voice("Dena", "nl-BE"), voice("Guy", "en-US")];
  expect(chosenVoice(all, all[1].name, "en")).toBe(all[1]);
  expect(chosenVoice(all, all[1].name, "nl")).toBe(all[1]);
  expect(chosenVoice(all, "gone", "en")).toBeUndefined();
  expect(castVoices([role("A", "woman", all[1].name)], all, "en").get("A")!.voice).toBe(all[1]);
});

test("a first name and a full name are one person, also without a card", () => {
  const c = { ...campaign([{ at: 0, name: "Mina", voice: "woman" }, { at: 5, name: "Mina Claes" }]), voices: { mina: "x" } };
  expect(rolesOf(c)).toEqual([{ name: "Mina Claes", gender: "woman", chosen: "x" }]);
  // The full name may first appear in a reply that is not saved yet.
  expect(fullName(campaign([]), "Mina", [{ at: 0, name: "Mina Claes" }])).toBe("Mina Claes");
  // Two people with the same first name stay apart.
  expect(fullName(campaign([{ at: 0, name: "Mina Claes" }, { at: 5, name: "Mina Smet" }]), "Mina")).toBe("Mina");
});

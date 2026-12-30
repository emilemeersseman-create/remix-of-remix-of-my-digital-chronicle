import { expect, test } from "bun:test";
import { paintingOf } from "./paintings";
import { SCENE_PACES, TALK_ENDING, keptPace, scenePaceNote, weight } from "./scene-pace";
import { sceneOf } from "./scene";
import { ledgerToSend, statusNow } from "./status";
import { emptyWorld, type Campaign, type ChatMessage } from "./types";
import { readReply } from "./speakers";

const LEDGER = "---\n- **Location**: Kitchen, Ghent\n- **Time**: 9:40 PM\n- **Funds**: £4";
const reply = (id: string, content: string, more: Partial<ChatMessage> = {}): ChatMessage => ({ id, role: "assistant", content, ts: 0, ...more });
const said = (id: string, more: Partial<ChatMessage> = {}): ChatMessage => ({ id, role: "user", content: "And then?", ts: 0, ...more });
const campaign = (messages: ChatMessage[]) =>
  ({ title: "T", messages, summarizedThrough: -1, setup: { era: "1890", setting: "", persona: "", tone: "", pace: "grounded" }, world: { ...emptyWorld(), location: "Station, Bruges" } }) as unknown as Campaign;

const talk = [
  reply("a", `You sit down.\n\n${LEDGER}`),
  said("b", { pace: "talk" }),
  reply("c", '"Nothing."', { pace: "talk", place: "Kitchen, Ghent" }),
  said("d", { pace: "talk" }),
  reply("e", '"I said nothing."', { pace: "talk", place: "Cellar, Ghent" }),
];

test("every pace has its own note, and only conversation drops the ledger", () => {
  expect(new Set(SCENE_PACES.map((p) => scenePaceNote(p.id))).size).toBe(4);
  expect(TALK_ENDING).toContain("Leave the ledger out");
  expect(keptPace("normal")).toEqual({});
  expect(keptPace(undefined)).toEqual({});
  expect(keptPace("talk")).toEqual({ pace: "talk" });
});

test("a conversation counts half towards the record", () => {
  expect(weight(talk)).toBe(3);
});

test("the ledger, the clock and the place stay right while replies have no ledger", () => {
  expect(statusNow(talk).find((s) => s.label === "Funds")?.value).toBe("£4");
  expect(sceneOf(campaign(talk))).toMatchObject({ where: "Cellar, Ghent", when: "9:40 PM, 1890" });
  // Also when the next action is no longer part of the conversation.
  expect(sceneOf(campaign([...talk, said("f")])).where).toBe("Cellar, Ghent");
  expect(paintingOf(campaign(talk), "e", {} as never).when).toContain("9:40 PM");
});

test("the storyteller gets the last ledger only when it cannot see one", () => {
  expect(ledgerToSend(talk, 0)).toBe("");
  expect(ledgerToSend(talk, 2)).toContain("- **Funds**: £4");
});

test("a reply without a ledger is read whole", () => {
  const read = readReply('[[Lena|w]]"Nothing."\n\n---\n**What will you do?**\n- "Tell me."\n- "Fine."\n- "Why?"\n\nPlace: Kitchen, Ghent\nPresent: Lena');
  expect(read.place).toBe("Kitchen, Ghent");
  expect(read.present).toEqual(["Lena"]);
  expect(read.speakers).toHaveLength(1);
  expect(read.content).not.toContain("Place");
});

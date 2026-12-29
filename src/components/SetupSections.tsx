import { useState } from "react";
import { FormBox, INPUT, QUIET_BUTTON, Rows, SMALL_BUTTON, Section, TextBox, WithPictures, useForm } from "@/components/SetupFields";
import { newMatter, newPerson, newSecret, SCENES, type SecretForm } from "@/lib/new-campaign";
import { WORDS } from "@/lib/ready-made";

const filled = (...values: string[]) => values.filter((v) => v.trim()).length;

export function PeopleSection() {
  const { form, change } = useForm();
  return (
    <Section title="Side characters" hint="A friend, a companion, a rival: people you know before the story starts." count={form.people.length}>
      <Rows items={form.people} add={newPerson} addLabel="+ Add a character" onChange={(edit) => change((f) => ({ ...f, people: edit(f.people) }))}>
        {(person, set) => (
          <WithPictures box={`person:${person.id}`}>
            <div className="space-y-3">
              <TextBox label="Name" value={person.name} onChange={(name) => set({ name })} placeholder="Marta Vogel" />
              <TextBox label="Who they are" rows={2} value={person.who} onChange={(who) => set({ who })} placeholder="Your oldest friend, a nurse who can't say no to you" />
              <TextBox label="Looks and way of speaking" rows={2} value={person.look} onChange={(look) => set({ look })} placeholder="Tall, tired eyes, swears softly" />
              <TextBox label="Nature" rows={2} value={person.nature ?? ""} onChange={(nature) => set({ nature })} placeholder="Proud, devout, happily married. Can't stand flattery" />
              <TextBox label="How they feel about you, and why" rows={2} value={person.bond} onChange={(bond) => set({ bond })} placeholder="Loyal, but still angry about last winter" />
              <label className="flex items-center gap-2 text-sm text-foreground">
                <input type="checkbox" checked={person.along} onChange={(e) => set({ along: e.target.checked })} className="accent-gold" />
                With you from the first scene
              </label>
            </div>
          </WithPictures>
        )}
      </Rows>
    </Section>
  );
}

const KINDS: { id: SecretForm["kind"]; label: string }[] = [
  { id: "secret", label: "A secret about someone" },
  { id: "own", label: "A secret of your own" },
  { id: "favour", label: "A favour someone owes you" },
];

export function PositionSection() {
  const { form, change } = useForm();
  const count = filled(form.money, form.belongings, form.debts) + form.secrets.length + form.matters.length;
  return (
    <Section title="Starting position" hint="What you own and owe, a secret, a loan that is due soon. What you leave empty, the story decides." count={count}>
      <FormBox name="money" label="Money" placeholder={WORDS.money} />
      <FormBox name="belongings" label="Belongings, one per line" rows={3} placeholder={WORDS.belongings} />
      <FormBox name="debts" label="Debts, one per line" rows={2} placeholder={WORDS.debts} />
      <div>
        <p className="mb-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">Secrets and favours</p>
        <Rows items={form.secrets} add={newSecret} addLabel="+ Add a secret or favour" onChange={(edit) => change((f) => ({ ...f, secrets: edit(f.secrets) }))}>
          {(secret, set) => (
            <WithPictures box={`secret:${secret.id}`}>
              <div className="space-y-3">
                <select aria-label="Kind" value={secret.kind} onChange={(e) => set({ kind: e.target.value as SecretForm["kind"] })} className={INPUT}>
                  {KINDS.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label}
                    </option>
                  ))}
                </select>
                {secret.kind !== "own" && (
                  <TextBox label={secret.kind === "favour" ? "Who owes you" : "About whom"} value={secret.person} onChange={(person) => set({ person })} />
                )}
                <TextBox label={secret.kind === "favour" ? "What for" : "The secret"} rows={2} value={secret.what} onChange={(what) => set({ what })} />
                {secret.kind !== "favour" && (
                  <TextBox label="Who else knows" value={secret.knownBy} onChange={(knownBy) => set({ knownBy })} placeholder="Names, separated by commas" />
                )}
              </div>
            </WithPictures>
          )}
        </Rows>
      </div>
      <div>
        <p className="mb-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">Loans, promises and deadlines</p>
        <Rows items={form.matters} add={newMatter} addLabel="+ Add one that is coming up" onChange={(edit) => change((f) => ({ ...f, matters: edit(f.matters) }))}>
          {(matter, set) => (
            <WithPictures box={`matter:${matter.id}`}>
              <div className="space-y-3">
                <TextBox label="What must happen" rows={2} value={matter.what} onChange={(what) => set({ what })} />
                <TextBox label="With whom" value={matter.who} onChange={(who) => set({ who })} />
                <TextBox label="Due" value={matter.due} onChange={(due) => set({ due })} placeholder={WORDS.due} />
              </div>
            </WithPictures>
          )}
        </Rows>
      </div>
    </Section>
  );
}

/** Rules the player wrote once, to switch on per campaign. */
export function RulesSection({ library, onLibrary }: { library: string[]; onLibrary: (rules: string[]) => void }) {
  const { form, change } = useForm();
  const [rule, setRule] = useState("");
  // A rule that came with a saved starting point may have been removed from the list since.
  const all = [...library, ...form.rules.filter((r) => !library.includes(r))];
  const add = () => {
    const text = rule.trim();
    if (!text) return;
    if (!library.includes(text)) onLibrary([...library, text]);
    change((f) => ({ ...f, rules: f.rules.includes(text) ? f.rules : [...f.rules, text] }));
    setRule("");
  };
  return (
    <Section title="House rules" hint="Things the story must always or never do. You keep them for every new campaign, and tick the ones you want." count={form.rules.length}>
      {all.map((r) => (
        <div key={r} className="flex items-start justify-between gap-3">
          <label className="flex min-w-0 items-start gap-2 font-serif text-base text-foreground">
            <input
              type="checkbox"
              checked={form.rules.includes(r)}
              onChange={(e) => {
                const on = e.target.checked;
                change((f) => ({ ...f, rules: on ? [...f.rules, r] : f.rules.filter((x) => x !== r) }));
              }}
              className="mt-1.5 accent-gold"
            />
            <span className="min-w-0 break-words">{r}</span>
          </label>
          <button
            type="button"
            className={QUIET_BUTTON}
            aria-label={`Delete the rule: ${r}`}
            onClick={() => {
              onLibrary(library.filter((x) => x !== r));
              change((f) => ({ ...f, rules: f.rules.filter((x) => x !== r) }));
            }}
          >
            Delete
          </button>
        </div>
      ))}
      {/* Leaving the box adds the rule, so it is not lost when the player goes straight to Begin. */}
      <div onBlur={(e) => e.target instanceof HTMLTextAreaElement && add()}>
        <WithPictures box="rules">
          <TextBox label="New rule" rows={2} value={rule} onChange={setRule} placeholder="Never let anyone forgive me too easily." />
        </WithPictures>
      </div>
      <button type="button" className={SMALL_BUTTON} disabled={!rule.trim()} onClick={add}>
        Add this rule
      </button>
    </Section>
  );
}

export function SceneChoice() {
  const { form, change } = useForm();
  return (
    <div>
      <p className="mb-1.5 text-xs uppercase tracking-[0.2em] text-muted-foreground">First scene</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {SCENES.map((s) => (
          <Choice key={s.id} active={form.scene === s.id} label={s.label} blurb={s.blurb} onClick={() => change((f) => ({ ...f, scene: s.id }))} />
        ))}
      </div>
      {form.scene === "own" && (
        <div className="mt-3">
          <FormBox name="sceneText" label="How it opens" rows={3} placeholder="I wake up on a train and don't know who packed my bag." />
        </div>
      )}
    </div>
  );
}

export function Choice({ active, label, blurb, onClick }: { active: boolean; label: string; blurb: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded border p-3 text-left transition-all ${active ? "border-gold bg-gold/10 shadow-gold" : "border-border bg-input hover:border-gold/50"}`}
    >
      <span className={`block font-serif text-base ${active ? "text-gold" : "text-foreground"}`}>{label}</span>
      <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{blurb}</span>
    </button>
  );
}

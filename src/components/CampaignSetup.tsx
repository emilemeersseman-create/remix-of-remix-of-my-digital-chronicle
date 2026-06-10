import { useEffect, useState } from "react";
import { storage } from "@/lib/storage";
import type { Campaign, Pace } from "@/lib/types";
import { PACE_OPTIONS } from "@/lib/types";

const PRESETS = [
  {
    title: "A Rothschild Brother",
    persona:
      "Nathan Mayer Rothschild, third son of Mayer Amschel, just arrived in Manchester to trade textiles.",
    era: "1798",
    setting: "Late Georgian England, the cotton boom, looming Napoleonic Wars.",
    tone: "Grand, mercantile, conspiratorial.",
  },
  {
    title: "A Medici Banker",
    persona:
      "Giovanni di Bicci de' Medici, founder of the Medici Bank, scheming in the Florentine wool guilds.",
    era: "1397",
    setting: "Renaissance Florence, the rise of the merchant princes.",
    tone: "Ornate, political, patient.",
  },
  {
    title: "A Dutch East India Trader",
    persona:
      "A young factor newly stationed in Batavia, with a modest stake in pepper and a great deal of ambition.",
    era: "1623",
    setting: "Dutch East Indies, VOC supremacy, spice wars with the English.",
    tone: "Salt-stained, brutal, opportunistic.",
  },
];

export function CampaignSetup({
  onStart,
  existingCampaigns = [],
}: {
  onStart: (c: Campaign) => void;
  existingCampaigns?: Campaign[];
}) {
  const [title, setTitle] = useState("");
  const [persona, setPersona] = useState("");
  const [era, setEra] = useState("");
  const [setting, setSetting] = useState("");
  const [tone, setTone] = useState("Grand and historically rich.");
  const [pace, setPace] = useState<Pace>("grounded");
  const [savedCampaigns, setSavedCampaigns] = useState<Campaign[]>(existingCampaigns);

  useEffect(() => {
    const saved = storage.list();
    setSavedCampaigns(saved.length > 0 ? saved : existingCampaigns);
  }, [existingCampaigns]);

  const resume = (c: Campaign) => {
    storage.setActive(c.id);
    onStart(c);
  };

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setTitle(p.title);
    setPersona(p.persona);
    setEra(p.era);
    setSetting(p.setting);
    setTone(p.tone);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!persona.trim() || !era.trim()) return;
    const c = storage.create(
      {
        persona: persona.trim(),
        era: era.trim(),
        setting: setting.trim(),
        tone: tone.trim(),
        pace,
      },
      title.trim() || persona.slice(0, 40),
    );
    onStart(c);
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-6 sm:py-16">
      <div className="mb-8 text-center sm:mb-12">
        <div className="divider-ornament mb-4 text-xs uppercase tracking-[0.4em] sm:mb-6 sm:text-sm">
          <span>Chronicle</span>
        </div>
        <h1 className="font-serif text-4xl font-medium text-gold sm:text-6xl">Begin a Chronicle</h1>
        <p className="mt-3 font-serif text-base italic text-muted-foreground sm:mt-4 sm:text-lg">
          Step into a life that history forgot to record.
        </p>
      </div>

      <div className="mb-8 rounded border border-gold/40 bg-card/70 p-4 shadow-gold sm:mb-10 sm:p-5">
        <p className="mb-3 text-xs uppercase tracking-[0.3em] text-gold">
          Resume a saved chronicle
        </p>
        {savedCampaigns.length > 0 ? (
          <div className="space-y-2">
            {savedCampaigns.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => resume(c)}
                className="block w-full rounded border border-border bg-background/50 px-4 py-3 text-left transition-all hover:border-gold hover:bg-secondary/50"
              >
                <div className="font-serif text-base text-foreground sm:text-lg">{c.title}</div>
                <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  {c.setup.era} · {c.messages.length} turns ·{" "}
                  {new Date(c.updatedAt).toLocaleDateString()}
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded border border-border bg-background/50 px-4 py-3 font-serif text-sm leading-relaxed text-muted-foreground">
            No saved chronicles were found on this device. Closing the preview should not delete them, but mobile preview storage can be cleared by the browser/app; new saves now keep an extra recovery archive.
          </div>
        )}
      </div>

      <div className="mb-8 sm:mb-10">
        <p className="mb-3 text-xs uppercase tracking-[0.3em] text-muted-foreground">
          {savedCampaigns.length > 0 ? "Or start a new chronicle" : "Choose a starting point"}
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          {PRESETS.map((p) => (
            <button
              key={p.title}
              type="button"
              onClick={() => applyPreset(p)}
              className="group rounded border border-border bg-card p-4 text-left transition-all hover:border-gold hover:shadow-gold"
            >
              <div className="font-serif text-lg text-foreground group-hover:text-gold-soft">
                {p.title}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {p.era} · {p.setting.split(",")[0]}
              </div>
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={submit}
        className="space-y-5 rounded border border-border bg-card/60 p-8 shadow-gold"
      >
        <Field label="Chronicle title (optional)">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="The Manchester Years"
            className="w-full rounded border border-border bg-input px-3 py-2 font-serif text-base text-foreground placeholder:text-muted-foreground/60 focus:border-gold focus:outline-none"
          />
        </Field>
        <Field label="Who are you?" required>
          <textarea
            value={persona}
            onChange={(e) => setPersona(e.target.value)}
            rows={3}
            placeholder="A 22-year-old third son of a textile merchant, freshly arrived in…"
            className="w-full rounded border border-border bg-input px-3 py-2 font-serif text-base text-foreground placeholder:text-muted-foreground/60 focus:border-gold focus:outline-none"
            required
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Year / era" required>
            <input
              value={era}
              onChange={(e) => setEra(e.target.value)}
              placeholder="1798"
              className="w-full rounded border border-border bg-input px-3 py-2 font-serif text-base text-foreground placeholder:text-muted-foreground/60 focus:border-gold focus:outline-none"
              required
            />
          </Field>
          <Field label="Setting">
            <input
              value={setting}
              onChange={(e) => setSetting(e.target.value)}
              placeholder="Manchester, England"
              className="w-full rounded border border-border bg-input px-3 py-2 font-serif text-base text-foreground placeholder:text-muted-foreground/60 focus:border-gold focus:outline-none"
            />
          </Field>
        </div>
        <Field label="Tone">
          <input
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            className="w-full rounded border border-border bg-input px-3 py-2 font-serif text-base text-foreground placeholder:text-muted-foreground/60 focus:border-gold focus:outline-none"
          />
        </Field>

        <Field label="Pacing — how fast does your fortune grow?">
          <div className="grid gap-2 sm:grid-cols-2">
            {PACE_OPTIONS.map((p) => {
              const active = pace === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPace(p.id)}
                  className={`rounded border p-3 text-left transition-all ${
                    active
                      ? "border-gold bg-gold/10 shadow-gold"
                      : "border-border bg-input hover:border-gold/50"
                  }`}
                >
                  <div
                    className={`font-serif text-base ${active ? "text-gold" : "text-foreground"}`}
                  >
                    {p.label}
                  </div>
                  <div className="mt-0.5 text-xs leading-snug text-muted-foreground">{p.blurb}</div>
                </button>
              );
            })}
          </div>
        </Field>

        <button
          type="submit"
          className="w-full rounded bg-gradient-gold px-6 py-3 font-serif text-lg font-medium tracking-wide text-ink shadow-gold transition-transform hover:scale-[1.01] active:scale-[0.99]"
        >
          Open the Chronicle
        </button>
      </form>
    </div>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs uppercase tracking-[0.25em] text-muted-foreground">
        {label}
        {required && <span className="ml-1 text-gold">*</span>}
      </span>
      {children}
    </label>
  );
}

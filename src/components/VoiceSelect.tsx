import { narrator, useNarrator } from "@/lib/narrator";
import { voiceLabel, voicesOf, type Gender, type Language } from "@/lib/speech";

const SAMPLES = {
  en: "You again. Sit down, and tell me what you want this time.",
  nl: "Jij weer. Ga zitten, en vertel me wat je deze keer wilt.",
};

interface Props {
  label: string;
  language: Language;
  /** The name of the chosen voice. Empty while the app chooses. */
  value?: string;
  /** Called with null when the app may choose again. */
  onChoose: (voice: string | null, gender?: Gender) => void;
}

/** Choose a voice from everything this browser can read with, and hear it. */
export function VoiceSelect({ label, language, value = "", onChoose }: Props) {
  const all = useNarrator((s) => s.voices);
  // The story's own language comes first. A voice that reads both is listed once.
  const seen = new Set<string>();
  const groups = [language, language === "en" ? ("nl" as const) : ("en" as const)].flatMap((l) =>
    (["woman", "man"] as const).map((gender) => ({
      gender,
      label: `${l === "nl" ? "Dutch" : "English"}, ${gender === "woman" ? "women" : "men"}`,
      voices: voicesOf(all, l, gender).filter((v) => !seen.has(v.name) && seen.add(v.name)),
    })),
  );
  // A chosen voice may be missing for a while. It is kept, and the app reads with another one.
  const known = groups.some((g) => g.voices.some((v) => v.name === value));

  return (
    <label className="block space-y-1.5 text-sm text-foreground">
      <span>{label}</span>
      <select
        value={known ? value : ""}
        onChange={(e) => {
          for (const { gender, voices } of groups) {
            const voice = voices.find((v) => v.name === e.target.value);
            if (!voice) continue;
            onChoose(voice.name, gender);
            narrator.sample(voice, SAMPLES[language]);
            return;
          }
          onChoose(null);
          narrator.stop();
        }}
        className="min-h-10 w-full rounded border border-border bg-input px-3 text-foreground focus:border-gold focus:outline-none"
      >
        <option value="">Chosen by the app</option>
        {groups
          .filter((g) => g.voices.length > 0)
          .map(({ label, voices }) => (
            <optgroup key={label} label={label}>
              {voices.map((v) => (
                <option key={v.name} value={v.name}>
                  {voiceLabel(v)}
                </option>
              ))}
            </optgroup>
          ))}
      </select>
    </label>
  );
}

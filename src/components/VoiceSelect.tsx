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
  const groups = (["woman", "man"] as const).map((gender) => ({
    gender,
    voices: voicesOf(all, language, gender),
  }));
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
        {groups.map(({ gender, voices }) => (
          <optgroup key={gender} label={gender === "woman" ? "Women" : "Men"}>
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

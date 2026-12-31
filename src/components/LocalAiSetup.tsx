import { useEffect, useState } from "react";
import { localModels, localSettings, saveLocal } from "@/lib/local-story";

/** Connects the app to a model in Locally Uncensored, on this computer. */
export function LocalAiSetup() {
  const [settings, setSettings] = useState(localSettings);
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState("");

  const connect = async () => {
    setStatus("Connecting…");
    try {
      const found = await localModels();
      setModels(found);
      const model = found.includes(settings.model) ? settings.model : (found[0] ?? "");
      saveLocal({ model });
      setSettings((s) => ({ ...s, model }));
      setStatus(model ? "Connected." : "Connected, but Locally Uncensored has no model yet.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "That didn't work.");
    }
  };
  useEffect(() => {
    if (settings.key) void connect();
    // Only when the menu opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-2 rounded border border-border p-2 text-[13px]">
      <p className="text-muted-foreground">
        In Locally Uncensored, open the Local API settings, allow this address and start the API:
      </p>
      <code className="block select-all break-all text-gold">{window.location.origin}</code>
      <label className="block">
        API key from there
        <input
          type="password"
          autoComplete="off"
          value={settings.key}
          onChange={(e) => {
            saveLocal({ key: e.target.value });
            setSettings({ ...settings, key: e.target.value });
          }}
          className="mt-1 w-full rounded border border-border bg-background px-2 py-1 text-foreground"
        />
      </label>
      {models.length > 1 && (
        <label className="block">
          Model
          <select
            value={settings.model}
            onChange={(e) => {
              saveLocal({ model: e.target.value });
              setSettings({ ...settings, model: e.target.value });
            }}
            className="mt-1 w-full rounded border border-border bg-background px-2 py-1 text-foreground"
          >
            {models.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      )}
      <button
        type="button"
        onClick={connect}
        disabled={!settings.key.trim()}
        className="rounded border border-border px-3 py-1 hover:border-gold hover:text-gold disabled:opacity-50"
      >
        Connect
      </button>
      {status && <p role="status">{status}</p>}
    </div>
  );
}

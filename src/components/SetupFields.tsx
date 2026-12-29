import { createContext, useContext, useRef } from "react";
import { PictureAttachment } from "@/components/PictureAttachment";
import { PictureUpload, type PictureUploadHandle } from "@/components/PictureUpload";
import type { CampaignForm } from "@/lib/new-campaign";
import { pastedPictures } from "@/lib/pasted";
import { pictureKey } from "@/lib/types";

export const INPUT =
  "w-full rounded border border-border bg-input px-3 py-2 font-serif text-base text-foreground placeholder:text-muted-foreground/60 focus:border-gold focus:outline-none";
export const SMALL_BUTTON =
  "rounded border border-gold/50 bg-gold/10 px-3 py-1.5 text-xs uppercase tracking-[0.2em] text-gold hover:bg-gold/20 disabled:cursor-not-allowed disabled:opacity-50";
export const QUIET_BUTTON = "text-xs text-muted-foreground hover:text-gold disabled:opacity-50";

interface FormAccess {
  form: CampaignForm;
  change: (edit: (f: CampaignForm) => CampaignForm) => void;
  onUploading: (busy: boolean) => void;
}

export const FormContext = createContext<FormAccess | null>(null);

export function useForm(): FormAccess {
  const access = useContext(FormContext);
  if (!access) throw new Error("useForm needs a FormContext");
  return access;
}

/** One or more boxes that take pasted pictures, with those pictures and a button to add more. */
export function WithPictures({ box, children }: { box: string; children: React.ReactNode }) {
  const { form, change, onUploading } = useForm();
  const upload = useRef<PictureUploadHandle>(null);
  const pictures = form.pictures[box] ?? [];
  return (
    <div
      onPaste={(e) => {
        const files = pastedPictures(e);
        if (files.length) upload.current?.add(files);
      }}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">{children}</div>
        <PictureUpload
          ref={upload}
          onBusyChange={onUploading}
          onUploaded={(picture) =>
            change((f) => ({ ...f, pictures: { ...f.pictures, [box]: [...(f.pictures[box] ?? []), picture] } }))
          }
        />
      </div>
      {pictures.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {pictures.map((picture) => (
            <PictureAttachment
              key={pictureKey(picture)}
              compact
              picture={picture}
              onRemove={() =>
                change((f) => ({
                  ...f,
                  pictures: { ...f.pictures, [box]: (f.pictures[box] ?? []).filter((p) => pictureKey(p) !== pictureKey(picture)) },
                }))
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface TextProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** More than one makes it a box of that many lines. */
  rows?: number;
}

export function TextBox({ label, value, onChange, placeholder, rows = 1 }: TextProps) {
  const shared = { value, placeholder, className: INPUT };
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-muted-foreground">{label}</span>
      {rows > 1 ? (
        <textarea {...shared} rows={rows} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input {...shared} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

type TextKey = "idea" | "title" | "persona" | "era" | "setting" | "tone" | "money" | "belongings" | "debts" | "sceneText";

/** A box of the form itself. */
export function FormBox({ name, ...rest }: { name: TextKey } & Omit<TextProps, "value" | "onChange">) {
  const { form, change } = useForm();
  return (
    <WithPictures box={name}>
      <TextBox {...rest} value={form[name]} onChange={(value) => change((f) => ({ ...f, [name]: value }))} />
    </WithPictures>
  );
}

/** A part of the form that stays folded until the player wants it. */
export function Section({ title, hint, count, children }: { title: string; hint: string; count: number; children: React.ReactNode }) {
  return (
    <details className="group rounded border border-border bg-background/40">
      <summary className="cursor-pointer list-none p-4 hover:bg-secondary/40">
        <span className="flex items-baseline justify-between gap-3">
          <span className="font-serif text-lg text-foreground">
            <span className="mr-2 inline-block text-gold transition-transform group-open:rotate-90">›</span>
            {title}
          </span>
          <span className="shrink-0 text-xs text-gold-soft">{count > 0 ? `${count} filled in` : "optional"}</span>
        </span>
        <span className="mt-1 block text-xs leading-snug text-muted-foreground">{hint}</span>
      </summary>
      <div className="space-y-5 border-t border-border p-4">{children}</div>
    </details>
  );
}

/** A list of small forms, with buttons to add and remove one. */
export function Rows<T extends { id: string }>({
  items,
  add,
  addLabel,
  onChange,
  children,
}: {
  items: T[];
  add: () => T;
  addLabel: string;
  onChange: (edit: (items: T[]) => T[]) => void;
  children: (item: T, set: (patch: Partial<T>) => void) => React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      {items.map((item) => (
        <div key={item.id} className="space-y-3 rounded border border-border bg-card/60 p-3">
          {children(item, (patch) => onChange((all) => all.map((x) => (x.id === item.id ? { ...x, ...patch } : x))))}
          <button type="button" className={QUIET_BUTTON} onClick={() => onChange((all) => all.filter((x) => x.id !== item.id))}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" className={SMALL_BUTTON} onClick={() => onChange((all) => [...all, add()])}>
        {addLabel}
      </button>
    </div>
  );
}

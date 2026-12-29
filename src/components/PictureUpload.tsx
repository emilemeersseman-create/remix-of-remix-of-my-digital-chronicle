import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addPicture } from "@/lib/pictures";
import type { Picture } from "@/lib/types";

/** Lets the box beside the button hand over pictures that were pasted into it. */
export interface PictureUploadHandle {
  add: (files: File[]) => void;
}

interface Props {
  onUploaded: (picture: Picture) => void;
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
}

export const PictureUpload = forwardRef<PictureUploadHandle, Props>(function PictureUpload({ onUploaded, onBusyChange, disabled = false }, ref) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const upload = async (files: File[]) => {
    if (files.length === 0) return;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    try {
      for (const file of files) onUploaded(await addPicture(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "The picture could not be added.");
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  };
  useImperativeHandle(ref, () => ({ add: (files) => void upload(files) }));

  return (
    <div className="min-w-0">
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={disabled || busy}
        onClick={() => inputRef.current?.click()}
        aria-label="Add picture"
        title="Add picture"
        className="border-gold/40 text-primary"
      >
        {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}
      </Button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        aria-label="Picture file"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          void upload(files);
        }}
      />
      {error && (
        <p role="alert" className="mt-2 max-w-xs text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
});

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { BigPicture } from "@/components/BigPicture";
import { loadPicture } from "@/lib/pictures";
import type { Picture } from "@/lib/types";

export function PictureView({ picture, className }: { picture: Picture; className: string }) {
  const [src, setSrc] = useState<string>();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let active = true;
    loadPicture(picture).then(
      (url) => active && setSrc(url),
      () => active && setMissing(true),
    );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picture.id]);
  return src ? (
    <BigPicture src={src} alt={picture.name} className="block max-w-full">
      <img src={src} alt={picture.name} className={`rounded border border-gold/30 ${className}`} />
    </BigPicture>
  ) : (
    <div className="p-2 text-xs text-muted-foreground">
      {missing ? "This picture is not saved in this browser." : "Loading picture…"}
    </div>
  );
}

export function PictureAttachment({ picture, onRemove, compact = false }: { picture: Picture; onRemove?: () => void; compact?: boolean }) {
  return (
    <div className="relative shrink-0">
      <PictureView picture={picture} className={compact ? "h-24 w-24 object-cover" : "max-h-72 max-w-full object-contain"} />
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${picture.name}`}
          title="Remove picture"
          className="absolute right-1 top-1 rounded bg-background/80 p-1 text-foreground hover:text-gold"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

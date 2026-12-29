import type { ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";

interface Props {
  src?: string;
  alt: string;
  /** Size and border of the small picture. */
  className?: string;
  /** What to show small instead of the picture itself. */
  children?: ReactNode;
  /** What to show large instead of the picture itself. */
  large?: ReactNode;
}

/** A picture that fills most of the screen when it is clicked. Another click or Escape closes it. */
export function BigPicture({ src, alt, className = "", children, large }: Props) {
  return (
    <DialogPrimitive.Root>
      <DialogPrimitive.Trigger asChild>
        <button
          type="button"
          title="Show larger"
          aria-label={`Show larger: ${alt}`}
          className={`cursor-zoom-in overflow-hidden ${className}`}
        >
          {children ?? <img src={src} alt={alt} className="block h-full w-full object-cover" />}
        </button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/90" />
        <DialogPrimitive.Content aria-describedby={undefined} className="fixed inset-0 z-[60] outline-none">
          <DialogPrimitive.Title className="sr-only">{alt}</DialogPrimitive.Title>
          <DialogPrimitive.Close
            aria-label="Close picture"
            className="flex h-full w-full cursor-zoom-out items-center justify-center p-[2vmin]"
          >
            {large ?? <img src={src} alt={alt} className="h-full w-full object-contain" />}
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

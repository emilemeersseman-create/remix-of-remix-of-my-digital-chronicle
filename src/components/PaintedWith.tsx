/** Says whose portraits the painter was given for a scene. */
export function PaintedWith({ names }: { names?: string[] }) {
  if (!names) return null;
  return (
    <p className="mt-2 text-xs text-muted-foreground">
      {names.length > 0
        ? `Painted with the ${names.length === 1 ? "portrait" : "portraits"} of ${new Intl.ListFormat("en").format(names)}.`
        : "Painted without portraits, because nobody in this scene has one the painter may use."}
    </p>
  );
}

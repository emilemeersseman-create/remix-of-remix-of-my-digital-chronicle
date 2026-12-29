/** Pictures on the clipboard, when that is what was pasted. Text from Word or Excel also carries a picture of itself, and stays text. */
export function pastedPictures(e: React.ClipboardEvent): File[] {
  if (e.clipboardData.getData("text/plain").trim()) return [];
  const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
  if (files.length) e.preventDefault();
  return files;
}

/** A short mark that tells pictures apart. */
export function pictureMark(image: string): string {
  let hash = 5381;
  for (let i = 0; i < image.length; i++) hash = (hash * 33 + image.charCodeAt(i)) >>> 0;
  return hash.toString(16).padStart(8, "0");
}

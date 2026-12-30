// The browser's own full screen, for the story as a film. Where a browser refuses it,
// as inside the Lovable preview, the film still fills the page.

export function fillScreen() {
  const page = document.documentElement;
  if (!document.fullscreenElement) void page.requestFullscreen?.().catch(() => {});
}

export function leaveScreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}

/** Hear when the player leaves full screen, for instance with Escape. */
export function onLeftScreen(left: () => void): () => void {
  const listen = () => {
    if (!document.fullscreenElement) left();
  };
  document.addEventListener("fullscreenchange", listen);
  return () => document.removeEventListener("fullscreenchange", listen);
}

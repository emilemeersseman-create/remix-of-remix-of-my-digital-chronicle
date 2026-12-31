import { createServerFn } from "@tanstack/react-start";
import { googleKey, openRouterKey } from "./gateway";

/** Which of the player's own keys are set up. The keys themselves never leave the server. */
export const ownKeys = createServerFn({ method: "GET" }).handler(() => ({
  google: !!googleKey(),
  openrouter: !!openRouterKey(),
}));

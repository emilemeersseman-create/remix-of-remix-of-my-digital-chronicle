import { createServerFn } from "@tanstack/react-start";
import { googleKey } from "./gateway";

/** Whether the player's own Google key is set up. The key itself never leaves the server. */
export const hasOwnKey = createServerFn({ method: "GET" }).handler(() => ({
  ready: !!googleKey(),
}));

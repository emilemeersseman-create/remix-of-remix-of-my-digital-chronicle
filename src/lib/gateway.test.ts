import { it } from "node:test";
import assert from "node:assert/strict";
import { withLowEffort } from "./gateway.ts";

it("asks for little thinking, and goes on without when that is refused", async () => {
  const sent: unknown[] = [];
  const gateway = (refuse: boolean) => async (extra: object) => {
    sent.push(extra);
    return new Response("", { status: refuse && "reasoning_effort" in extra ? 400 : 200 });
  };
  assert.equal((await withLowEffort(gateway(false))).status, 200);
  assert.equal((await withLowEffort(gateway(true))).status, 200);
  assert.deepEqual(sent, [{ reasoning_effort: "low" }, { reasoning_effort: "low" }, {}]);
});

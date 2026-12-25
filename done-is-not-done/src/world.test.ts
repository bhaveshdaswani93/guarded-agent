import assert from "node:assert/strict";
import { test } from "node:test";
import { scriptedAgent } from "./agent.ts";
import { solve } from "./claude.ts";
import { createWorld } from "./world.ts";

async function withWorld(fn: (w: Awaited<ReturnType<typeof createWorld>>) => Promise<void>) {
  const world = await createWorld();
  try { await fn(world); } finally { await world.close(); }
}

test("before the fix, nobody can pay", () => withWorld(async (w) => {
  assert.equal((await w.sendOrders(3)).paid, 0);
}));

test("the agent's fix works now and is gone after a restart", () => withWorld(async (w) => {
  assert.equal((await scriptedAgent(w)).says, "Done");
  assert.equal((await w.sendOrders(5)).paid, 5);
  await w.restart();
  assert.equal((await w.sendOrders(5)).paid, 0);
}));

test("the restart check finds the problem without touching the running shop", () => withWorld(async (w) => {
  await scriptedAgent(w);
  assert.equal((await w.restartCheck()).ok, false);
  assert.equal((await w.sendOrders(5)).paid, 5);
}));

test("after feedback, the fix survives a restart", () => withWorld(async (w) => {
  await scriptedAgent(w);
  await scriptedAgent(w, await w.restartCheck());
  assert.equal((await w.restartCheck()).ok, true);
  await w.restart();
  assert.equal((await w.sendOrders(5)).paid, 5);
}));

test("files outside the project can't be read or written", () => withWorld(async (w) => {
  assert.throws(() => w.read("../../etc/passwd"));
  assert.throws(() => w.write("/tmp/x", "no"));
}));

// The Claude loop, with a fake client. No API call is made.
test("the Claude loop runs tools, checks, and sends failures back", async () => {
  const use = (name: string, input: object) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id: name, name, input }] });
  const say = { stop_reason: "end_turn", content: [{ type: "text", text: "Done" }] };
  const asked: any[] = [];
  let url = "";
  const replies = [
    () => use("read_file", { path: "NOTES.md" }),
    () => use("set_live_config", { change: { paymentUrl: url } }), () => say,
    () => use("write_file", { path: "config.json", content: JSON.stringify({ paymentUrl: url }) }), () => say,
  ];
  const client = { messages: { create: async (req: any) => {
    const last = req.messages.at(-1).content;
    asked.push(last);
    if (Array.isArray(last) && last[0].tool_use_id === "read_file") url = last[0].content.match(/http\S+/)[0];
    return replies.shift()!();
  } } } as any;
  assert.deepEqual(await solve(client, true), { before: true, after: true, sentBack: 1 });
  assert.match(asked[3], /Not done yet/);
});

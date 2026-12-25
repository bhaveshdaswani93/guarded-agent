// A SCRIPTED stand-in for an AI agent. It fixes the running shop, tests it, and
// says "Done". It forgets to save the fix in config.json, until a failed check
// is sent back to it.
import type { Check } from "./types.ts";
import type { World } from "./world.ts";

export async function scriptedAgent(world: World, feedback?: Check) {
  const paymentUrl = world.read("NOTES.md").match(/http\S+/)![0];
  let step: string;
  if (!feedback) {
    await world.liveConfig({ paymentUrl });
    step = "fixes the running shop";
  } else {
    world.write("config.json", JSON.stringify({ paymentUrl }, null, 2) + "\n");
    step = "saves the fix in config.json";
  }
  const test = await world.runTest();
  return { step, test, says: test.ok ? "Done" : "Not done" };
}

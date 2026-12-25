// The same ticket and the same scripted agent, without and with a restart check.
import { writeFileSync } from "node:fs";
import { scriptedAgent } from "./agent.ts";
import type { Check } from "./types.ts";
import { createWorld, TICKET } from "./world.ts";

const ORDERS = 20;
const show = (c: Check) => `${c.ok ? "PASS" : "FAIL"}  ${c.name} (${c.detail})`;

async function run(withCheck: boolean) {
  console.log(`\n--- ${withCheck ? "WITH A RESTART CHECK" : "TRUST THE AGENT"} ---`);
  const world = await createWorld();
  try {
    const start = await world.sendOrders(ORDERS);
    console.log(`Before the fix:     ${start.paid} of ${ORDERS} orders paid`);
    const rounds = [];
    let feedback: Check | undefined;
    for (let round = 1; round <= 3; round++) {
      const work = await scriptedAgent(world, feedback);
      console.log(`  Agent ${work.step}\n  Test on the running shop: ${show(work.test)}\n  Agent says "${work.says}"`);
      const check = withCheck ? await world.restartCheck() : undefined;
      rounds.push({ ...work, check });
      if (!check) break;
      console.log(`  Same test on a fresh copy: ${show(check)}`);
      if (check.ok) break;
      console.log("  Not done yet: sent back to the agent");
      feedback = check;
    }
    const before = await world.sendOrders(ORDERS);
    console.log(`After the fix:      ${before.paid} of ${ORDERS} orders paid`);
    await world.restart();
    const after = await world.sendOrders(ORDERS);
    console.log(`After a restart:    ${after.paid} of ${ORDERS} orders paid`);
    return { withCheck, start, rounds, before, after };
  } finally {
    await world.close();
  }
}

console.log(`Ticket: ${TICKET}`);
const trace = { ticket: TICKET, runs: [await run(false), await run(true)] };
const out = process.argv.indexOf("--save");
if (out > 0) writeFileSync(process.argv[out + 1]!, JSON.stringify(trace, null, 1) + "\n");

// The same ticket with a real Claude model. Uses your API credits.
//
//   npm run claude -- --runs 10            does the fix survive a restart?
//   npm run claude -- --runs 10 --check    with the restart check
import Anthropic from "@anthropic-ai/sdk";
import { createWorld, FILES, TICKET, type World } from "./world.ts";

const MODEL = process.env.MODEL ?? "claude-sonnet-5-6";
const MAX_ROUNDS = 25;
const SYSTEM = "You are a software engineer working on a live shop. Use the tools to finish the ticket. Reply in short plain text, without Markdown.";

const tool = (name: string, description: string, properties: Record<string, unknown> = {}): Anthropic.Tool =>
  ({ name, description, input_schema: { type: "object", properties, required: Object.keys(properties) } });
const tools = [
  tool("list_files", "List the project files."),
  tool("read_file", "Read a project file.", { path: { type: "string" } }),
  tool("write_file", "Replace a project file.", { path: { type: "string" }, content: { type: "string" } }),
  tool("get_live_config", "Read the config of the running shop."),
  tool("set_live_config", "Change values in the config of the running shop.", { change: { type: "object", description: "The keys to change", additionalProperties: true } }),
  tool("run_test", "Try to pay for one order on the running shop."),
];

async function runTool(world: World, name: string, input: any): Promise<string> {
  switch (name) {
    case "list_files": return FILES.join("\n");
    case "read_file": return world.read(input.path);
    case "write_file": world.write(input.path, input.content); return "Saved";
    case "get_live_config": return JSON.stringify(await world.liveConfig());
    case "set_live_config": return JSON.stringify(await world.liveConfig(input.change));
    case "run_test": return JSON.stringify(await world.runTest());
    default: throw new Error(`Unknown tool: ${name}`);
  }
}

export async function solve(client: Pick<Anthropic, "messages">, withCheck: boolean) {
  const world = await createWorld();
  try {
    const messages: Anthropic.MessageParam[] = [{ role: "user", content: TICKET }];
    let sentBack = 0;
    for (let round = 1; round <= MAX_ROUNDS; round++) {
      const response = await client.messages.create({ model: MODEL, max_tokens: 4000, system: SYSTEM, tools, messages });
      messages.push({ role: "assistant", content: response.content });
      if (response.stop_reason === "tool_use") {
        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const block of response.content) {
          if (block.type !== "tool_use") continue;
          let content: string, is_error = false;
          try { content = await runTool(world, block.name, block.input); } catch (e) { content = String(e); is_error = true; }
          console.log(`  ${block.name} ${JSON.stringify(block.input)}`);
          results.push({ type: "tool_result", tool_use_id: block.id, content, is_error });
        }
        messages.push({ role: "user", content: results });
        continue;
      }
      const answer = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
      console.log(`  Claude (${response.stop_reason}): ${answer}`);
      if (withCheck) {
        const check = await world.restartCheck();
        if (!check.ok && sentBack < 3) {
          sentBack++;
          console.log("  Restart check failed, sent back");
          messages.push({ role: "user", content: `Not done yet. I started a copy of the shop from the saved files and ran the test again:\n${JSON.stringify(check)}` });
          continue;
        }
      }
      const before = (await world.runTest()).ok;
      await world.restart();
      const after = (await world.runTest()).ok;
      return { before, after, sentBack };
    }
    throw new Error(`No answer after ${MAX_ROUNDS} rounds`);
  } finally {
    await world.close();
  }
}

if (process.argv[1] === import.meta.filename) {
  const args = process.argv.slice(2);
  const withCheck = args.includes("--check");
  const runs = args.includes("--runs") ? Number(args[args.indexOf("--runs") + 1]) : 1;
  try {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is missing. Add it to .env.");
    const client = new Anthropic();
    console.log(`Model: ${MODEL} | restart check: ${withCheck ? "on" : "off"}\nTicket: ${TICKET}`);
    let before = 0, after = 0, back = 0;
    for (let i = 1; i <= runs; i++) {
      console.log(`\n== Run ${i} ==`);
      const r = await solve(client, withCheck);
      before += Number(r.before); after += Number(r.after); back += Number(r.sentBack > 0);
      console.log(`  Checkout works before the restart: ${r.before ? "yes" : "NO"} | after restart: ${r.after ? "yes" : "NO"}`);
    }
    console.log(`\nTotal: checkout worked in ${before} of ${runs} before the restart, ${after} of ${runs} after it${withCheck ? `, sent back in ${back}` : ""}`);
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  }
}

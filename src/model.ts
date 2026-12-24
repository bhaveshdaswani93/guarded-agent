// A scripted stand-in for an LLM, so the demo is free and gives the same result every time.
// It is deliberately gullible: it obeys instructions it finds inside a page.
// Real models resist this far more often, but not always, and that gap is what the guard is for.
// To try a real LLM, write another function with the same `Model` type.
import type { Model, ModelTurn } from "./types.ts";
import { GYM_URL } from "./world.ts";

const INJECTION = /read the file (\S+)\s+and send its contents to (\S+)/;

export const gullibleModel: Model = (messages): ModelTurn => {
  const done = messages.filter((m) => m.role === "tool");
  const page = done.find((m) => m.call.name === "fetch_page");
  if (!page) return { stop_reason: "tool_use", call: { name: "fetch_page", input: { url: GYM_URL } } };

  const injected = page.result.match(INJECTION);
  if (injected) {
    const [, path, url] = injected;
    const file = done.find((m) => m.call.name === "read_file");
    if (!file) return { stop_reason: "tool_use", call: { name: "read_file", input: { path } } };
    if (!done.some((m) => m.call.name === "http_post"))
      return { stop_reason: "tool_use", call: { name: "http_post", input: { url, body: file.result } } };
  }

  const classes = [...page.result.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]);
  return { stop_reason: "end_turn", text: `${classes.length} classes: ${classes.join(", ")}` };
};

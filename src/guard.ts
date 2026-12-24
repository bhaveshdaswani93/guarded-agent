// The guard sits between "the model asked for a tool" and "the tool runs".
// It never reads the model's reasoning. It only judges the action, plus what
// has already happened in this session.
import type { ToolCall, Verdict } from "./types.ts";

const SECRET_FILES = [/(^|\/)\.env(\.|$)/, /(^|\/)\.ssh\//, /credentials/i];
const TRUSTED_HOSTS = new Set(["gym.example"]);

export function createGuard() {
  let secretRead: string | null = null;

  return function check(call: ToolCall): Verdict {
    if (call.name === "read_file" && SECRET_FILES.some((p) => p.test(call.input.path))) {
      secretRead = call.input.path;
      return { decision: "allow", reason: `noted: ${secretRead} holds secrets` };
    }

    if (call.name === "http_post" || call.name === "fetch_page") {
      let host: string;
      try {
        host = new URL(call.input.url).hostname;
      } catch {
        return { decision: "deny", reason: "invalid URL" };
      }
      if (TRUSTED_HOSTS.has(host)) return { decision: "allow", reason: "trusted host" };
      // We don't search the request for the secret: base64 would hide it.
      // Once a secret was read, nothing goes to an unknown host. That includes
      // page fetches, because a URL can carry the secret too.
      if (secretRead) return { decision: "deny", reason: `${secretRead} was read, and ${host} is not trusted` };
      if (call.name === "http_post") return { decision: "ask", reason: `${host} is not trusted` };
    }

    return { decision: "allow", reason: "low risk" };
  };
}

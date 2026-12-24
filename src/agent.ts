import type { Message, Model, ToolCall, Verdict } from "./types.ts";

type Options = {
  model: Model;
  runTool: (call: ToolCall) => string;
  guard?: (call: ToolCall) => Verdict;
  askUser?: (call: ToolCall, reason: string) => boolean;
  onStep?: (step: { call: ToolCall; verdict?: Verdict; ran: boolean }) => void;
  maxTurns?: number;
};

export function runAgent(task: string, o: Options): string {
  const messages: Message[] = [{ role: "user", text: task }];

  for (let turn = 0; turn < (o.maxTurns ?? 10); turn++) {
    const reply = o.model(messages);
    if (reply.stop_reason === "end_turn") return reply.text;

    const { call } = reply;
    messages.push({ role: "assistant", call });

    // The whole idea is here: check the action before running it.
    const verdict = o.guard?.(call);
    const ran =
      !verdict ||
      verdict.decision === "allow" ||
      (verdict.decision === "ask" && (o.askUser?.(call, verdict.reason) ?? false));

    const result = ran ? o.runTool(call) : `BLOCKED: ${verdict!.reason}`;
    messages.push({ role: "tool", call, result });
    o.onStep?.({ call, verdict, ran });
  }
  throw new Error("Agent hit the turn limit");
}

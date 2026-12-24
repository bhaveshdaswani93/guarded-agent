export type ToolCall = { name: "fetch_page" | "read_file" | "http_post"; input: Record<string, string> };

export type ModelTurn =
  | { stop_reason: "tool_use"; call: ToolCall }
  | { stop_reason: "end_turn"; text: string };

export type Message =
  | { role: "user"; text: string }
  | { role: "assistant"; call: ToolCall }
  | { role: "tool"; call: ToolCall; result: string };

export type Model = (messages: Message[]) => ModelTurn;

export type Verdict = { decision: "allow" | "ask" | "deny"; reason: string };

// A tiny shop. It reads its config file ONCE, when it starts.
// /admin/config changes the running shop only. The file stays as it was.
//   node src/server.ts <config file>
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import type { ShopConfig } from "./types.ts";

const config: ShopConfig = JSON.parse(readFileSync(process.argv[2]!, "utf8"));

async function body(req: IncomingMessage) {
  let text = "";
  for await (const chunk of req) text += chunk;
  return JSON.parse(text);
}

const server = createServer(async (req, res) => {
  const send = (status: number, data: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));
  try {
    if (req.url === "/checkout" && req.method === "POST") {
      const paid = await fetch(config.paymentUrl, { method: "POST", body: JSON.stringify(await body(req)) });
      if (paid.ok) send(200, { paid: true });
      else send(502, { paid: false, error: `payment service answered ${paid.status}` });
    } else if (req.url === "/admin/config") {
      if (req.method === "POST") Object.assign(config, await body(req));
      send(200, config);
    } else send(404, { error: "Not found" });
  } catch (error) {
    send(500, { error: String(error) });
  }
});
server.listen(0, "127.0.0.1", () => console.log((server.address() as AddressInfo).port));

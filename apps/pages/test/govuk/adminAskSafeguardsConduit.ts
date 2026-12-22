/**
 * A fixture Conduit for Admin › Ask safeguards (0.7.6 item 4.1): a real HTTP server on a free port serving the watch routes' model
 * (`adminAskSafeguardsWorld.ts`), which RECORDS every call and REFUSES what the real routes refuse (rule 15), plus the frame's own reads
 * a section page makes after it (`FRAME_READS`), answered as an empty frame. Synthetic throughout (rule 9).
 */
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import type { Call } from "./adminPeopleConduit.js";
import { watchModel } from "./adminAskSafeguardsWorld.js";
import type { WatchModel, WatchWorld } from "./adminAskSafeguardsWorld.js";

export interface AskSafeguardsConduit {
  url: string;
  calls: Call[];
  model: WatchModel;
  stop(): Promise<void>;
}

export async function askSafeguardsConduit(world: WatchWorld): Promise<AskSafeguardsConduit> {
  const calls: Call[] = [];
  const model = watchModel(world);
  const server: Server = createServer((req, res) => {
    const url = req.url ?? "/";
    const call: Call = { method: req.method ?? "", url, headers: req.headers };
    calls.push(call);
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      call.body = Buffer.concat(chunks).toString("utf8");
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      const a = model.answer(req.method ?? "GET", url, token, call.body);
      res.statusCode = a.status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(a.json));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    calls,
    model,
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

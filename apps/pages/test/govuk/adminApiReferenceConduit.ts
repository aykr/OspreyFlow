/**
 * A fixture Conduit for Admin › API reference (0.7.6 item API-1): a real HTTP server on a free port serving the route's model
 * (`adminApiReferenceWorld.ts`), which RECORDS every call and REFUSES what the real route refuses (rule 15). Synthetic throughout (rule 9).
 */
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import { referenceModel } from "./adminApiReferenceWorld.js";
import type { ReferenceModel, ReferenceWorld } from "./adminApiReferenceWorld.js";

export interface ReferenceConduit {
  url: string;
  model: ReferenceModel;
  stop(): Promise<void>;
}

export async function referenceConduit(world: ReferenceWorld): Promise<ReferenceConduit> {
  const model = referenceModel(world);
  const server: Server = createServer((req, res) => {
    const header = req.headers["authorization"];
    const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
    const a = model.answer(req.method ?? "GET", req.url ?? "/", token);
    res.statusCode = a.status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(a.json));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, model, stop: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

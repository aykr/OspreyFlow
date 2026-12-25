/**
 * The pages server started for the GOV.UK tree against `everythingConduit.ts`, for the keyboard and scripts-off specs of Search results'
 * Everything you can open (W15; scenario SP25). Two synthetic cases the person may open, one they may not, and a person whose three
 * records are probably one person.
 */
import type { Page } from "@playwright/test";

import type { Assets } from "./helpServer.js";
import { everythingConduit } from "./everythingConduit.js";
import type { EverythingConduit } from "./everythingConduit.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { main } from "../../server/start.js";
import type { Running } from "../../server/start.js";
import { generateSecret } from "../support/secret.js";
import { bearer } from "../support/studioWorld.js";

const UNIT = "keyboard-unit";

export async function withEverything(assets: Assets, run: (base: string, conduit: EverythingConduit) => Promise<void>): Promise<void> {
  const token = bearer();
  const conduit = await everythingConduit({
    // INT's read of W15, low 3 (R54): a reader as an Analyst is, with work_graph too, so the names and cases are links to follow.
    readers: [{ token, unit: UNIT, rights: ["search_records", "work_graph"], levels: { "k-quay": "author", "k-gate": "viewer" }, clearance: 1 }],
    cases: [
      { id: "k-quay", name: "Quay berths", owning_unit: UNIT, datasets: [{ id: "ds-quay", name: "Quay ledger" }] },
      { id: "k-gate", name: "Berth gate watch", owning_unit: UNIT, datasets: [{ id: "ds-gate", name: "Gate camera log" }] },
      { id: "k-closed", name: "Berth closed inquiry", owning_unit: UNIT, datasets: [{ id: "ds-closed", name: "Closed ledger" }] },
    ],
    hits: [
      {
        records: [
          { id: "nd-sam-1", type: "Person", properties: { family_name: "Berthold", given_names: "Sam" } },
          { id: "nd-sam-2", type: "Person", properties: { name: "S Berthold" } },
        ],
        type: "Person",
        why: "Every word of the name",
        datasets: ["ds-quay", "ds-gate"],
        clearance: 1,
        terms: ["berth"],
      },
      { records: [{ id: "nd-phone", type: "Phone", properties: { e164: "+447700900111" } }], type: "Phone", why: "Subscriber's name", datasets: ["ds-gate"], clearance: 1, terms: ["berth"] },
      { records: [{ id: "nd-closed", type: "Person", properties: { family_name: "Berthold", given_names: "Hidden" } }], type: "Person", why: "Every word of the name", datasets: ["ds-closed"], clearance: 1, terms: ["berth"] },
    ],
  });
  const io = { log: () => undefined, error: () => undefined, exit: () => undefined };
  const running: Running | undefined = await main(
    {
      OSPREY_PAGES_PORT: "0",
      OSPREY_PAGES_SESSION_SECRET: generateSecret(48),
      OSPREY_PAGES_TREE: "govuk",
      OSPREY_PAGES_CONDUIT_URL: conduit.url,
      OSPREY_PAGES_PUBLIC_ORIGIN: "https://osprey.test",
    },
    io,
    {
      store: new MemorySessionStore(),
      host: "127.0.0.1",
      assets,
      identityProvider: {
        async signIn() {
          return { subject: "sub-keyboard", displayName: "Alex Example", accessToken: token, refreshToken: "not-used", idpSessionExpiresAt: Date.now() + 3_600_000 };
        },
      },
    },
  );
  if (!running) throw new Error("the pages server did not start");
  try {
    await run(`http://127.0.0.1:${running.port}`, conduit);
  } finally {
    await running.stop();
    await conduit.stop();
  }
}

export async function openEverything(page: Page, base: string, path: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${path}`);
}

/** The bodies of the searches the fixture Conduit was asked, in order. */
export const everythingSearches = (conduit: EverythingConduit): unknown[] => conduit.calls.flatMap((call) => (call.url.split("?")[0] === "/v1/search" ? [JSON.parse(call.body) as unknown] : []));

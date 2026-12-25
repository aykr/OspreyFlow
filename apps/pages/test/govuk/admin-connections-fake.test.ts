// P3 (0.7.7; INT's review 008, point 5): the Admin › Connections fake reads a repeated `view` as the real route does, the last one
// given (`test_connections_kept_route.py::test_a_repeated_view_is_read_as_the_last_one_given` holds the real route to the same two
// requests). Rule 15: a fake that answers differently from the route proves nothing about the page.
import { afterEach, describe, expect, it } from "vitest";

import { ADMINISTER_SYSTEM, connectionsConduit } from "./adminConnectionsConduit.js";
import type { ConnectionsConduit } from "./adminConnectionsConduit.js";

let conduit: ConnectionsConduit | undefined;
afterEach(async () => {
  await conduit?.stop();
  conduit = undefined;
});

describe("the connections fake, as the real route", () => {
  it("CXF1: a repeated view is the last one given", async () => {
    conduit = await connectionsConduit({ readers: [{ token: "tok-cxf1", rights: [ADMINISTER_SYSTEM] }], connections: [] });
    const base = conduit.url;
    const ask = async (query: string): Promise<number> =>
      (await fetch(base + "/v1/ingest/connections?" + query, { headers: { Authorization: "Bearer tok-cxf1" } })).status;
    expect(await ask("view=register&view=administer")).toBe(200);
    expect(await ask("view=administer&view=register")).toBe(403);
  });
});

// The adviser's 051 point 3: where a page of Admin, Reports or Load data asked the door for its Conduit client after checking the
// person is signed in, it once cast the answer (`as Conduit`); it now guards it, as seat 4's pages do, so a door that gave no
// client is the page's own answer, never a crash. The guard is unreachable through the real door (nothing is awaited between
// the check and the door's answer), so this test stands a door in front of the real one that gives no client at all.
//
// What a mistake would do, and the case that catches it (rule 12):
// - a cast back in place of the guard: the page calls `undefined` and the app answers 500   -> NC1, for each page
//   (shown red with the cast put back in `trends.ts`)
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../server/door.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../server/door.js")>();
  return {
    ...actual,
    requestContext: (req: Parameters<typeof actual.requestContext>[0]) => {
      const real = actual.requestContext(req);
      return {
        signedIn: real.signedIn,
        displayName: real.displayName,
        subject: real.subject,
        csrfToken: real.csrfToken,
        pageState: real.pageState,
        conduit: async () => undefined,
        conduitWhenAsked: () => undefined,
        readUploadForm: real.readUploadForm,
        formUpload: real.formUpload,
        heldFolders: real.heldFolders,
      };
    },
  };
});

const { createApp } = await import("../../server/app.js");
const { PAGES } = await import("../../server/pageList.js");
const { MemorySessionStore } = await import("../../areas/shell/server/sessionStore.js");
const { testClock } = await import("../support/clock.js");
const { request, signIn } = await import("../support/http.js");
const { generateSecret } = await import("../support/secret.js");
const { bearer, providerFor } = await import("../support/studioWorld.js");

const stores: { close(): void }[] = [];
afterEach(() => {
  while (stores.length > 0) stores.pop()?.close();
});

/** The pages each guard is in, asked as a signed-in person (each needs nothing of the Conduit before its client). */
const ASKED: [string, string][] = [
  ["Reports: report canvas", "/reports/canvas?case=c-1"],
  ["Reports: published", "/reports/published?case=c-1"],
  ["Reports: data feeds", "/reports/data-feeds?case=c-1"],
  ["Reports: trends", "/reports/trends?case=c-1"],
  ["Admin", "/admin"],
  ["Load data: pipelines", "/studio/pipelines"],
  ["Load data: the Studio's frame", "/studio"],
];

describe("a door that gives no Conduit client (051 point 3)", () => {
  it("NC1: each guarded page gives its own answer, never a crash", async () => {
    const store = new MemorySessionStore({ clock: testClock() });
    stores.push(store);
    const app = createApp({
      store,
      identityProvider: providerFor(bearer()),
      sessionSecret: generateSecret(48),
      pages: PAGES,
      tree: "govuk",
      // Never reached: the door here gives no client.
      forward: { conduitUrl: "http://127.0.0.1:9", bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 1 },
      log: () => undefined,
    });
    const signed = await signIn(app);
    const answers: string[] = [];
    for (const [name, path] of ASKED) {
      const res = await request(app).get(path).set("Cookie", signed.cookie);
      answers.push(`${name}: ${res.status}`);
    }
    expect(answers).toEqual(ASKED.map(([name]) => `${name}: ${name === "Reports: data feeds" ? 502 : 503}`));
  });
});

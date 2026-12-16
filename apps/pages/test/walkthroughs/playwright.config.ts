import { tmpdir } from "node:os";
import { join } from "node:path";

import { defineConfig } from "@playwright/test";

import { SESSION_FILE } from "./fixtures.js";

// The pack walkthroughs (owner ruling R200, 9 December 2026): Chromium against a fresh deployment seeded with the three demo packs,
// behaviour only (`checks.ts`: each step loads, its key elements are found by role or label, no 5xx, no console error; no pixels).
//   * `sign-in`: signs in once as the demo analyst and keeps the session (`sign-in.setup.ts`); the walkthroughs depend on it.
//   * `walkthroughs`: one spec per pack (`packs/`): its steps file (`steps/<pack>.json`), and for HMP and Operation Ledger the case walk
//     lifted from the owner's visual sweep (`case-walk.ts`, its known faults strict `test.fail`). The deployment is
//     `OSPREY_WALK_ORIGIN`, the account `OSPREY_WALK_USER` and `OSPREY_WALK_PASSWORD`, all set by CI's `pack-walkthroughs` job.
//     `npm run test:walkthroughs`.
//   * `selftest`: the checks shown red on planted faults, on a plain local server, no stack (rule 15). `npm run test:walkthroughs:selftest`.
// A local-lite deployment serves its own certificate authority's certificates, which the runner's Chromium does not trust: the
// walkthroughs check behaviour, not the certificate, so HTTPS errors are ignored there.
const deployment = { baseURL: process.env["OSPREY_WALK_ORIGIN"], ignoreHTTPSErrors: true };

export default defineConfig({
  testDir: ".",
  timeout: 120_000,
  workers: 1,
  retries: 0,
  // Results go to the machine's temporary folder, never into the checkout.
  outputDir: join(tmpdir(), "ospreyflow-pages-walkthroughs-results"),
  use: { locale: "en-GB", browserName: "chromium", screenshot: "off", trace: "off" },
  projects: [
    { name: "sign-in", testMatch: /sign-in\.setup\.ts$/, use: deployment },
    {
      name: "walkthroughs",
      testMatch: /packs\/.*\.spec\.ts$/,
      dependencies: ["sign-in"],
      use: { ...deployment, storageState: SESSION_FILE },
    },
    { name: "selftest", testMatch: /selftest\/.*\.spec\.ts$/ },
    // The Prison Intelligence walkthrough's pictures and clips (DEMO_GUIDE.md part 1), run by `scripts/capture_walkthrough.py`: the
    // three demo personas sign in once (`capture-sign-in.setup.ts`), then the capture plays the shot list (`capture.spec.ts`).
    { name: "capture-sign-in", testMatch: /capture-sign-in\.setup\.ts$/, use: deployment },
    // No step of the capture waits without limit (W6): one that would fails its own shot into failed.json, and the chapters go on.
    {
      name: "capture",
      testMatch: /capture\.spec\.ts$/,
      dependencies: ["capture-sign-in"],
      use: { ...deployment, actionTimeout: 15_000, navigationTimeout: 30_000 },
    },
    // The demo's settings, made through its pages (cowork 013): run by `scripts/capture_walkthrough.py --settings`, on sweep alone.
    { name: "settings", testMatch: /settings\.spec\.ts$/, dependencies: ["capture-sign-in"], use: deployment },
  ],
});

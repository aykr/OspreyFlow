// The Pipeline editor's folds to prototype v9.2 by keyboard alone, scripts on (hand-off 097 point 3; D-288; `CLAUDE.md` rule 13), and
// their place at 1440: `../pipelineBoxFoldWalk.ts`.
import { test } from "@playwright/test";

import { editor, startEditorService } from "../../support/pipelineEditorConduit.js";
import { ALL_RIGHTS } from "../../support/studioWorld.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { boxFoldLayout, boxFoldWalk } from "../pipelineBoxFoldWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
  await context.addInitScript(() => window.sessionStorage.clear());
});

const person = () => editor({ rights: [...ALL_RIGHTS, "verify_pipelines", "write_sql_transforms"] });

test("BF1 (v9.2): by keyboard alone, Fold every box in the bar and each box's own fold in its title, each a button with aria-expanded; folded content is no tab stop", async ({ page }) => {
  const s = await startEditorService(assets, person());
  try {
    await boxFoldWalk(page, s.base);
  } finally {
    await s.stop();
  }
});

test("BF2 (v9.2, 1440): each fold sits in its box's title row at the right, and a folded box's one line under its title, inside it", async ({ page }) => {
  const s = await startEditorService(assets, person());
  try {
    await boxFoldLayout(page, s.base);
  } finally {
    await s.stop();
  }
});

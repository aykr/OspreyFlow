// Editing a pipeline by form on the GOV.UK tree with scripts switched off (slice IS4c1; ADR-152 decision 6 and invariant I4;
// `CLAUDE.md` rule 13; scenario PE16): the same walk as `../keyboard/pipeline-editing.spec.ts`, because every action is a form.
import { expect, test } from "@playwright/test";

import { DATASET, PIPELINE_ID, editor, startEditorService } from "../../support/pipelineEditorConduit.js";
import { ALL_RIGHTS } from "../../support/studioWorld.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { actionsWalk, editingWalk, joiningWalk, sqlWalk, targetsWalk } from "../pipelineEditingWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("editing a pipeline by form, with scripts switched off", () => {
  test("PE16: the same editing walk with scripts switched off", async ({ page }) => {
    const s = await startEditorService(assets);
    try {
      await editingWalk(page, s.base);
    } finally {
      await s.stop();
    }
  });

  test("PE30: the same Join and line walk with scripts switched off", async ({ page }) => {
    const s = await startEditorService(assets);
    try {
      await joiningWalk(page, s.base);
    } finally {
      await s.stop();
    }
  });

  test("PE45: the same items and links walk with scripts switched off", async ({ page }) => {
    const s = await startEditorService(assets);
    try {
      await targetsWalk(page, s.base);
    } finally {
      await s.stop();
    }
  });

  test("PE56: the same SQL walk with scripts switched off", async ({ page }) => {
    const s = await startEditorService(assets, editor({ rights: [...ALL_RIGHTS, "verify_pipelines", "write_sql_transforms"] }));
    try {
      await sqlWalk(page, s.base);
    } finally {
      await s.stop();
    }
  });

  test("PE66: the same Test and Deploy walk with scripts switched off", async ({ page }) => {
    const s = await startEditorService(assets);
    try {
      await actionsWalk(page, s.base);
    } finally {
      await s.stop();
    }
  });
});

// UX06, rule 13: with scripts off the "Change the pipeline by form" disclosure is drawn open, so the form work is whole without a press.
test.describe("the form disclosure with scripts switched off (UX06)", () => {
  test("UX06: details#pipeline-forms is open on arrival and holds Test and deploy, the grid and the Add form", async ({ page }) => {
    const s = await startEditorService(assets);
    try {
      await page.goto(`${s.base}/session/sign-in`);
      await page.goto(`${s.base}/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`);
      const fold = page.locator("details#pipeline-forms");
      await expect(fold).toHaveAttribute("open", "");
      await expect(fold.getByRole("heading", { name: "Test and deploy" })).toBeVisible();
      await expect(fold.locator("ol.pipeline-steps")).toBeVisible();
      await expect(fold.getByRole("button", { name: "Add", exact: true })).toBeVisible();
    } finally {
      await s.stop();
    }
  });
});

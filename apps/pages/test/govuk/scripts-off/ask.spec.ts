// The GOV.UK tree's Ask page with scripts switched off (slice GA1a; ADR-152 decision 6 and invariant I4; `CLAUDE.md` rule 13; scenario
// AC14): the same page, whole, its stops in order, and each action still does what it says, because the page needs no script. 0.7.6 P1,
// the page redesigned (F6's `askPanel` parts): the composer's two chips are native selects, Sources and the other folds native details,
// a source number a link to its row; every form posts. `../keyboard/ask.spec.ts` is the same walk with scripts on.
import { expect, test } from "@playwright/test";

import { ASK_FORM_WORDS } from "../../../server/views/askWords.js";

import { ASKED, ASK_ABOUT, ASK_PATH, ASK_TAB_ORDER_OFF, CASE_PATH, SHOWN_MARKER, SHOWN_MARKER_LINK, SHOWN_QUESTION, VIEW_NAME, VIEW_PATH, askTabOrder, conversationPath, openAsk, withAsk } from "../askServer.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { askWorld } from "../askConduit.js";
import type { Answer } from "../askConduit.js";
import { traceOf } from "../askTrace.js";
import { focusThenEnter } from "../focusThenEnter.js";

/** Tab until `target` has the focus (at most 80 stops), as a keyboard reader reaches it with no script (the review's S2, 03:46). */
async function tabUntil(page: import("@playwright/test").Page, target: import("@playwright/test").Locator): Promise<void> {
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the stop");
}

async function open(page: import("@playwright/test").Page, base: string, path: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${path}`);
}

/** The senior's answers, the second carrying its trace (AS-17), as the route sends a 0.7.6 answer. */
function traced(): Answer[] {
  const sent = askWorld().sent.senior;
  (sent[1] as Answer)["trace"] = traceOf();
  return sent;
}

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("the Ask page with scripts switched off", () => {
  test("AO1: every answer and its proposals are on the page, open, and the stops come in the same order", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await openAsk(page, base);
      expect(await askTabOrder(page)).toEqual(ASK_TAB_ORDER_OFF);
      // 0.7.6 P1: each answer on its conversation's own page, its words and its proposals open; Sources closed until opened.
      await open(page, base, conversationPath("q-documents"));
      for (const words of ["The ledger names berth four.", "proposed by the model, not yet reviewed", "Suggested by AI"]) {
        await expect(page.getByText(words).first()).toBeVisible();
      }
      await open(page, base, conversationPath("q-graph-in"));
      await expect(page.getByText("Left this service")).toBeVisible();
      await open(page, base, conversationPath("q-old"));
      await expect(page.getByText("The model that answered was not recorded.")).toBeVisible();
    });
  });

  test("AO2: the way back to the case works by Enter with no script", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await openAsk(page, base);
      await focusThenEnter(page, page.getByRole("link", { name: "Back to the case" }));
      await expect(page).toHaveURL(`${base}${CASE_PATH}`);
      // The case's page is About this case, its name the caption above the heading (R54).
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("About this case");
      await expect(page.locator("[data-case-caption]")).toHaveText("Harbour watch");
    });
  });

  // 0.7.6 P1 (items 3.1, 3.2; invariant I4): with no script the chips are selects and the composer a form: Ask completes, and lands on
  // the new answer's conversation.
  test("AO3: with no script, the chips are selects, and Ask returns to the answer's conversation with the answer", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await openAsk(page, base);
      await expect(page.getByRole("combobox", { name: "Model" })).toBeVisible();
      await page.getByRole("combobox", { name: "Reading" }).selectOption("help");
      await page.getByRole("textbox", { name: "Your question" }).focus();
      await page.keyboard.type(ASKED);
      await focusThenEnter(page, page.getByRole("button", { name: "Ask", exact: true }));
      await expect(page).toHaveURL(`${base}${conversationPath("q-asked")}`);
      await expect(page.getByRole("heading", { level: 2, name: ASKED })).toBeVisible();
      await expect(page.getByText("The lease ledger names Harbour Holdings as the tenant of unit seven from March.")).toBeVisible();
    });
  });

  // Slice GA1c (scenario AC44; invariant I4): with no script, Reject does its job.
  test("AO4: with no script, Reject on the pending proposal returns to its answer, which says rejected and has no buttons", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-documents"));
      await focusThenEnter(page, page.getByRole("button", { name: "Reject Person · MERCER, Dana · 82%" }));
      await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}#answer-2`);
      await expect(page.getByRole("main").getByRole("alert")).toContainText("Rejected: nothing was added to the case.");
      await expect(page.getByRole("button", { name: /^Reject/ })).toHaveCount(0);
    });
  });

  // Slice GA1d (scenario AC54 and AC56): FC1 (C-0154, Q1 (a)) took the view's conversation away, and its link with GR1d's list.
  test("AO5 (AC54, AC56): with no script, the case's page has no Ask about this view, and a view's conversation is the page of a path nothing serves", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${CASE_PATH}`);
      await expect(page.getByRole("link", { name: ASK_ABOUT })).toHaveCount(0);
      const gone = await page.goto(`${base}${VIEW_PATH}`);
      expect(gone?.status()).toBe(404);
      await expect(page.getByText(`Asked in the view “${VIEW_NAME}”`)).toHaveCount(0);
    });
  });

  // 0.7.6 P1 (item 3.2): with no script the side column's links and New conversation are plain links.
  test("AO6: with no script, another conversation and New conversation open by Enter", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-old"));
      await focusThenEnter(page, page.getByRole("link", { name: SHOWN_QUESTION }));
      await expect(page).toHaveURL(`${base}${conversationPath("q-graph-in")}`);
      await focusThenEnter(page, page.getByRole("link", { name: "New conversation" }));
      await expect(page).toHaveURL(`${base}${ASK_PATH}`);
    });
  });

  // Slice GA1e (scenario AC70): an answer's action with no script; past the cap the page's way back (R146 took Save as a view).
  test("AO7: with no script, past the cap the page offers no Save as a view, and its way back returns to the conversation", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-graph-in"));
      await expect(page.getByRole("button", { name: `Save as a view for “${SHOWN_QUESTION}”` })).toHaveCount(0);
      await tabUntil(page, page.getByRole("button", { name: `Show all on graph for “${SHOWN_QUESTION}”` }));
      await page.keyboard.press("Enter");
      await expect(page.getByRole("main")).toContainText("Nothing has been added.");
      await expect(page.getByRole("textbox", { name: `View name for “${SHOWN_QUESTION}”` })).toHaveCount(0);
      await tabUntil(page, page.getByRole("main").getByRole("link", { name: ASK_FORM_WORDS.toConversation }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}${ASK_PATH.replace(/[?]/g, "\\?")}`));
    }, { add_answer: askWorld().adding.cap as never });
  });

  test("AO8: with no script, Show all on graph lands on the live graph: the banner, then the sentence that the graph needs scripts", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-graph-in"));
      await focusThenEnter(page, page.getByRole("button", { name: `Show all on graph for “${SHOWN_QUESTION}”` }));
      await expect(page).toHaveURL(`${base}/cases/graph?case=c-harbour&answer=q-graph-in`);
      await expect(page.getByRole("status").first()).toHaveText("3 items put on the case's graph.");
      const text = (await page.getByRole("main").textContent()) ?? "";
      expect(text.indexOf("needs scripts")).toBeGreaterThan(text.indexOf("3 items put on the case's graph."));
    });
  });

  // 0.7.5 slice A3 (REQ-004, REQ-025; rule 13) and 0.7.6 P1 (item 3.4): with no script, Sources opens natively, its marker is a link, and
  // Show on the graph is a form that lands on the graph.
  test("AO9: with no script, the graph fact's marker opens what it stands for, and Show on the graph lands on the live graph naming it", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-graph-in"));
      const sources = page.locator("details[data-ask-sources]");
      await expect(sources).not.toHaveAttribute("open", /.*/);
      await focusThenEnter(page, sources.locator("summary"));
      await expect(sources).toHaveAttribute("open", /.*/);
      await focusThenEnter(page, page.getByRole("link", { name: SHOWN_MARKER_LINK }));
      await expect(page).toHaveURL(`${base}${ASK_PATH}&answer=q-graph-in&marker=g1#marker`);
      await focusThenEnter(page, page.getByRole("button", { name: "Show [G-1] on the graph" }));
      await expect(page).toHaveURL(`${base}/cases/graph?case=c-harbour`);
      await expect(page.getByRole("main")).toContainText(`${SHOWN_MARKER}: 3 items put on the case's graph.`);
    });
  });

  // 0.7.6 P1 (items 3.5, 3.11): with no script each fold under an answer is a native details element.
  test("AO10: with no script, How this was answered, its text and the checklist open by Enter, and say what the trace kept", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-documents"));
      const trace = page.locator("details[data-ask-trace]");
      await focusThenEnter(page, trace.locator("summary").first());
      await expect(trace.getByText("You, with the right to ask and Editor on this case")).toBeVisible();
      const asText = trace.locator("details[data-ask-as-text]");
      await focusThenEnter(page, asText.locator("summary"));
      await expect(asText.getByText("Leads to:")).toBeVisible();
      const checklist = page.locator("details[data-ask-checklist]");
      await focusThenEnter(page, checklist.locator("summary"));
      await expect(checklist.locator("[data-ask-safeguard='AS-17'] [data-ask-safeguard-state]")).toContainText("Met");
    }, { answer: { status: 200, body: traced() } });
  });

  // 0.7.6 P1 (item 3.2): with no script the follow-up carries its conversation in a hidden field.
  test("AO11: with no script, a follow-up in one's own conversation lands on it with the new turn", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-case"));
      await page.getByRole("textbox", { name: "Your question" }).focus();
      await page.keyboard.type(ASKED);
      await focusThenEnter(page, page.getByRole("button", { name: "Ask", exact: true }));
      await expect(page).toHaveURL(`${base}${conversationPath("q-case")}`);
      await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText(["Where is the Kestrel mentioned?", ASKED]);
    });
  });

  // 0.7.6 P1b (item 3.6): with no script Revise is a link to the server's form, the toggles are checkboxes, Ask again a form's button, and the
  // new version is drawn beside the old, each reachable by its tab link.
  test("AO12: with no script, Revise opens the form, a source is left out by its checkbox, and Ask again lands on the conversation with both versions", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-documents"));
      await focusThenEnter(page, page.getByRole("link", { name: "Revise", exact: true }));
      await expect(page).toHaveURL(new RegExp("&revise=q-documents#revise$"));
      await expect(page.getByRole("heading", { level: 3, name: "Revise, then ask again" })).toBeVisible();
      const source = page.getByRole("checkbox", { name: "a document with no title" });
      await expect(source).toBeChecked();
      await source.focus();
      await page.keyboard.press("Space");
      await expect(source).not.toBeChecked();
      await page.getByRole("textbox", { name: "What was wrong" }).focus();
      await page.keyboard.type("Wrong berth.");
      await focusThenEnter(page, page.getByRole("button", { name: "Ask again" }));
      await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}`);
      await expect(page.getByRole("link", { name: "Version 1" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Version 2 (revised)" })).toBeVisible();
      await expect(page.getByText("Revised by you.")).toBeVisible();
      await expect(page.getByText("noted: “Wrong berth.”")).toBeVisible();
    });
  });

  // 0.7.6 item 3.10: with no script Choose for a dossier is a link to the server's boxes, each a checkbox; the selection bar is drawn whatever
  // the count, its Send to a dossier the boxes' form's button; the send page is F7's plain page, its Send a form's button.
  test("AO13: with no script, Choose for a dossier, a box ticked, Send to a dossier, then Send: the conversation says it was sent", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-documents"));
      await focusThenEnter(page, page.getByRole("link", { name: "Choose for a dossier from the answer to “Which berths does the ledger name?”" }));
      await expect(page).toHaveURL(new RegExp("&choose=q-documents#choose$"));
      const bar = page.getByRole("region", { name: "Chosen for a dossier" });
      await expect(bar).toContainText("0 chosen");
      const box = page.getByRole("checkbox", { name: "Quay ledger, March · Document" });
      await box.focus();
      await page.keyboard.press("Space");
      await expect(box).toBeChecked();
      await focusThenEnter(page, bar.getByRole("button", { name: "Send to a dossier" }));
      await expect(page).toHaveURL(new RegExp("&choose=q-documents&box=d1&send=1$"));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Send chosen items to a dossier");
      await expect(page.getByText("The dossier takes at least the highest marking of what it cites:")).toBeVisible();
      await expect(page.getByRole("radio", { name: "Vance runs the handset supply on the quay" })).toBeChecked();
      await focusThenEnter(page, page.getByRole("button", { name: "Send", exact: true }));
      await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}#answer-2`);
      await expect(page.getByText("Sent to “Vance runs the handset supply on the quay”: added 1 item cited from an Ask AI answer.")).toBeVisible();
    });
  });
  // D-206: with no script Select is a checkbox sent with the answers' form, the bar is drawn whatever the count, and Cite in a dossier and Add
  // this drawing are links to the dialogs' plain pages, each Send a form's button.
  test("AO14: with no script, Select ticked, the bar's Send to a dossier, then Send: the conversation says the answer was cited", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-documents"));
      const bar = page.getByRole("region", { name: "Selected answers" });
      await expect(bar).toContainText("0 answers selected");
      const select = page.getByRole("checkbox", { name: "Select" });
      await select.focus();
      await page.keyboard.press("Space");
      await expect(select).toBeChecked();
      await focusThenEnter(page, bar.getByRole("button", { name: "Send to a dossier" }));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Send to a dossier");
      await expect(page.getByText("The dossier takes at least the highest marking of what it cites: OFFICIAL.")).toBeVisible();
      await focusThenEnter(page, page.getByRole("button", { name: "Send", exact: true }));
      await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}#answer-2`);
      await expect(page.getByText("Sent to “Vance runs the handset supply on the quay”: cited an Ask AI answer.")).toBeVisible();
    });
  });

  test("AO15: with no script, Cite in a dossier is its plain page; Send cites the answer", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-documents"));
      await focusThenEnter(page, page.getByRole("link", { name: "Cite in a dossier" }));
      await expect(page).toHaveURL(new RegExp("&cite=q-documents$"));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Send to a dossier");
      await focusThenEnter(page, page.getByRole("button", { name: "Send", exact: true }));
      await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}#answer-2`);
      await expect(page.getByText("Sent to “Vance runs the handset supply on the quay”: cited an Ask AI answer.")).toBeVisible();
    });
  });

  test("AO16: with no script, Add this drawing to a dossier is its plain page; Send cites the drawing", async ({ page }) => {
    const sent = askWorld().sent.senior;
    (sent[1] as Answer)["trace"] = traceOf();
    await withAsk(
      assets,
      async (base) => {
        await open(page, base, conversationPath("q-documents"));
        await focusThenEnter(page, page.getByRole("link", { name: "Add the drawing of the answer to “Which berths does the ledger name?” to a dossier" }));
        await expect(page).toHaveURL(new RegExp("&drawing=q-documents$"));
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Add this drawing to a dossier");
        await focusThenEnter(page, page.getByRole("button", { name: "Send", exact: true }));
        await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}#answer-2`);
        await expect(page.getByText("Sent to “Vance runs the handset supply on the quay”: cited the drawing of an Ask AI answer.")).toBeVisible();
      },
      { answer: { status: 200, body: sent } },
    );
  });
});

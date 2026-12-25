// The GOV.UK tree's Ask page by keyboard alone, with scripts on (slice GA1a; `CLAUDE.md` rule 13; ADR-152 decision 6 and I4; scenario
// AC13). 0.7.6 P1, the page redesigned (F6's `askPanel` parts; the frozen v9 prototype's `ask.html`): every action the page offers is
// reached by Tab and done by Enter (or the arrows, in a chip's list), end to end:
//   the start page's composer (its two chips, the question, Ask) and its conversations           AK1, AK3
//   a conversation's side column: another conversation, New conversation                         AK4, AK6
//   an answer's source number (Sources opens at its row), its marker, Show on the graph, Close    AK9
//   How this was answered, Show as text, Safeguards on this answer                               AK10
//   a review (Accept as inferred), Show all on graph and the cap's way back                       AK4, AK7, AK8
//   a follow-up in the reader's own conversation                                                  AK11
//   Choose for a dossier, a box, the selection bar's Send to a dossier, the send page's Send       AK13
//   D-206: Select, the answers' bar's Send to a dossier, Send; Cite in a dossier's dialog; the drawing's  AK14 to AK16
//   the skip link and the two ways back                                                           AK2
// No `page.mouse`, no `.click()`. The service is started for the `govuk` tree against fixtures that refuse what the real routes refuse.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { ASK_FORM_WORDS } from "../../../server/views/askWords.js";

import { ASKED, ASK_ABOUT, ASK_PATH, ASK_TAB_ORDER, CASE_PATH, SHOWN_MARKER, SHOWN_MARKER_LINK, SHOWN_QUESTION, VIEW_NAME, VIEW_PATH, askTabOrder, conversationPath, openAsk, withAsk } from "../askServer.js";
import { buildScratchAssets, tabOrder, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { askWorld } from "../askConduit.js";
import type { Answer } from "../askConduit.js";
import { traceOf } from "../askTrace.js";

/** Tab until `target` has the focus (at most 80 stops), as a keyboard reader reaches it; fails the case when it never does. */
async function tabUntil(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the stop");
}

async function open(page: Page, base: string, path: string): Promise<void> {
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

test.describe("the Ask page with scripts", () => {
  test("AK1: Tab reaches the skip link, the sign-out and the two ways back, in the page's order; the conversation adds no stop", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await openAsk(page, base);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ask AI about this case");
      // 0.7.6 P1 (item 7.7): no case tab is the current page; the bar's Ask AI is.
      await expect(page.getByRole("navigation", { name: "This case" }).locator("[aria-current]")).toHaveCount(0);
      // The pack draws Ask AI as a link styled as a button (`role="button"`).
      await expect(page.locator("[data-case-bar]").getByRole("button", { name: "Ask AI about this case" })).toHaveAttribute("aria-current", "page");
      expect(await askTabOrder(page)).toEqual(ASK_TAB_ORDER);
    });
  });

  test("AK2: the skip link goes to the main landmark; Enter on the way back opens the case's page, and Home is Home", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await openAsk(page, base);
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("main")).toBeFocused();
      await page.getByRole("link", { name: "Back to the case" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${CASE_PATH}`);
      // The case's page is About this case, its name the caption above the heading (R54).
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("About this case");
      await expect(page.locator("[data-case-caption]")).toHaveText("Harbour watch");
      await openAsk(page, base);
      await page.getByRole("link", { name: "Back to Home" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Find anyone or anything in your cases");
    });
  });

  // 0.7.6 P1 (items 3.1, 3.2; scenario AC30): the Reading chip chosen by the arrows, the question typed, Enter on Ask: the new answer's
  // conversation, its own page, holds it.
  test("AK3: Tab to the Reading chip and choose by the arrows, Tab to the question and type it, Enter on Ask: the answer is in its conversation", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await openAsk(page, base);
      const reading = page.getByRole("button", { name: "Reading: The whole case" });
      await tabUntil(page, reading);
      await page.keyboard.press("Enter");
      const list = page.getByRole("listbox", { name: "Reading" });
      await expect(list).toBeVisible();
      await page.keyboard.press("End");
      await expect(list.getByRole("option", { name: /OspreyFlow help/ })).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("button", { name: "Reading: The whole case" })).toBeFocused();
      await tabUntil(page, page.getByRole("textbox", { name: "Your question" }));
      await page.keyboard.type(ASKED);
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Ask", exact: true })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${conversationPath("q-asked")}`);
      await expect(page.getByRole("heading", { level: 2, name: ASKED })).toBeVisible();
      await expect(page.getByText("The lease ledger names Harbour Holdings as the tenant of unit seven from March.")).toBeVisible();
      await expect(page.getByText("proposed by the model, not yet reviewed").last()).toBeVisible();
      void ASK_FORM_WORDS;
    });
  });

  // Slice GA1c (scenario AC44; rule 13): to the answer's conversation from the start page, then a review, by Tab and Enter alone.
  test("AK4: Tab to Accept as inferred on the pending proposal, Enter: the conversation at that answer says accepted, inferred", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await openAsk(page, base);
      await tabUntil(page, page.getByRole("link", { name: "Which berths does the ledger name?" }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}`);
      await tabUntil(page, page.getByRole("button", { name: "Accept as inferred Person · MERCER, Dana · 82%" }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}#answer-2`);
      await expect(page.getByRole("main").getByRole("alert")).toContainText("Accepted, inferred: the proposal is in the case, marked as the model's, until a person confirms it.");
      await expect(page.getByText("accepted, inferred", { exact: true })).toHaveCount(2);
      await expect(page.getByRole("button", { name: /Accept as inferred/ })).toHaveCount(0);
    });
  });

  // Slice GA1d (scenario AC54 and AC56; rule 13): FC1 (C-0154, Q1 (a)) took the view's conversation away, and its link with GR1d's list.
  test("AK5 (AC54, AC56): no stop on the case's page opens a view's conversation, and its old address is the page of a path nothing serves", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${CASE_PATH}`);
      expect((await tabOrder(page)).filter((stop) => stop.includes(ASK_ABOUT))).toEqual([]);
      const gone = await page.goto(`${base}${VIEW_PATH}`);
      expect(gone?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(VIEW_NAME);
    });
  });

  // 0.7.6 P1 (item 3.2): the side column by keyboard: another conversation, and New conversation back to the start page.
  test("AK6: Tab to another conversation, Enter: its page, it said as current; Tab to New conversation, Enter: the start page", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-old"));
      await tabUntil(page, page.getByRole("link", { name: SHOWN_QUESTION }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${conversationPath("q-graph-in")}`);
      await expect(page.getByRole("navigation", { name: "Your conversations" }).locator("[aria-current='page']")).toContainText(SHOWN_QUESTION);
      await tabUntil(page, page.getByRole("link", { name: "New conversation" }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${ASK_PATH}`);
      await expect(page.getByRole("textbox", { name: "Your question" })).toBeVisible();
    });
  });

  // Slice GA1e (scenario AC70; rule 13): an answer's action reached by Tab and pressed by Enter; past the cap the page's way back. FC1
  // took Save as a view from under each answer, and R146 from the cap page.
  test("AK7: past the cap, the page offers no Save as a view; Tab to the way back to the conversation, Enter: the conversation again", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-graph-in"));
      await expect(page.getByRole("button", { name: `Save as a view for “${SHOWN_QUESTION}”` })).toHaveCount(0);
      await tabUntil(page, page.getByRole("button", { name: `Show all on graph for “${SHOWN_QUESTION}”` }));
      await page.keyboard.press("Enter");
      await expect(page.getByRole("main")).toContainText("Nothing has been added.");
      await expect(page.getByRole("textbox", { name: `View name for “${SHOWN_QUESTION}”` })).toHaveCount(0);
      await expect(page.getByRole("button", { name: `Save as a view for “${SHOWN_QUESTION}”` })).toHaveCount(0);
      await tabUntil(page, page.getByRole("main").getByRole("link", { name: ASK_FORM_WORDS.toConversation }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}${ASK_PATH.replace(/[?]/g, "\\?")}`));
    }, { add_answer: askWorld().adding.cap as never });
  });

  test("AK8: Tab to Show all on graph under the graph fact's answer, Enter: the live graph, saying how many items are on it", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-graph-in"));
      await tabUntil(page, page.getByRole("button", { name: `Show all on graph for “${SHOWN_QUESTION}”` }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}/cases/graph?case=c-harbour&answer=q-graph-in`);
      await expect(page.getByRole("status").first()).toHaveText("3 items put on the case's graph.");
    });
  });

  // 0.7.5 slice A3 (REQ-004, REQ-025, REQ-028; rule 13) and 0.7.6 P1 (item 3.4): the answer's source number opens Sources at its row; the
  // row's marker is chosen, its panel closed by Enter on Close, chosen again and shown on the graph, by Tab and Enter alone.
  test("AK9: Tab to the graph fact's marker, Enter: what it stands for; Close closes it; Tab to Show on the graph, Enter: the live graph names it", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-graph-in"));
      const sources = page.locator("details[data-ask-sources]");
      await expect(sources).not.toHaveAttribute("open", /.*/);
      await tabUntil(page, page.getByRole("link", { name: "Source [G-1]: VANCE, Callum, associate of, MARCHBANK, Lewis" }));
      await page.keyboard.press("Enter");
      await expect(sources).toHaveAttribute("open", /.*/);
      await expect(page.locator(":focus")).toHaveText("[G-1]");
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: SHOWN_MARKER_LINK })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${ASK_PATH}&answer=q-graph-in&marker=g1#marker`);
      await expect(page.locator("#marker")).toContainText("What [G-1] stands for");
      // The browser takes the reader to the panel, the address's fragment, and the panel takes the focus there (its tabindex -1).
      await expect(page.locator("#marker")).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Show [G-1] on the graph" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "Close what [G-1] stands for" })).toBeFocused();
      // Close, by Enter: the panel is gone, and the reader is back at the answer on its conversation's page.
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${conversationPath("q-graph-in")}#answer-3`);
      await expect(page.locator("#marker")).toHaveCount(0);
      // Chosen again from its address, and from the panel its button is the next stop.
      await page.goto(`${base}${ASK_PATH}&answer=q-graph-in&marker=g1#marker`);
      await expect(page.locator("#marker")).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Show [G-1] on the graph" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}/cases/graph?case=c-harbour`);
      await expect(page.getByRole("status").first()).toHaveText(`${SHOWN_MARKER}: 3 items put on the case's graph.`);
    });
  });

  // 0.7.6 P1 (items 3.5, 3.9, 3.11): each fold under an answer opens by Enter (or Space) on its summary.
  test("AK10: How this was answered, Show as text and Safeguards on this answer open from the keyboard", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-documents"));
      const trace = page.locator("details[data-ask-trace]");
      const drawing = trace.getByRole("img", { name: "How this was answered, as a drawing. The same content is available as text." });
      await expect(drawing).toBeHidden();
      await tabUntil(page, trace.locator("summary").first());
      await page.keyboard.press("Enter");
      await expect(drawing).toBeVisible();
      await expect(trace.getByText("You, with the right to ask and Editor on this case")).toBeVisible();
      // "What it read" (ADR-098 Amendment 16): the names the route sent this asker, each a box, and no "and N more" (it read no more).
      await expect(trace.locator("[data-node^='read:']")).toHaveCount(2);
      await expect(trace.locator("[data-node='read:doc:doc-ledger']")).toBeVisible();
      await expect(trace.locator("[data-node='more']")).toHaveCount(0);
      const asText = trace.locator("details[data-ask-as-text]");
      await tabUntil(page, asText.locator("summary"));
      await page.keyboard.press("Space");
      await expect(asText.getByText("Leads to:")).toBeVisible();
      const checklist = page.locator("details[data-ask-checklist]");
      await tabUntil(page, checklist.locator("summary"));
      await page.keyboard.press("Enter");
      await expect(checklist.locator("[data-ask-safeguard='AS-14']")).toBeVisible();
      await expect(checklist.locator("[data-ask-safeguard='AS-14'] [data-ask-safeguard-note]")).toContainText("Within your limit: 6 of 40 this hour");
      // P2: each row's About is a stop that opens that safeguard's place in the Ask safeguards guide, by Enter.
      await tabUntil(page, checklist.locator("[data-ask-safeguard='AS-14']").getByRole("link", { name: "About AS-14 Personal limits" }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/help\/ask-safeguards\?case=[^#]+#AS-14$/);
      await expect(page.locator("#AS-14")).toContainText("AS-14 Personal limits");
    }, { answer: { status: 200, body: traced() } });
  });

  // 0.7.6 P1 (item 3.2): a follow-up in the reader's own conversation carries it, and lands on its page with both turns.
  test("AK11: in one's own conversation, Tab to the follow-up, type it, Enter on Ask: the conversation holds the new turn", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-case"));
      await expect(page.getByText("A follow-up carries this conversation with it.")).toBeVisible();
      await tabUntil(page, page.getByRole("textbox", { name: "Your question" }));
      await page.keyboard.type(ASKED);
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Ask", exact: true })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${conversationPath("q-case")}`);
      await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText(["Where is the Kestrel mentioned?", ASKED]);
    });
  });

  // 0.7.6 P1b (item 3.6; rule 13, Revise end to end): Tab to Revise in the answer's quiet line, Enter: the form; Tab to a source's toggle,
  // Space leaves it out; Tab to what was wrong and type it; Tab to Ask again, Enter: the conversation holds the new version beside the old.
  test("AK12: Tab to Revise, Enter; leave a source out, say what was wrong, Ask again: the new version is a tab beside the old", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-documents"));
      await tabUntil(page, page.getByRole("link", { name: "Revise", exact: true }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp("&revise=q-documents#revise$"));
      await expect(page.getByRole("heading", { level: 3, name: "Revise, then ask again" })).toBeVisible();
      await tabUntil(page, page.locator("#revise button[aria-pressed]", { hasText: "a document with no title" }));
      await expect(page.locator("#revise button[aria-pressed]", { hasText: "a document with no title" })).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Space");
      await expect(page.locator("#revise button[aria-pressed]", { hasText: "a document with no title" })).toHaveAttribute("aria-pressed", "false");
      await tabUntil(page, page.getByRole("textbox", { name: "What was wrong" }));
      await page.keyboard.type("Wrong berth.");
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Ask again" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}`);
      await expect(page.getByRole("tab", { name: "Version 2 (revised)" })).toBeVisible();
      await expect(page.getByRole("tab", { name: "Version 1" })).toBeVisible();
      await expect(page.getByText("Revised by you.")).toBeVisible();
      await expect(page.getByText("noted: “Wrong berth.”")).toBeVisible();
    });
  });

  // 0.7.6 item 3.10 (rule 13, Send to a dossier end to end): Tab to Choose for a dossier under the answer, Enter: its boxes; Tab to a box's
  // toggle, Space chooses it and the selection bar comes, saying "1 chosen"; Tab to the bar's Send to a dossier, Enter: the send page, the
  // first open dossier chosen; Tab to Send, Enter: the conversation says what was sent, with the way to the dossier.
  test("AK13: Choose for a dossier, a box chosen by Space, the bar's Send to a dossier, then Send: the conversation says it was sent", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-documents"));
      await tabUntil(page, page.getByRole("link", { name: "Choose for a dossier from the answer to “Which berths does the ledger name?”" }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp("&choose=q-documents#choose$"));
      await expect(page.getByText("Choosing for a dossier.")).toBeVisible();
      const bar = page.getByRole("region", { name: "Chosen for a dossier" });
      await expect(bar).toBeHidden();
      const box = page.locator("#choose button[aria-pressed]", { hasText: "Quay ledger, March · Document" });
      await tabUntil(page, box);
      await page.keyboard.press("Space");
      await expect(box).toHaveAttribute("aria-pressed", "true");
      await expect(bar).toBeVisible();
      await expect(bar).toContainText("1 chosen");
      await tabUntil(page, bar.getByRole("button", { name: "Send to a dossier" }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp("&choose=q-documents&box=d1&send=1$"));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Send chosen items to a dossier");
      await expect(page.getByRole("radio", { name: "Vance runs the handset supply on the quay" })).toBeChecked();
      await tabUntil(page, page.getByRole("button", { name: "Send", exact: true }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}#answer-2`);
      await expect(page.getByText("Sent to “Vance runs the handset supply on the quay”: added 1 item cited from an Ask AI answer.")).toBeVisible();
      await expect(page.getByRole("link", { name: "Open the dossier" })).toBeVisible();
    });
  });
  // D-206 (rule 13): each new action end to end by keyboard alone, with scripts on.
  test("AK14: Select by Space, the answers' bar's Send to a dossier, then Send: the conversation says the answer was cited", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-documents"));
      const bar = page.getByRole("region", { name: "Selected answers" });
      await expect(bar).toBeHidden();
      const select = page.locator("#answer-2-select");
      await tabUntil(page, select);
      await page.keyboard.press("Space");
      await expect(select).toHaveAttribute("aria-pressed", "true");
      await expect(bar).toBeVisible();
      await expect(bar).toContainText("1 answer selected");
      await tabUntil(page, bar.getByRole("button", { name: "Send to a dossier" }));
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Send to a dossier");
      await expect(page.getByText("The answer, with the names of its sources.")).toBeVisible();
      await expect(page.getByText("The dossier takes at least the highest marking of what it cites: OFFICIAL.")).toBeVisible();
      await expect(page.getByRole("radio", { name: "Vance runs the handset supply on the quay" })).toBeChecked();
      await tabUntil(page, page.getByRole("button", { name: "Send", exact: true }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}#answer-2`);
      await expect(page.getByText("Sent to “Vance runs the handset supply on the quay”: cited an Ask AI answer.")).toBeVisible();
    });
  });

  test("AK15: Cite in a dossier on the quiet line opens its dialog by Enter; Send in it cites the answer; Esc closes it back to the opener", async ({ page }) => {
    await withAsk(assets, async (base) => {
      await open(page, base, conversationPath("q-documents"));
      const cite = page.getByRole("button", { name: "Cite in a dossier" });
      await tabUntil(page, cite);
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Send to a dossier" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("radio", { name: "Vance runs the handset supply on the quay" })).toBeFocused();
      await expect(dialog.getByText("The dossier takes at least the highest marking of what it cites: OFFICIAL.")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(cite).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(dialog).toBeVisible();
      await tabUntil(page, dialog.getByRole("button", { name: "Send", exact: true }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}#answer-2`);
      await expect(page.getByText("Sent to “Vance runs the handset supply on the quay”: cited an Ask AI answer.")).toBeVisible();
    });
  });

  test("AK16: Add this drawing to a dossier opens its dialog by Enter; Send in it cites the drawing", async ({ page }) => {
    await withAsk(
      assets,
      async (base) => {
        await open(page, base, conversationPath("q-documents"));
        const drawing = page.getByRole("button", { name: "Add the drawing of the answer to “Which berths does the ledger name?” to a dossier" });
        await tabUntil(page, drawing);
        await page.keyboard.press("Enter");
        const dialog = page.getByRole("dialog", { name: "Add this drawing to a dossier" });
        await expect(dialog).toBeVisible();
        await tabUntil(page, dialog.getByRole("button", { name: "Send", exact: true }));
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(`${base}${conversationPath("q-documents")}#answer-2`);
        await expect(page.getByText("Sent to “Vance runs the handset supply on the quay”: cited the drawing of an Ask AI answer.")).toBeVisible();
      },
      { answer: { status: 200, body: traced() } },
    );
  });
});

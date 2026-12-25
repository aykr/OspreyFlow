// The GOV.UK tree's Admin People page by keyboard alone, with scripts on (slice AD3a; `CLAUDE.md` rule 13; ADR-152 decision 6 and I4;
// scenario AP8). The page is read-only and adds no action beyond two links, so the cases that prove it are the tab order through the
// whole page (every stop a native one, in the page's own order, the skip link first, the table with no stop of its own) and that each
// link does what it says when activated by Enter. No `page.mouse`, no `.click()`. The service is started in the case for the `govuk`
// tree, against a fixture Conduit that refuses what the real routes refuse (`../adminPeopleConduit.ts`) and knows the signed-in person.
import { FOOTER_TAB_STOPS } from "../../support/footerStops.js";
import { withResizeStops } from "../resizeStops.js";
import { expect, test } from "@playwright/test";

import { buildScratchAssets, tabOrder, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { MANAGE_PEOPLE, account, adminConduit } from "../adminPeopleConduit.js";
import type { AdminConduit, AdminConduitOptions } from "../adminPeopleConduit.js";
import { MemorySessionStore } from "../../../areas/shell/server/sessionStore.js";
import { main } from "../../../server/start.js";
import type { Running } from "../../../server/start.js";
import { generateSecret } from "../../support/secret.js";
import { bearer } from "../../support/studioWorld.js";

/** The stops of the People page, in the page's own order: the skip link, the frame's sign-out and account link, the Admin side
 * navigation (slice AD3c), the link to Help, the way back, the footer. */
const PEOPLE_TAB_ORDER = ["a: Skip to main content", "a: Home", "a: Admin", "a: Your account", "button: Sign out", "a: Admin", "input: ", "button: Search", "a: Admin", "a: Invite people", "summary: Filter", "div: People and their roles", "a: Alex Example", "a: Blake Sample", "a: What each role and right lets a person do", "a: Back to Home", ...FOOTER_TAB_STOPS];

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

async function withPeople(
  run: (base: string, conduit: AdminConduit) => Promise<void>,
  more: ReturnType<typeof account>[] = [],
  extra: Partial<AdminConduitOptions> & { readers_rights?: string[]; readers_roles?: string[] } = {},
): Promise<void> {
  const token = bearer();
  const { readers_rights, readers_roles, ...options } = extra;
  const conduit = await adminConduit({
    readers: [{ token, rights: readers_rights ?? [MANAGE_PEOPLE], ...(readers_roles ? { roles: readers_roles } : {}) }],
    people: [
      account({ id: "k-alex", username: "alex.example", name: "Alex Example", roles: ["analyst"], org_unit: "unit-north" }),
      account({ id: "k-blake", username: "blake.sample", name: "Blake Sample", roles: ["osprey-admin"], enabled: false }),
      ...more,
    ],
    // R89: the organisation's declared units, which Invite and a person's access choose from.
    units: ["unit-north", "unit-south"],
    ...options,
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

async function openPeople(page: import("@playwright/test").Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}/admin?section=people`);
}

test.describe("the Admin People page with scripts", () => {
  test("AK1: Tab reaches the skip link first, then the sign-out, the way back to Admin, the link to Help and the way back, in the page's order, and the table adds no stop", async ({ page }) => {
    await withPeople(async (base) => {
      await openPeople(page, base);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("People");
      await expect(page.getByRole("table", { name: "People and their roles" }).getByRole("row")).toHaveCount(3);
      // D-239 (hand-off 059): with scripts on, the table's column handles follow its frame (071).
      expect(await tabOrder(page)).toEqual(withResizeStops(PEOPLE_TAB_ORDER, "div: People and their roles", ["Name", "Sign-in name", "Units", "Roles", "Clearance", "Status", "Last signed in"]));
    });
  });

  test("AK2: the skip link takes focus to the main landmark, and Enter on each link goes where it says", async ({ page }) => {
    await withPeople(async (base) => {
      await openPeople(page, base);
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/#main$/);
      await expect(page.getByRole("main")).toBeFocused();
      await page.getByRole("link", { name: "What each role and right lets a person do" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/help$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Help");
      await page.goBack();
      await page.getByRole("link", { name: "Back to Home" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Search your cases");
    });
  });

  test("AP67: the Filter by keyboard alone: a name typed, a status chosen by the arrow keys, Show by Enter; the Conduit is asked with them and the form keeps them", async ({ page }) => {
    await withPeople(async (base, conduit) => {
      await openPeople(page, base);
      // The Filter is folded away (the prototype): the summary opens it by Enter.
      await page.getByText("Filter", { exact: true }).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("textbox", { name: "Name or sign-in name" }).focus();
      await page.keyboard.type("alex");
      // The Status radios: Tab reaches the group at its chosen radio (Any status), and the arrow keys move the choice.
      await page.getByRole("radio", { name: "Any status" }).focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("radio", { name: "Active" })).toBeChecked();
      await page.getByRole("button", { name: "Show" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/[?&]name=alex(&|$)/);
      await expect(page).toHaveURL(/[?&]status=active(&|$)/);
      await expect(page.getByRole("textbox", { name: "Name or sign-in name" })).toHaveValue("alex");
      await expect(page.getByRole("radio", { name: "Active" })).toBeChecked();
      expect(conduit.calls.map((c) => `${c.method} ${c.url}`)).toContain("GET /v1/admin/people?name=alex&status=active&order=name");
    });
  });

  test("AK3: the landmarks are there, and the people are a table a reader can move through by its headers", async ({ page }) => {
    await withPeople(async (base) => {
      await openPeople(page, base);
      await expect(page.getByRole("banner")).toHaveCount(1);
      await expect(page.getByRole("main")).toHaveCount(1);
      const table = page.getByRole("table", { name: "People and their roles" });
      // 8.17p (D-165): and Last signed in, as v8 draws it.
      await expect(table.getByRole("columnheader")).toHaveText(["Name", "Sign-in name", "Units", "Roles", "Clearance", "Status", "Last signed in"]);
      await expect(table.getByRole("rowheader")).toHaveText(["Alex Example", "Blake Sample"]);
    });
  });

  test("AP23: the invite by keyboard alone: every field and the button in order, the boxes by Space, Enter posts and the code page answers", async ({ page }) => {
    await withPeople(async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/admin?section=people`);
      // The 6 December prototype's green button: a link drawn as a button (role="button"), which Enter follows as a link.
      await page.getByRole("button", { name: "Invite people" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invite a person");
      await page.getByRole("textbox", { name: "Sign-in name" }).focus();
      await page.keyboard.type("casey.test");
      await page.keyboard.press("Tab");
      await expect(page.getByRole("textbox", { name: "First name" })).toBeFocused();
      await page.keyboard.type("Casey");
      await page.keyboard.press("Tab");
      await page.keyboard.type("Test");
      await page.keyboard.press("Tab");
      await expect(page.getByRole("textbox", { name: "Email (optional)" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("radio", { name: "OFFICIAL", exact: true })).toBeFocused();
      await page.keyboard.press("Space");
      // R89: the unit is chosen from the organisation's list, by Space on its radio, never typed.
      await page.getByRole("radio", { name: "unit-north", exact: true }).focus();
      await page.keyboard.press("Space");
      await expect(page.getByRole("radio", { name: "unit-north", exact: true })).toBeChecked();
      await page.getByRole("checkbox", { name: "Analyst" }).focus();
      await page.keyboard.press("Space");
      await expect(page.getByRole("checkbox", { name: "Analyst" })).toBeChecked();
      // A role the inviter cannot give is no stop: from Data Engineer, Tab goes past Admin to Reports Viewer.
      await page.getByRole("checkbox", { name: "Data Engineer" }).focus();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("checkbox", { name: "Reports Viewer" })).toBeFocused();
      await page.getByRole("button", { name: "Invite" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("A one-time code");
      await expect(page.getByRole("alert")).toContainText("Give this one-time code to Casey Test in person.");
    });
  });

  test("AP36: a person's page by keyboard: the name link, a role ticked by Space and saved by Enter, then the access saved, each said", async ({ page }) => {
    await withPeople(async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/admin?section=people`);
      await page.getByRole("link", { name: "Alex Example" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alex Example");
      await page.getByRole("checkbox", { name: "Reports Viewer for Alex Example" }).focus();
      await page.keyboard.press("Space");
      await page.getByRole("button", { name: "Save roles" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alert").filter({ hasText: "Saved." })).toHaveCount(1);
      // R89: another unit on the list, chosen by the arrow keys from the checked one.
      await page.getByRole("radio", { name: "unit-north", exact: true }).focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("radio", { name: "unit-south", exact: true })).toBeChecked();
      await page.getByRole("radio", { name: "OFFICIAL", exact: true }).focus();
      await page.keyboard.press("Space");
      await page.getByRole("button", { name: "Save access" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alert").filter({ hasText: "Saved." })).toHaveCount(1);
      await expect(page.locator("main .govuk-summary-list__value").getByText("unit-south", { exact: true })).toHaveCount(1);
      // An enabled person who manages people, so the Conduit's lock-out rule is not what a role change meets here.
    // The unit choice is Manage the organisation's (a move; adviser 058): this reader holds it, so is offered it.
    }, [account({ id: "k-morgan", username: "morgan.manager", name: "Morgan Manager", roles: ["osprey-admin"] })], { readers_rights: [MANAGE_PEOPLE, "manage_organisation"] });
  });

  test("AP50: Disable… by keyboard: the link, the plan's confirmation by Enter, then Enable on the disabled page, each said", async ({ page }) => {
    await withPeople(async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/admin?section=people&person=k-alex`);
      await page.getByRole("button", { name: "Disable…" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("Alex Example answers for nothing listed here.")).toHaveCount(1);
      await page.getByRole("button", { name: "Confirm disabling" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alert").filter({ hasText: "Alex Example is disabled." })).toHaveCount(1);
      await page.getByRole("button", { name: "Enable" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alert").filter({ hasText: "Alex Example is enabled." })).toHaveCount(1);
    }, [account({ id: "k-morgan", username: "morgan.manager", name: "Morgan Manager", roles: ["osprey-admin"] })]);
  });

  // Catch-up, 29 November 2026: rule 13 and the brief's case 15 ask a case for each action; a Transfer to… select and Name an Author had
  // none (the Disable case above uses a person who owns nothing).
  test("AP50: Transfer and disable by keyboard: a recipient chosen by the arrow keys, the button by Enter, said once", async ({ page }) => {
    await withPeople(
      async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}/admin?section=people&person=k-alex&disable=plan`);
        // 0.7.5 batch 5: a short list of recipients is radios (REQ-006): the first focused, chosen by Space.
        const choice = page.getByRole("group", { name: /Estuary/ }).getByRole("radio").first();
        await choice.focus();
        await page.keyboard.press("Space");
        await expect(choice).toBeChecked();
        await page.keyboard.press("Tab");
        await expect(page.getByRole("button", { name: "Transfer and disable" })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert").filter({ hasText: "Alex Example is disabled." })).toHaveCount(1);
      },
      [account({ id: "k-morgan", username: "morgan.manager", name: "Morgan Manager", roles: ["osprey-admin"] })],
      { plans: { "k-alex": { items: [{ kind: "investigation", id: "case-estuary", label: "Estuary (case)", investigation_id: null, needs_clearance: null }] } } },
    );
  });

  test("AP50: Change Author by keyboard (R90): People's link to Admin › Cases, the person chosen by the arrow keys among who may be the Author, the button by Enter, said once", async ({ page }) => {
    await withPeople(
      async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}/admin?section=people`);
        await page.getByRole("link", { name: "Name an Author in Admin › Cases" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/admin\\?section=cases`));
        await page.getByRole("link", { name: "Moorland" }).focus();
        await page.keyboard.press("Enter");
        const first = page.getByRole("radio", { name: "Alex Example" });
        await first.focus();
        await page.keyboard.press("ArrowDown");
        const second = page.getByRole("radio", { name: "Morgan Analyst" });
        await expect(second).toBeChecked();
        await expect(second).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(page.getByRole("button", { name: "Change Author" })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert").filter({ hasText: "Morgan Analyst is now the Author of Moorland." })).toHaveCount(1);
      },
      [account({ id: "k-morgan-a", username: "morgan.analyst", name: "Morgan Analyst", roles: ["analyst"], org_unit: "unit-north" })],
      {
        readers_rights: [MANAGE_PEOPLE, "administer_system"],
        without_author: [{ investigation_id: "case-moorland", name: "Moorland" }],
        cases: [{ id: "case-moorland", name: "Moorland", unit: "unit-north", dataset: null, authors: [], no_author: true }],
      },
    );
  });

  // ADR-052 Amendment 15 (D-151; rule 13): Admin › Cases' one new action and its question, then Restore, each by keyboard alone.
  test("CR1: Remove this case by keyboard: the link by Enter, the question's warning button by Enter, the banner; then Restore by Enter", async ({ page }) => {
    await withPeople(
      async (base, conduit) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}/admin?section=cases&case=case-moorland`);
        await page.getByRole("link", { name: "Remove this case" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(`${base}/admin?section=cases&case=case-moorland&action=remove`);
        await expect(page.getByRole("heading", { name: "Remove Moorland?" })).toHaveCount(1);
        // The question's stops: the warning button, then Cancel, which goes back to the case's page.
        const remove = page.getByRole("button", { name: "Remove the case" });
        await remove.focus();
        await page.keyboard.press("Tab");
        await expect(page.getByRole("link", { name: "Cancel" })).toBeFocused();
        await page.keyboard.press("Shift+Tab");
        await expect(remove).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(`${base}/admin?section=cases`);
        await expect(page.getByRole("alert").filter({ hasText: "Moorland is removed. It is kept for 30 days." })).toHaveCount(1);
        expect(conduit.calls.filter((call) => call.method !== "GET" && (call.url.startsWith("/v1/admin") || call.url.startsWith("/v1/investigations"))).map((call) => `${call.method} ${call.url}`)).toEqual(["DELETE /v1/investigations/case-moorland"]);
        const restore = page.getByRole("button", { name: "Restore Moorland" });
        await restore.focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert").filter({ hasText: "Moorland is restored." })).toHaveCount(1);
        await expect(page.getByRole("link", { name: "Moorland" })).toHaveCount(1);
      },
      [],
      {
        readers_rights: [MANAGE_PEOPLE, "administer_system", "remove_case"],
        readers_roles: ["osprey-admin"],
        cases: [{ id: "case-moorland", name: "Moorland", unit: "unit-north", dataset: null, authors: [], no_author: true }],
      },
    );
  });

  // 0.7.7 W11 (rule 13): Admin › Cases › Private rules by keyboard alone: the grey button by Enter, Pause's link by Enter, the question's
  // button by Enter and its Cancel, then Resume by Enter.
  test("PV1: Private rules by keyboard: the button by Enter, Pause by Enter, the question's button by Enter, Cancel, then Resume by Enter", async ({ page }) => {
    await withPeople(
      async (base, conduit) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}/admin?section=cases`);
        await page.getByRole("button", { name: "Private rules: see or pause" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(`${base}/admin?section=cases&private-rules=1`);
        await page.getByRole("link", { name: "Pause k-owner's rule in Moorland" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("heading", { name: "Pause k-owner's private rule in Moorland?" })).toHaveCount(1);
        const pause = page.getByRole("button", { name: "Pause the rule" });
        await pause.focus();
        await page.keyboard.press("Tab");
        await expect(page.getByRole("link", { name: "Cancel" })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(`${base}/admin?section=cases&private-rules=1`);
        expect(conduit.calls.filter((call) => call.method !== "GET" && call.url.startsWith("/v1/admin"))).toEqual([]);
        await page.getByRole("link", { name: "Pause k-owner's rule in Moorland" }).focus();
        await page.keyboard.press("Enter");
        await pause.focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert").filter({ hasText: "k-owner's rule in Moorland is paused." })).toHaveCount(1);
        const resume = page.getByRole("button", { name: "Resume k-owner's rule in Moorland" });
        await resume.focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert").filter({ hasText: "k-owner's rule in Moorland is running again." })).toHaveCount(1);
        expect(conduit.calls.filter((call) => call.method !== "GET" && call.url.startsWith("/v1/admin")).map((call) => `${call.method} ${call.url}`)).toEqual(["POST /v1/admin/private-rules/k-rule/pause", "POST /v1/admin/private-rules/k-rule/resume"]);
      },
      [],
      {
        readers_rights: [MANAGE_PEOPLE, "administer_system"],
        cases: [{ id: "case-moorland", name: "Moorland", unit: "unit-north", dataset: null, authors: [], no_author: true }],
        private_rules: [{ rule_id: "k-rule", investigation_id: "case-moorland", case_name: "Moorland", owner_id: "k-owner", status: "active", paused_at: null, unit: "unit-north", name: "secret", sentence: "secret" }],
      },
    );
  });

  test("CR2: Cancel on the question by keyboard goes back to the case's page and removes nothing", async ({ page }) => {
    await withPeople(
      async (base, conduit) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}/admin?section=cases&case=case-moorland&action=remove`);
        await page.getByRole("link", { name: "Cancel" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(`${base}/admin?section=cases&case=case-moorland`);
        expect(conduit.calls.filter((call) => call.method !== "GET" && (call.url.startsWith("/v1/admin") || call.url.startsWith("/v1/investigations")))).toEqual([]);
      },
      [],
      {
        readers_rights: [MANAGE_PEOPLE, "administer_system", "remove_case"],
        readers_roles: ["osprey-admin"],
        cases: [{ id: "case-moorland", name: "Moorland", unit: "unit-north", dataset: null, authors: [], no_author: true }],
      },
    );
  });

  test("AP50: Remove… by keyboard: the link, the confirmation by Enter, back to People with the banner", async ({ page }) => {
    await withPeople(async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/admin?section=people&person=k-alex`);
      await page.getByRole("button", { name: "Remove…" }).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "Remove the account" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alert").filter({ hasText: "Alex Example's account is removed." })).toHaveCount(1);
    }, [account({ id: "k-morgan", username: "morgan.manager", name: "Morgan Manager", roles: ["osprey-admin"] })]);
  });

  // Who can sign in (slice AD3e3, AP64; rule 13): one case for each action, by keyboard alone.
  test("AP64: Reset sign-in by keyboard: the link, the confirmation by Enter, and the one-time code's own page", async ({ page }) => {
    await withPeople(async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/admin?section=people&person=k-alex`);
      await page.getByRole("button", { name: "Reset sign-in…" }).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "Reset sign-in" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("this one-time code, by a way you trust.")).toHaveCount(1);
    }, [account({ id: "k-morgan", username: "morgan.manager", name: "Morgan Manager", roles: ["osprey-admin"] })]);
  });

  test("AP64: Join a refused organisation sign-in by keyboard: the account chosen by the arrow keys, Join and Join the accounts by Enter, said once", async ({ page }) => {
    await withPeople(
      async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}/admin?section=people`);
        const choice = page.getByRole("group", { name: "Join to" }).first().getByRole("radio").first();
        await choice.focus();
        await page.keyboard.press("Space");
        await expect(choice).toBeChecked();
        await page.keyboard.press("Tab");
        await expect(page.getByRole("button", { name: "Join", exact: true })).toBeFocused();
        await page.keyboard.press("Enter");
        await page.getByRole("button", { name: "Join the accounts" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert").filter({ hasText: "is joined to" })).toHaveCount(1);
      },
      [],
      { arrivals: [{ subject: "org-subject-0000-synthetic", provider_username: "alex.e@organisation.example", last_refused: "2026-11-28T10:15:00Z", attempts: 2 }] },
    );
  });

  test("AP64: Admit guest accounts by keyboard (Entra ID): the box by Space, Save by Enter, said once", async ({ page }) => {
    await withPeople(
      async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}/admin?section=people`);
        await page.getByRole("checkbox", { name: "Admit guest accounts" }).focus();
        await page.keyboard.press("Space");
        await page.keyboard.press("Tab");
        await expect(page.getByRole("button", { name: "Save" })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert").filter({ hasText: "Saved." })).toHaveCount(1);
        await expect(page.getByRole("checkbox", { name: "Admit guest accounts" })).toBeChecked();
      },
      [],
      { sign_in_kind: "entra" },
    );
  });

  test("AP64: Add a person by their Entra object id by keyboard: the id typed, Add by Enter, said once", async ({ page }) => {
    await withPeople(
      async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}/admin?section=people`);
        await page.getByRole("textbox", { name: "Entra object id" }).focus();
        await page.keyboard.type("0f8e2a1c-1b2c-4d3e-8f90-123456789abc");
        await page.keyboard.press("Tab");
        await expect(page.getByRole("button", { name: "Add", exact: true })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert").filter({ hasText: "is added. Give them roles before they first sign in." })).toHaveCount(1);
      },
      [],
      { sign_in_kind: "entra" },
    );
  });
});

const OWNS_ALEX = { person: "k-alex", items: [{ kind: "view", id: "v-1", investigation_id: "c-1", label: "A private view of the case Fenwick Moor" }], counts: { view: 1 }, withheld: false, not_yet_listed: ["promotions waiting for review"], only_author_cases: 1, only_author_home_cases: 0, pipeline_schedules: 2, list_schedules: 0, other_unit: false };
const WITH_OWNS = { readers_rights: [MANAGE_PEOPLE, "manage_organisation"], ownership: { "k-alex": OWNS_ALEX }, move_numbers: { "k-alex": { grants_ending: 3, cases_needing_new_author: 1 } } };

/** 0.7.7 W12: what a person owns, and the page of what a move would change, reached and used with the keyboard or with no script. */
async function ownsAndMove(page: import("@playwright/test").Page, base: string, conduit: AdminConduit): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}/admin?section=people&person=k-alex`);
  await expect(page.getByRole("heading", { level: 2, name: "What Alex owns" })).toHaveCount(1);
  await expect(page.locator("main .govuk-summary-list__row", { hasText: "Schedules that run as them" })).toContainText("2");
  await expect(page.locator("main .govuk-summary-list__row", { hasText: "Cases with no other Author" })).toContainText("1");
  await page.getByRole("link", { name: "See what moving Alex to another unit would change" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What moving Alex Example would change");
  await expect(page.getByRole("radio", { name: "unit-north", exact: true })).toHaveCount(0);
  await page.getByRole("radio", { name: "unit-south", exact: true }).focus();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Show what would change" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("main .govuk-summary-list__row", { hasText: "Needs a new owner first" })).toContainText("1 case with no other Author.");
  await expect(page.locator("main .govuk-summary-list__row", { hasText: "Loses" })).toContainText("3 cases");
  expect(conduit.calls.filter((c) => c.method !== "GET" && c.url.startsWith("/v1/admin"))).toEqual([]);
  expect(conduit.calls.some((c) => c.url === "/v1/admin/people/k-alex/move?to=unit-south")).toBe(true);
}

test.describe("what a person owns and what a move would change, with scripts", () => {
  test("OW6: the owns section, the link under Save access by Enter, the unit chosen by Space and Show by Enter, the table; nothing written", async ({ page }) => {
    await withPeople(async (base, conduit) => ownsAndMove(page, base, conduit), [], WITH_OWNS);
  });
});

test.describe("what a person owns and what a move would change, with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test("OW7: the same, with no script: the plain GET form chosen and sent, the table, nothing written", async ({ page }) => {
    await withPeople(async (base, conduit) => ownsAndMove(page, base, conduit), [], WITH_OWNS);
  });
});

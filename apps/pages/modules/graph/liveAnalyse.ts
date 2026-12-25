// The Analyse panel beside the live graph, with scripts (028; v9's `graph.html`, its Analyse panel; D-225). The server draws the panel
// whole and complete with no script (`server/analyse.ts`, `tree-govuk/analyse-panel.njk`): its tabs as links, every allowed tab's body,
// the asked one shown. This module makes it work in place:
//
//  - the tabs become a tab list (WAI-ARIA tabs, automatic activation): one tab stop, Left and Right, Home and End, each showing its body;
//  - How are these connected? is answered beside the graph: one `POST /v1/investigations/{case}/paths` through the page's own forwarder,
//    as the person, with the page's anti-forgery token, the same read and body the server's panel sends (`k` 1); the steps listed in the
//    panel, the route lit on the graph. A refusal is said in the panel's own words (`ANALYSE_WORDS`, as the server says them), and nothing
//    else: no count, no name, nothing lit, the earlier answer gone. A route holding items off the graph is asked of the page itself, so
//    its Add them to the case carries the server's check (FC1 part 3, M1);
//  - Shift-click (the page's own, `shiftChoice`) fills From and To with two chosen, and with 3 to 25 offers the selection's question,
//    the server's own `choose=` panel;
//  - Metrics' Show on the graph lights the most connected the server named (`analyseMost`, ids never written as text);
//  - the answer is brought into view at once for a reader who asked for reduced motion (`reducedMotion.ts`), smoothly for anyone else.
//
// No markup is written as a string and no style is set (decision 3): elements are made and their text set. Nothing new is read: the one
// read is the paths route the panel already asks; the rights were the server's to check (the panel's tabs are only those allowed).
import { namedLabel } from "@ospreyflow/glass-shared";

import { ANALYSE_WORDS } from "../../server/views/analyseWords.js";
import { connectChosenHref } from "./liveSelection.js";

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

export interface AnalyseHooks {
  caseId: string;
  csrf: string;
  /** Metrics' most connected, in the order said (`analyseMost`). */
  most: readonly string[];
  /** Whether the graph holds an item now. */
  holds(id: string): boolean;
  /** Light these items and links on the graph, the rest quiet. */
  light(nodes: string[], edges: string[]): void;
  /** Put the graph back as it was. */
  clear(): void;
  /** Go to an address (the page's own panel, when the answer needs the server). */
  go(href: string): void;
  /** Whether the reader asked for reduced motion. */
  reduced(): boolean;
  /** 0.7.7 W7: whether the page offers *Submit a direct link…* to this reader (the route's rights and the Editor level, as the server read
   * them); the link goes to the server's own step, which asks again. */
  submitLink?: boolean;
  fetcher?: Fetcher;
}

/** What the module offers the page: what is chosen on the graph now, to fill the panel. */
export interface AnalyseUi {
  chosen(ring: readonly string[]): void;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** A refusal of the paths route in the panel's own words, as the server tells them apart (`analyse.ts`'s `pathsRefused`). */
export function refusalOf(status: number | undefined): string {
  if (status === 403) return ANALYSE_WORDS.needsRight;
  if (status === 404) return ANALYSE_WORDS.caseGone;
  if (status === 422) return ANALYSE_WORDS.notAsked;
  return ANALYSE_WORDS.unreadable;
}

export type Found =
  | { refused: string }
  | { none: string }
  | { said: string; steps: { link: string | null; label: string }[]; nodes: string[]; edges: string[] };

/** One route from `source` to `target` within `steps`, read strictly, or the refusal in words. */
export async function findConnection(caseId: string, csrf: string, source: string, target: string, steps: number, names: { from: string; to: string }, fetcher: Fetcher): Promise<Found> {
  let answer: Response;
  try {
    answer = await fetcher(`/v1/investigations/${encodeURIComponent(caseId)}/paths`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ source, target, max_hops: steps, k: 1 }),
    });
  } catch {
    return { refused: refusalOf(undefined) };
  }
  if (answer.status !== 200) return { refused: refusalOf(answer.status) };
  let body: unknown;
  try {
    body = await answer.json();
  } catch {
    return { refused: refusalOf(undefined) };
  }
  if (!Array.isArray(body) || body.length > 1) return { refused: refusalOf(undefined) };
  const route = body[0];
  if (route === undefined) return { none: ANALYSE_WORDS.none(steps, names.from, names.to) };
  if (!isObject(route) || !Array.isArray(route["nodes"]) || !Array.isArray(route["edges"])) return { refused: refusalOf(undefined) };
  const nodes = route["nodes"] as unknown[];
  const edges = route["edges"] as unknown[];
  if (nodes.length !== edges.length + 1 || edges.length > steps) return { refused: refusalOf(undefined) };
  const ids: string[] = [];
  const out: { link: string | null; label: string }[] = [];
  for (const [i, n] of nodes.entries()) {
    if (!isObject(n) || typeof n["id"] !== "string" || typeof n["type"] !== "string") return { refused: refusalOf(undefined) };
    const e = i === 0 ? undefined : edges[i - 1];
    if (i > 0 && (!isObject(e) || typeof e["id"] !== "string" || typeof e["type"] !== "string")) return { refused: refusalOf(undefined) };
    ids.push(n["id"]);
    const label = namedLabel({ type: n["type"], properties: isObject(n["properties"]) ? n["properties"] : {} } as never) ?? `Unnamed ${n["type"]}`;
    out.push({ link: isObject(e) ? (e["type"] as string) : null, label });
  }
  if (ids[0] !== source || ids[ids.length - 1] !== target) return { refused: refusalOf(undefined) };
  return { said: ANALYSE_WORDS.found(edges.length), steps: out, nodes: ids, edges: edges.map((e) => (e as Record<string, unknown>)["id"] as string) };
}

/** Wires the server-drawn panel in `doc`; `undefined` when the page drew none (no tab allowed, or no graph). */
export function attachAnalyse(doc: Document, hooks: AnalyseHooks): AnalyseUi | undefined {
  const root = doc.getElementById("analyse");
  if (!root) return undefined;
  const fetcher = hooks.fetcher ?? ((u, i) => fetch(u, i));
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] => {
    const el = doc.createElement(tag);
    if (text !== undefined) el.textContent = text;
    return el;
  };

  // ---------------------------------------------------------------------------------------------------------------- the tab list
  const list = root.querySelector<HTMLUListElement>(".analyse-panel__tabs");
  const tabs: HTMLButtonElement[] = [];
  const bodyOf = (tab: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-analyse-body="${tab}"]`);
  const select = (at: HTMLButtonElement, focus: boolean): void => {
    for (const t of tabs) {
      const on = t === at;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      const body = bodyOf(t.dataset["tab"] ?? "");
      if (body) body.hidden = !on;
    }
    if (focus) at.focus();
  };
  if (list) {
    list.setAttribute("role", "tablist");
    list.setAttribute("aria-label", ANALYSE_WORDS.tabsLabel);
    for (const li of Array.from(list.querySelectorAll<HTMLLIElement>("li[data-analyse-tab]"))) {
      const tab = li.dataset["analyseTab"] ?? "";
      const body = bodyOf(tab);
      if (!body) continue;
      const button = make("button", (li.textContent ?? "").trim());
      button.type = "button";
      button.id = `analyse-tab-${tab}`;
      button.dataset["tab"] = tab;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", body.id);
      button.className = "analyse-panel__tab";
      body.setAttribute("role", "tabpanel");
      body.setAttribute("aria-labelledby", button.id);
      li.setAttribute("role", "presentation");
      li.replaceChildren(button);
      tabs.push(button);
    }
    const current = tabs.find((t) => bodyOf(t.dataset["tab"] ?? "")?.hidden === false) ?? tabs[0];
    if (current) select(current, false);
    list.addEventListener("click", (event) => {
      // The tab's own box (its list item) as well as its words: a mouse pressed on the words can land its click on the box around them.
      const at = (event.target as Element | null)?.closest?.("li[data-analyse-tab]")?.querySelector<HTMLButtonElement>("button[role='tab']") ?? null;
      if (at && tabs.includes(at)) select(at, false);
    });
    list.addEventListener("keydown", (event) => {
      const at = tabs.indexOf(event.target as HTMLButtonElement);
      if (at < 0) return;
      const to = event.key === "ArrowRight" ? (at + 1) % tabs.length : event.key === "ArrowLeft" ? (at - 1 + tabs.length) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
      if (to < 0) return;
      event.preventDefault();
      select(tabs[to] as HTMLButtonElement, true);
    });
  }
  const show = (tab: string): void => {
    const at = tabs.find((t) => t.dataset["tab"] === tab);
    if (at) select(at, false);
  };

  // ------------------------------------------------------------------------------------------------- How are these connected?
  const form = root.querySelector<HTMLFormElement>("form#analyse-connected");
  const connected = bodyOf("connected");
  const result = make("div");
  result.className = "analyse-panel__result";
  result.dataset["analyseResult"] = "";
  result.setAttribute("aria-live", "polite");
  const valueOf = (name: string): string => {
    const field = form?.elements.namedItem(name);
    if (field === null || field === undefined) return "";
    if ("value" in field && typeof field.value === "string") return field.value;
    return "";
  };
  const labelFor = (id: string): string => {
    if (!form) return "";
    for (const option of Array.from(form.querySelectorAll<HTMLOptionElement>("select[name='source'] option"))) if (option.value === id) return (option.textContent ?? "").trim();
    for (const radio of Array.from(form.querySelectorAll<HTMLInputElement>("input[name='source']"))) {
      if (radio.value === id) return (form.querySelector(`label[for="${radio.id}"]`)?.textContent ?? "").trim();
    }
    return "";
  };
  /** Takes the server's own answer away (its words, steps and add), so the panel says one answer at a time. */
  const clearServerAnswer = (): void => {
    for (const el of Array.from(connected?.querySelectorAll("[data-analyse-problem], [data-analyse-said], [data-analyse-steps], [data-analyse-unjoined], [data-analyse-via], form[data-analyse-add]") ?? [])) el.remove();
    for (const p of Array.from(connected?.querySelectorAll("p") ?? [])) if ((p.textContent ?? "").trim() === ANALYSE_WORDS.note || / (isn't|aren't) on the case's graph yet\.$/.test(p.textContent ?? "")) p.remove();
  };
  const bring = (): void => {
    if (typeof result.scrollIntoView === "function") result.scrollIntoView({ block: "nearest", behavior: hooks.reduced() ? "auto" : "smooth" });
  };
  const say = (found: Found, asked?: { source: string; target: string; steps: number }): void => {
    result.replaceChildren();
    if ("refused" in found) {
      const p = make("p", found.refused);
      p.className = "analyse-panel__problem";
      p.dataset["analyseProblem"] = "";
      p.setAttribute("role", "alert");
      result.append(p);
    } else if ("none" in found) {
      const p = make("p", found.none);
      p.dataset["analyseSaid"] = "";
      result.append(p);
    } else {
      const p = make("p", found.said);
      p.dataset["analyseSaid"] = "";
      const ol = make("ol");
      ol.dataset["analyseSteps"] = "";
      for (const s of found.steps) {
        const li = make("li");
        if (s.link !== null) {
          const span = make("span", s.link + " → ");
          span.className = "analyse-panel__link";
          li.append(span);
        }
        li.append(doc.createTextNode(s.label));
        ol.append(li);
      }
      result.append(p, ol, make("p", ANALYSE_WORDS.note));
      // 0.7.7 W7: the server's own step for *Submit a direct link…*, a link as the panel draws it with no script (`&submit=1`).
      if (hooks.submitLink === true && asked !== undefined) {
        const link = make("a", ANALYSE_WORDS.submitLink);
        link.href = `/cases/graph?case=${encodeURIComponent(hooks.caseId)}&analyse=connected&source=${encodeURIComponent(asked.source)}&target=${encodeURIComponent(asked.target)}&steps=${asked.steps}&submit=1#analyse`;
        link.dataset["analyseSubmitOpen"] = "";
        const row = make("p");
        row.append(link);
        result.append(row);
      }
    }
    bring();
  };
  if (form && connected) {
    form.after(result);
    form.addEventListener("submit", (event) => {
      const source = valueOf("source");
      const target = valueOf("target");
      const steps = Number(valueOf("steps") || ANALYSE_WORDS.stepsDefault);
      event.preventDefault();
      clearServerAnswer();
      hooks.clear();
      if (source === "" || target === "" || source === target) return say({ refused: ANALYSE_WORDS.sameItem });
      if (!(ANALYSE_WORDS.stepChoices as readonly number[]).includes(steps)) return say({ refused: ANALYSE_WORDS.stepsNotOffered });
      result.replaceChildren(make("p", ""));
      void findConnection(hooks.caseId, hooks.csrf, source, target, steps, { from: labelFor(source), to: labelFor(target) }, fetcher).then((found) => {
        if ("nodes" in found && !found.nodes.every((id) => hooks.holds(id))) {
          // Items off the graph: the page's own panel, whose Add them to the case carries the server's check of the route shown.
          result.replaceChildren();
          hooks.go(`/cases/graph?case=${encodeURIComponent(hooks.caseId)}&analyse=connected&source=${encodeURIComponent(source)}&target=${encodeURIComponent(target)}&steps=${steps}#analyse`);
          return;
        }
        say(found, { source, target, steps });
        if ("nodes" in found) hooks.light(found.nodes, found.edges);
      });
    });
  }

  // -------------------------------------------------------------------------------------------------------------- Shift-click
  const check = (name: string, id: string): void => {
    if (!form) return;
    const field = form.elements.namedItem(name);
    if (field !== null && "tagName" in field && (field as Element).tagName === "SELECT") (field as HTMLSelectElement).value = id;
    else for (const radio of Array.from(form.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`))) radio.checked = radio.value === id;
  };
  // The page says what is chosen on every redraw: the panel answers only a change of it.
  let last = "";
  const chosen = (ring: readonly string[]): void => {
    const key = ring.join("\n");
    if (key === last) return;
    last = key;
    connected?.querySelector("[data-analyse-chosen]")?.remove();
    if (!connected || !form || ring.length < 2) return;
    const box = make("div");
    box.className = "analyse-panel__chosen";
    box.dataset["analyseChosen"] = "";
    box.setAttribute("role", "status");
    if (ring.length === 2) {
      check("source", ring[0] as string);
      check("target", ring[1] as string);
      box.textContent = ANALYSE_WORDS.filled;
    } else {
      const button = make("button", ANALYSE_WORDS.tabs.connected);
      button.type = "button";
      button.className = "govuk-button govuk-button--secondary";
      button.addEventListener("click", () => hooks.go(connectChosenHref(hooks.caseId, ring)));
      box.append(make("p", ANALYSE_WORDS.selected(ring.length)), button);
    }
    connected.querySelector("[data-analyse-hint]")?.after(box);
    show("connected");
  };

  // ------------------------------------------------------------------------------------------------------------------- Metrics
  const metrics = bodyOf("metrics");
  if (metrics && hooks.most.length > 0) {
    const button = make("button", ANALYSE_WORDS.showOnGraph);
    button.type = "button";
    button.className = "govuk-button govuk-button--secondary";
    const said = make("p");
    said.setAttribute("role", "status");
    button.addEventListener("click", () => {
      hooks.clear();
      const held = hooks.most.filter((id) => hooks.holds(id));
      hooks.light(held, []);
      said.textContent = ANALYSE_WORDS.shownOnGraph(held.length);
    });
    metrics.querySelector("[data-analyse-most]")?.after(button, said);
  }
  return { chosen };
}

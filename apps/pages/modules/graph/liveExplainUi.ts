// The live graph page's explanation of a group shown as one, wired to the DOM (slice GG4i3; scenario RS8 to RS16): the selected item's
// group in its panel ("Shown as one with …" and *Why are these shown as one?*), the same offer as the last entry of the item's menu, the
// explanation's panel (its heading focused on opening, Escape and *Close* giving the focus back to the canvas), and what the page says
// when the case's matches change. The call, the reading, the rows and the words are `liveExplain.ts`'s. Elements are made with
// `createElement` and text set with `textContent` (decision 3); no id of an item or a group is ever written into the page.
import type { WorkingSetGraph } from "@ospreyflow/glass-shared";

import { EXPLAIN_WORDS, groupOf } from "./liveExplain.js";
import type { MatchPanel } from "./liveMatchUi.js";

export interface ExplainContext {
  /** W1 (0.7.7; M1, D-376): the match panel, which draws *Explain the cluster* from `GET …/clusters/{cluster}/explained`. */
  panel: MatchPanel;
  caseId: string;
  csrf: string;
  canvas: HTMLElement;
  graph(): WorkingSetGraph | undefined;
  /** What an item is called on the page (its label, never its id). */
  labelOf(id: string): string;
  /** Says a sentence in the page's polite notice region. */
  say(words: string): void;
}

export interface ExplainHandle {
  /** The selected item's panel: its group, if it is in one, and the offer. */
  panelFor(nodeId: string | null): void;
  /** The item's own menu entries: the offer, when the item is in a group. */
  menuItems(nodeId: string): { says: string; act: () => void }[];
  /** The stream's marker that the case's matches have changed (`resolution_threshold` or `manual_resolution`). */
  reprojected(reason: string): void;
}

const byId = <T extends HTMLElement>(id: string): T | null => document.getElementById(id) as T | null;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag);
  if (text !== undefined) made.textContent = text;
  return made;
};

export function attachExplain(ctx: ExplainContext): ExplainHandle {
  const groupBox = byId("live-graph-panel-group");
  const strictnessSaid = byId("match-strictness-changed");
  // With scripts on the explanation is offered, so the section's scripts-off sentence goes.
  byId("match-strictness-explain-scripts")?.setAttribute("hidden", "");
  // W1 (0.7.7; Q3 (a)): the group's explanation is the match panel's *Explain the cluster*; the old table of pairs goes.
  // The panel keeps the page's own heading for a group's explanation ("Why these are shown as one", the template's `explainTitle`).
  const title = byId("live-explain-heading")?.textContent ?? undefined;
  const open = (clusterId: string): void => ctx.panel.openCluster(clusterId, title);

  return {
    panelFor(nodeId) {
      if (!groupBox) return;
      const graph = ctx.graph();
      const group = nodeId === null || !graph ? null : groupOf(graph, nodeId);
      if (group === null) {
        groupBox.replaceChildren();
        return;
      }
      const offer = el("button", EXPLAIN_WORDS.offer);
      offer.type = "button";
      offer.className = "govuk-button govuk-button--secondary";
      offer.addEventListener("click", () => open(group.clusterId));
      groupBox.replaceChildren(document.createTextNode(`${EXPLAIN_WORDS.shownWith(group.others.map(ctx.labelOf))} `), offer);
    },
    menuItems(nodeId) {
      const graph = ctx.graph();
      const group = graph ? groupOf(graph, nodeId) : null;
      return group === null ? [] : [{ says: EXPLAIN_WORDS.offer, act: () => open(group.clusterId) }];
    },
    reprojected(reason) {
      // A group's explanation is stale once the case's matches change; the match panel on a link stays, to say what was recorded.
      if (ctx.panel.showsAGroup()) ctx.panel.close();
      ctx.say(EXPLAIN_WORDS.changed);
      if (reason === "resolution_threshold" && strictnessSaid) strictnessSaid.textContent = EXPLAIN_WORDS.strictnessChanged;
    },
  };
}

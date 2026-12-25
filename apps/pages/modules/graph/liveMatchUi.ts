// The live graph's match panel, wired to the DOM (W1, 0.7.7; M1, D-376; the approved prototype's `ofWhy`): in the explanation's place on
// the page (`#live-explain`), *Why these records are probably the same person* for a same-as link, and *Explain the cluster*. Its heading
// is focused on opening; Escape and *Close* put it away and give the focus back to the canvas. The calls, readings and words are
// `liveMatch.ts`'s. Elements are made with `createElement` and text set with `textContent`; no id of an item, a link or a cluster is
// written into the page.
import type { WorkingSetGraph } from "@ospreyflow/glass-shared";

import { submittedHref } from "../../server/views/submittedWords.js";
import { MATCH_WORDS, fieldName, matchCalls, percent, reasonProblem, valueOn, weightSaid, weightsOf } from "./liveMatch.js";
import type { Cluster, Match } from "./liveMatch.js";

export interface MatchContext {
  caseId: string;
  csrf: string;
  canvas: HTMLElement;
  graph(): WorkingSetGraph | undefined;
  /** What an item is called on the page (its label, never its id). */
  labelOf(id: string): string;
  /** What the reader may do here, as the page read their rights and level: each button is drawn only for its holder. */
  may(): { confirm: boolean; notSame: boolean; ai: boolean };
  /** The item's group as the page's store holds it, for *Explain the cluster*; `null` for none. */
  clusterOf(nodeId: string): string | null;
  /** Says a sentence in the page's polite notice region. */
  say(words: string): void;
}

export interface MatchPanel {
  /** *Why we think so* on a same-as link: its two ends. */
  openLink(linkId: string, a: string, b: string): void;
  /** *Explain the cluster* on its own (the item's *Why are these shown as one?*), under `title`. */
  openCluster(clusterId: string, title?: string): void;
  close(): void;
  isOpen(): boolean;
  /** Whether it shows a group's explanation on its own, which a change to the case's matches makes stale. */
  showsAGroup(): boolean;
}

const byId = <T extends HTMLElement>(id: string): T | null => document.getElementById(id) as T | null;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag);
  if (text !== undefined) made.textContent = text;
  if (className !== undefined) made.className = className;
  return made;
};
const button = (text: string, secondary: boolean, action: string): HTMLButtonElement => {
  const made = el("button", text, secondary ? "govuk-button govuk-button--secondary" : "govuk-button");
  made.type = "button";
  made.dataset["action"] = action;
  return made;
};
const table = (caption: string, headers: string[], rows: (string | HTMLElement)[][], className: string): HTMLTableElement => {
  const made = el("table", undefined, `govuk-table ${className}`);
  made.append(el("caption", caption, "govuk-table__caption govuk-visually-hidden"));
  const head = el("thead");
  const headRow = el("tr");
  for (const h of headers) {
    const th = el("th", h);
    th.scope = "col";
    headRow.append(th);
  }
  head.append(headRow);
  const body = el("tbody");
  for (const row of rows) {
    const tr = el("tr");
    row.forEach((cell, at) => {
      const td = at === 0 ? el("th") : el("td");
      if (at === 0) (td as HTMLTableCellElement).scope = "row";
      if (typeof cell === "string") td.textContent = cell;
      else td.append(cell);
      tr.append(td);
    });
    body.append(tr);
  }
  made.append(head, body);
  return made;
};
const section = (title: string, ...children: (Node | null)[]): HTMLElement => {
  const made = el("section", undefined, "live-match__section");
  made.append(el("h3", title, "govuk-heading-s"), ...children.filter((c): c is Node => c !== null));
  return made;
};

export function attachMatchPanel(ctx: MatchContext): MatchPanel {
  const calls = matchCalls(ctx.caseId, ctx.csrf);
  const panel = byId("live-explain");
  const heading = byId("live-explain-heading");
  const status = byId("live-explain-status");
  const body = byId("live-explain-table");
  /** Each opening's number: an answer to an older one is not drawn. */
  let asked = 0;
  let group = false;

  const close = (): void => {
    asked += 1;
    if (!panel) return;
    const hadFocus = panel.contains(document.activeElement);
    panel.hidden = true;
    body?.replaceChildren();
    if (status) status.textContent = "";
    if (hadFocus) ctx.canvas.focus();
  };
  const opening = (title: string): number | null => {
    if (!panel || !heading || !status || !body) return null;
    const mine = (asked += 1);
    heading.textContent = title;
    body.replaceChildren();
    status.textContent = MATCH_WORDS.reading;
    panel.hidden = false;
    heading.focus();
    return mine;
  };

  /** The cluster's records, where each came from and how sure, the plain words, then the AI line to a holder of `ask_model`. */
  const drawCluster = async (into: HTMLElement, clusterId: string, mine: number, alone: boolean): Promise<void> => {
    const read = await calls.cluster(clusterId);
    if (mine !== asked) return;
    if ("refused" in read) {
      // A group gone since, asked on its own: said as no longer shown as one, the panel put away (RS13), never an error to retry.
      if (alone && read.refused === MATCH_WORDS.gone) {
        close();
        ctx.canvas.focus();
        ctx.say(MATCH_WORDS.groupGone);
        return;
      }
      into.replaceChildren(el("p", read.refused, "govuk-body"));
      return;
    }
    const cluster: Cluster = read.ok;
    const rows = cluster.records.map((r) => [r.name, r.sources.join(", "), r.score === null ? MATCH_WORDS.byPerson : `${percent(r.score)}%`]);
    const plain = el("p", undefined, "govuk-body");
    plain.append(el("strong", MATCH_WORDS.plainWords), document.createTextNode(` ${cluster.plainWords}`));
    into.replaceChildren(
      el("h3", MATCH_WORDS.clusterTitle(cluster.records.length), "govuk-heading-s"),
      table(MATCH_WORDS.clusterTitle(cluster.records.length), [MATCH_WORDS.recordHeader, MATCH_WORDS.fromHeader, MATCH_WORDS.sureHeader], rows, "live-match__cluster"),
      plain,
    );
    if (!ctx.may().ai) return;
    const line = await calls.ai(clusterId);
    if (mine !== asked || line === null) return;
    const ai = el("div", undefined, "govuk-inset-text live-match__ai");
    ai.append(el("span", MATCH_WORDS.aiMark, "live-match__ai-mark"), document.createTextNode(" "), el("strong", MATCH_WORDS.aiSuggested), document.createTextNode(` ${line}`));
    into.append(ai);
  };

  const drawLink = (match: Match, threshold: number | null, said: { who: string; words: string } | null, a: string, b: string, mine: number): void => {
    if (!body || !status) return;
    status.textContent = "";
    const parts: HTMLElement[] = [];
    const tag = el("p", undefined, "govuk-body");
    tag.append(el("strong", MATCH_WORDS.tag, "govuk-tag govuk-tag--purple"));
    parts.push(el("p", MATCH_WORDS.pair(ctx.labelOf(a), ctx.labelOf(b)), "govuk-body-l"), tag);
    // How sure: the score, and the case's own setting.
    const sure = el("p", undefined, "govuk-body");
    if (match.score === null) sure.textContent = MATCH_WORDS.noScore;
    else {
      sure.append(el("strong", `${percent(match.score)}%`, "live-match__score"), document.createTextNode(MATCH_WORDS.likely));
      if (threshold !== null) sure.append(document.createTextNode(MATCH_WORDS.shownFrom(percent(threshold))));
    }
    parts.push(section(MATCH_WORDS.howSure, sure));
    // Where: each field side by side, the values the page itself holds, and its weight; the starting point and the total when recorded.
    if (match.fields.length === 0) parts.push(section(MATCH_WORDS.where, el("p", MATCH_WORDS.notRecorded, "govuk-body")));
    else {
      const graph = ctx.graph();
      const fieldCell = (name: string, hint: string | undefined): HTMLElement => {
        const cell = el("span");
        cell.append(el("strong", name));
        if (hint !== undefined) cell.append(el("br"), el("span", hint, "govuk-hint live-match__hint"));
        return cell;
      };
      const rows: (string | HTMLElement)[][] = match.fields.map((f) => [
        fieldCell(fieldName(f.name), MATCH_WORDS.agreed[f.agreed]),
        valueOn(graph, a, f.name),
        valueOn(graph, b, f.name),
        f.weight === null ? "" : weightSaid(f.weight),
      ]);
      const weights = weightsOf(match);
      if (weights !== null) {
        rows.push([fieldCell(MATCH_WORDS.startingPoint, MATCH_WORDS.startingHint), "", "", weightSaid(weights.start)]);
        rows.push([fieldCell(MATCH_WORDS.total, undefined), "", "", MATCH_WORDS.totalIs(weightSaid(weights.total), percent(match.score ?? 0))]);
      }
      parts.push(section(MATCH_WORDS.where, el("p", MATCH_WORDS.whereHint, "govuk-body"),
        table(MATCH_WORDS.where, [MATCH_WORDS.fieldHeader, ctx.labelOf(a), ctx.labelOf(b), MATCH_WORDS.weightHeader], rows, "live-match__fields")));
    }
    // With what.
    const list = el("dl", undefined, "govuk-summary-list live-match__with");
    const row = (key: string, value: string | null): void => {
      if (value === null || value === "") return;
      const wrap = el("div", undefined, "govuk-summary-list__row");
      wrap.append(el("dt", key, "govuk-summary-list__key"), el("dd", value, "govuk-summary-list__value"));
      list.append(wrap);
    };
    row(MATCH_WORDS.matchedBy, match.library);
    row(MATCH_WORDS.rules, match.rules);
    row(MATCH_WORDS.weights, match.weights === "trained" ? MATCH_WORDS.trained(match.trainedVersion ?? "") : match.weights === "default" ? MATCH_WORDS.defaultWeights : null);
    row(MATCH_WORDS.foundIn, match.whereWords);
    parts.push(section(MATCH_WORDS.withWhat, list));
    // Are they the same person? What was said before, then the three buttons, each to its holder.
    const out = el("div", undefined, "live-match__out");
    out.setAttribute("role", "status");
    out.setAttribute("aria-live", "polite");
    const may = ctx.may();
    const buttons = el("div", undefined, "govuk-button-group");
    if (may.confirm) buttons.append(button(MATCH_WORDS.confirm, false, "match-confirm"));
    if (may.notSame) buttons.append(button(MATCH_WORDS.notSame, true, "match-not-same"));
    const cluster = ctx.clusterOf(a);
    if (cluster !== null) buttons.append(button(MATCH_WORDS.explainCluster, true, "match-cluster"));
    const saidBy = said === null ? null : (() => {
      const inset = el("div", undefined, "govuk-inset-text");
      inset.append(el("strong", said.who), document.createTextNode(` ${said.words}`));
      return inset;
    })();
    parts.push(section(MATCH_WORDS.same, saidBy, may.confirm ? el("p", MATCH_WORDS.nothingMerged, "govuk-body") : null, buttons, out,
      may.notSame ? el("p", MATCH_WORDS.recordedHint, "govuk-hint") : null));
    body.replaceChildren(...parts);

    buttons.querySelector('[data-action="match-confirm"]')?.addEventListener("click", () => {
      void calls.confirm(a, b).then((refused) => {
        if (mine !== asked) return;
        if (refused !== null) {
          out.replaceChildren(el("p", refused, "govuk-body"));
          return;
        }
        const done = el("div", undefined, "govuk-inset-text live-match__sent");
        const open = el("a", MATCH_WORDS.openSubmitted, "govuk-link");
        open.href = submittedHref(ctx.caseId);
        done.append(el("strong", MATCH_WORDS.sent), document.createTextNode(MATCH_WORDS.sentRest), open);
        out.replaceChildren(done);
        open.focus();
      });
    });
    buttons.querySelector('[data-action="match-not-same"]')?.addEventListener("click", () => {
      const group = el("div", undefined, "govuk-form-group");
      const label = el("label", MATCH_WORDS.whyLabel, "govuk-label govuk-label--s");
      label.htmlFor = "live-match-why";
      const hint = el("div", MATCH_WORDS.whyHint, "govuk-hint");
      hint.id = "live-match-why-hint";
      const error = el("p", undefined, "govuk-error-message");
      error.id = "live-match-why-error";
      error.hidden = true;
      const box = el("textarea", undefined, "govuk-textarea");
      box.id = "live-match-why";
      box.rows = 3;
      box.setAttribute("aria-describedby", "live-match-why-hint");
      const save = button(MATCH_WORDS.recordIt, false, "match-record");
      group.append(label, hint, error, box);
      out.replaceChildren(group, save);
      box.focus();
      save.addEventListener("click", () => {
        const wrong = reasonProblem(box.value);
        if (wrong !== null) {
          error.textContent = wrong;
          error.hidden = false;
          group.classList.add("govuk-form-group--error");
          box.setAttribute("aria-describedby", "live-match-why-hint live-match-why-error");
          box.focus();
          return;
        }
        void calls.notTheSame(a, b, box.value).then((answer) => {
          if (mine !== asked) return;
          if ("refused" in answer) {
            out.replaceChildren(el("p", answer.refused, "govuk-body"));
            return;
          }
          const done = el("div", undefined, "govuk-inset-text");
          done.append(el("strong", MATCH_WORDS.recorded), document.createTextNode(answer.kept ? MATCH_WORDS.recordedKept : ""));
          out.replaceChildren(done);
          heading?.focus();
        });
      });
    });
    buttons.querySelector('[data-action="match-cluster"]')?.addEventListener("click", () => {
      if (cluster === null) return;
      out.replaceChildren(el("p", MATCH_WORDS.reading, "govuk-body"));
      void drawCluster(out, cluster, mine, false);
    });
  };

  panel?.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    close();
    ctx.canvas.focus();
  });
  panel?.querySelector('button[data-action="explain-close"]')?.addEventListener("click", () => {
    close();
    ctx.canvas.focus();
  });

  return {
    openLink(linkId, a, b) {
      group = false;
      const mine = opening(MATCH_WORDS.title);
      if (mine === null) return;
      void Promise.all([calls.match(linkId), calls.threshold(), calls.said(a, b)]).then(([match, threshold, said]) => {
        if (mine !== asked || !status) return;
        if ("refused" in match) {
          status.textContent = match.refused;
          return;
        }
        drawLink(match.ok, "ok" in threshold ? threshold.ok : null, said, a, b, mine);
      });
    },
    openCluster(clusterId, title = MATCH_WORDS.explainCluster) {
      group = true;
      const mine = opening(title);
      if (mine === null || !body || !status) return;
      status.textContent = "";
      void drawCluster(body, clusterId, mine, true);
    },
    close,
    isOpen: () => panel !== null && !panel.hidden,
    showsAGroup: () => group && panel !== null && !panel.hidden,
  };
}

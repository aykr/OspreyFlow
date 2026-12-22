/**
 * The library's `askTrace` pattern (UX foundations 1.8.0; 0.7.6 F6, items 3.5 and 3.9; D-026; the frozen v8 prototype's `ask.html`
 * `marks()`, `chipsOf()`, the steps table, `svgFlow()` and `asText()`): "How this was answered", a fold closed until opened, its summary the
 * steps' marks (said in words to a screen reader); inside, what was looked up and what was read from text, the steps with their marks, and
 * "What it read, by stage": the key, the drawing in four stages drawn by the server as SVG, and the same content as text. A source read but
 * cited by no sentence is grey, dashed, "read, not cited", below the cited ones (D-026). "Looked up" is a solid line and "read from text" a
 * dashed one, and each is said in words. **Names are for the asker only (rule 3): the pattern draws only what the caller passes.**
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the fold open at first, or its marks not said in words                                                      -> AT1
 *  - Looked up, Read from text or Carried forward wrong, or drawn when there is nothing of that kind             -> AT2
 *  - a step missing, or its mark not said in words in the table                                                  -> AT3
 *  - the drawing not the server's SVG, a stage missing, a node missing, or one not passed drawn                  -> AT4
 *  - a source read and not cited drawn like a cited one, or above them (D-026); a flagged one not said            -> AT5
 *  - "looked up" and "read from text" drawn alike, or a sentence's kind wrong                                    -> AT6
 *  - the drawing without its text equivalent, or the text saying less than the drawing                          -> AT7
 *  - a name drawn that the caller did not pass (rule 3)                                                          -> AT8
 *  - "and N more" not drawn, or its names not in the text                                                        -> AT9
 *  - a colour outside the pack's palette, or meaning carried by colour alone                                     -> AT10
 *  - a caller's words drawn as markup, or the drawing not accessible                                             -> AT11
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { drawn, scriptsOff, serialised } from "./atomDom.js";

interface Source {
  label: string;
  name: string;
  type: string;
  how: string;
  cited?: boolean;
  flagged?: boolean;
  from?: string[];
}
interface Trace {
  question: string;
  read: { id: string; name: string; type: string }[];
  sources: Source[];
  sentences: { text: string; sources: string[]; sourced: boolean }[];
  more?: { count: number; names?: string[] };
  [k: string]: unknown;
}
const CONTRACT = patternContractFolder();
const SAMPLE = (JSON.parse(readFileSync(join(CONTRACT, "askTrace.json"), "utf8")) as { params: Trace }).params;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const off = (params: Record<string, unknown> = SAMPLE) => scriptsOff(drawn("askTrace", params));
const STAGES = ["1 Your question", "2 What it read", "3 Sources", "4 The answer"];
const svgTexts = (doc: Document): string[] => Array.from(doc.querySelectorAll("svg text, svg title")).map(words);

describe("askTrace", () => {
  it("AT1: a fold closed until opened, How this was answered, its marks a strip hidden from a screen reader and said in words", () => {
    const doc = off();
    const fold = doc.querySelector("details[data-ask-trace]");
    expect(fold?.hasAttribute("open")).toBe(false);
    const summary = fold?.querySelector("summary");
    const strip = summary?.querySelector("[data-ask-marks]");
    expect(strip?.getAttribute("aria-hidden")).toBe("true");
    expect(words(strip)).toBe("✓✓!✓✓!");
    expect(words(summary?.querySelector("[data-ask-marks-said]"))).toBe("Asked: done, Read: done, Checks: check, Routed: done, Model: done, After: check");
    expect(summary?.querySelector("[data-ask-marks-said]")?.className).toContain("visually-hidden");
  });

  it("AT2: what was looked up and what was read from text, and Carried forward only when a turn was carried", () => {
    const doc = off();
    expect(Array.from(doc.querySelectorAll("[data-ask-chip]")).map(words)).toEqual(["✓ Looked up 4 items · 3 graph facts, by name or attribute", "… Read from text 3 documents, by the model"]);
    const carried = off({ ...SAMPLE, counts: { items: 1, facts: 0, documents: 0, carried: 1 } });
    expect(Array.from(carried.querySelectorAll("[data-ask-chip]")).map(words)).toEqual(["✓ Looked up 1 item, by name or attribute", "↻ Carried forward 1 earlier turn, sent inside the same fence as the documents"]);
  });

  it("AT3: the steps as a table, each its name, its words and its mark, the mark said in words", () => {
    const doc = off();
    const rows = Array.from(doc.querySelectorAll("[data-ask-steps] tbody tr"));
    const cells = (r: Element) => Array.from(r.children).map(words).join(" ");
    expect(rows.map(cells)).toEqual([
      "✓ done Asked You, with the right to ask and Editor on this case",
      "✓ done Read Your selection: 3 documents, 3 graph facts",
      "! check Checks Size: within the limit. Planted text found in [3]. Your limit: 5 of 40 this hour",
      "✓ done Routed Granite 4 Tiny, on this service. Gemini Flash could not answer: a dataset does not allow it",
      "✓ done Model Granite 4 Tiny, answered in 3 min 12 s",
      "! check After 4 sources cited, 0 dropped. 1 sentence with no source",
    ]);
    expect(rows.map((r) => words(r.querySelector("th")))).toEqual(["Asked", "Read", "Checks", "Routed", "Model", "After"]);
    const you = off({ ...SAMPLE, steps: [{ name: "Changed by you", mark: "you", words: "Left out [3]" }] });
    expect(cells(you.querySelector("[data-ask-steps] tbody tr") as Element)).toBe("✎ changed by you Changed by you Left out [3]");
  });

  it("AT4: the drawing is the server's SVG in four stages, one box for the question, each item read, each source and each sentence", () => {
    const doc = off();
    const svg = doc.querySelector("[data-ask-flow] svg");
    expect(svg?.getAttribute("role")).toBe("img");
    expect(svg?.getAttribute("aria-label")).toBe("How this was answered, as a drawing. The same content is available as text.");
    expect(Array.from(svg?.querySelectorAll("[data-stage]") ?? []).map(words)).toEqual(STAGES);
    const col = (n: number) => Array.from(svg?.querySelectorAll(`[data-node-col='${n}'] title`) ?? []).map(words);
    expect(col(0)).toEqual([SAMPLE.question]);
    expect(col(1)).toEqual(SAMPLE.read.map((r) => r.name));
    expect(col(2).sort()).toEqual(SAMPLE.sources.map((s) => s.name).sort());
    expect(col(3)).toEqual(SAMPLE.sentences.map((s) => s.text));
    expect(doc.querySelectorAll("script")).toHaveLength(0);
  });

  it("AT5: a source read and not cited is grey, dashed, said read, not cited, and below the cited ones (D-026); a flagged one is marked and said", () => {
    const doc = off();
    const sources = Array.from(doc.querySelectorAll("[data-node-col='2']"));
    expect(sources.map((n) => n.getAttribute("data-node"))).toEqual(["[1]", "[3]", "[G-2]", "[G-3]", "[G-4]", "[2]"]);
    const uncited = sources.at(-1) as Element;
    const box = uncited.querySelector("rect[data-box]");
    expect(box?.getAttribute("stroke")).toBe("#b1b4b6");
    expect(box?.getAttribute("stroke-dasharray")).toBeTruthy();
    expect(uncited.getAttribute("data-label")).toBe("PIN calls extract.csv, [2] · Document · read, not cited");
    for (const cited of sources.slice(0, -1)) expect(cited.querySelector("rect[data-box]")?.getAttribute("stroke-dasharray")).toBeNull();
    const flagged = doc.querySelector("[data-node='[3]']");
    expect(flagged?.querySelector("[data-flag]")).not.toBeNull();
    expect(flagged?.getAttribute("data-label")).toBe("Intercepted letter, 9 March.pdf, [3] · Document · flagged");
  });

  it("AT6: looked up is a solid line and read from text a dashed one, with a key in words; each sentence says which it rests on", () => {
    const doc = off();
    const edges = Array.from(doc.querySelectorAll("[data-ask-flow] path[data-how]"));
    expect(edges.length).toBeGreaterThan(0);
    for (const e of edges) {
      const dashed = e.getAttribute("stroke-dasharray") !== null;
      expect(dashed, `${e.getAttribute("data-from")} to ${e.getAttribute("data-to")}`).toBe(e.getAttribute("data-how") === "read-from-text");
    }
    const into = (to: string) => edges.filter((e) => e.getAttribute("data-to") === to).map((e) => `${e.getAttribute("data-from")} ${e.getAttribute("data-how")}`);
    expect(into("s0")).toEqual(["[1] read-from-text"]);
    expect(into("s1")).toEqual(["[G-2] looked-up"]);
    expect(into("s4")).toEqual([]);
    expect(Array.from(doc.querySelectorAll("[data-node-col='3']")).map((n) => n.getAttribute("data-kind"))).toEqual(["Read from text", "Looked up", "Looked up", "Read from text", "No source"]);
    const mixed = off({ ...SAMPLE, sentences: [{ text: "Both.", sources: ["[1]", "[G-2]"], sourced: true }] });
    expect(mixed.querySelector("[data-node-col='3']")?.getAttribute("data-kind")).toBe("From text and the graph");
    expect(Array.from(doc.querySelectorAll("[data-ask-key] > *")).map(words)).toEqual([
      "Looked up: matched by name or attribute in the case's data. Nothing interpreted.",
      "Read from text: the model read a document and drew this from it. Check the source.",
    ]);
  });

  it("AT7: the same content as text, under the drawing: every box by stage, and every line with looked up or read from text in words", () => {
    const doc = off();
    const text = doc.querySelector("details[data-ask-as-text]");
    expect(words(text?.querySelector("summary"))).toBe("Show as text");
    const rows = Array.from(text?.querySelectorAll("tbody tr") ?? []);
    expect(rows.map((r) => words(r.querySelector("th")))).toEqual(STAGES);
    const stageText = rows.map(words).join(" ");
    for (const node of Array.from(doc.querySelectorAll("svg [data-node] title"))) expect(stageText).toContain(words(node));
    const leads = Array.from(text?.querySelectorAll("[data-ask-leads] li") ?? []).map(words);
    const names = new Map(Array.from(doc.querySelectorAll("svg [data-node]")).map((n) => [n.getAttribute("data-node"), words(n.querySelector("title"))]));
    const edges = Array.from(doc.querySelectorAll("svg path[data-how]")).filter((e) => e.getAttribute("data-from") !== "q");
    expect(leads).toEqual(edges.map((e) => `${names.get(e.getAttribute("data-from"))} → ${names.get(e.getAttribute("data-to"))} (${e.getAttribute("data-how") === "looked-up" ? "looked up" : "read from text"})`));
    expect(leads.length).toBeGreaterThan(5);
  });

  it("AT8: names are the asker's only: the drawing and its text hold nothing the caller did not pass", () => {
    const decoy = { ...SAMPLE, author: "Priya Shah", owner: "Tom Reid", read: SAMPLE.read.map((r) => ({ ...r, unit: "Wing F intelligence unit", alias: "R. Vance (visit log)" })) };
    const doc = off(decoy);
    const all = words(doc.body);
    for (const leak of ["Priya Shah", "Tom Reid", "Wing F intelligence unit", "R. Vance (visit log)"]) expect(all).not.toContain(leak);
    const passed = [SAMPLE.question, ...SAMPLE.read.flatMap((r) => [r.name, r.type]), ...SAMPLE.sources.flatMap((s) => [s.name, s.label, s.type]), ...SAMPLE.sentences.map((s) => s.text)];
    const fixed = [...STAGES, "Question", "read, not cited", "flagged", "Looked up", "Read from text", "From text and the graph", "No source", "!"];
    const pieces = [...passed, ...fixed].sort((a, b) => b.length - a.length);
    for (const t of svgTexts(doc)) {
      let left = t;
      for (const p of pieces) left = left.split(p).join("").split(`${p.slice(0, 26)}…`).join("").split(`${p.slice(0, 31)}…`).join("");
      expect(left.replace(/[\s·…]/g, ""), `"${t}" holds words not passed`).toBe("");
    }
    const bare = off({ ...SAMPLE, question: "Q?", read: [], sources: [], sentences: [{ text: "Nothing.", sources: [], sourced: false }] });
    for (const name of [...SAMPLE.read.map((r) => r.name), ...SAMPLE.sources.map((s) => s.name)]) expect(words(bare.body)).not.toContain(name);
    expect(bare.querySelectorAll("svg [data-node]")).toHaveLength(2);
  });

  it("AT9: and N more is one box of what was read and not cited, and the text names them when the caller passes the names", () => {
    const more = off({ ...SAMPLE, more: { count: 18, names: ["A. Bell", "C. Okoro"] } });
    const box = more.querySelector("[data-node='more']");
    expect(box?.getAttribute("data-node-col")).toBe("1");
    expect(words(box?.querySelector("title"))).toBe("and 18 more");
    expect(box?.getAttribute("data-label")).toBe("and 18 more, read, not cited");
    expect(words(more.querySelector("[data-ask-also]"))).toBe("Also read, not cited: A. Bell, C. Okoro.");
    const counted = off({ ...SAMPLE, more: { count: 3 } });
    expect(counted.querySelector("[data-node='more']")).not.toBeNull();
    expect(counted.querySelector("[data-ask-also]")).toBeNull();
  });

  it("AT10: the drawing's colours are the pack's palette, and no meaning is carried by colour alone", () => {
    const tokens = readFileSync(join(CONTRACT, "..", "..", "design", "tokens.css"), "utf8");
    const govuk = /\[data-brand="govuk"\]\s*\{([\s\S]*?)\n\}/.exec(tokens)?.[1] ?? "";
    const plain = readFileSync(join(CONTRACT, "..", "..", "themes", "govuk", "plain.css"), "utf8");
    const palette = new Set([...`${govuk}\n${plain}`.matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => (m[0] as string).toLowerCase()));
    const used = new Set([...serialised(off({ ...SAMPLE, more: { count: 2 } })).matchAll(/(?:fill|stroke)="(#[0-9a-fA-F]{6})"/g)].map((m) => (m[1] as string).toLowerCase()));
    expect(used.size).toBeGreaterThan(3);
    for (const c of used) expect(palette.has(c), c).toBe(true);
    const askCss = plain.split("\n").filter((l) => l.includes(".app-ask-"));
    expect(askCss.length).toBeGreaterThan(0);
    for (const line of askCss) for (const m of line.matchAll(/#[0-9a-f]{6}\b/gi)) expect(palette.has((m[0] as string).toLowerCase()), m[0]).toBe(true);
    // Every node's kind is in its own words beside its colour: its type in its second line, and in its name for a screen reader.
    const doc = off();
    for (const n of Array.from(doc.querySelectorAll("svg [data-node]"))) expect(words(n.querySelectorAll("text")[1] ?? null)).not.toBe("");
  });

  it("AT11: a caller's words are drawn as text, and the drawing is accessible", async () => {
    const doc = off({ ...SAMPLE, question: "<script>x()</script>", read: [{ id: "a", name: "<b>bold</b>", type: "Person" }] });
    expect(doc.querySelector("script, svg b, td b")).toBeNull();
    expect(svgTexts(doc)).toContain("<b>bold</b>");
    expect((await accessibilityProblems(serialised(off()))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});

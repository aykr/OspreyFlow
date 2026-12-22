// Step 1a's import check (ADR-160 decision 7; 0.7.6 item 9.3): every import from one area of the pages service into another, as a
// report. It never fails on what it finds in 0.7.6 (the walls come in 0.7.7, step 1b); it fails only when it cannot read the area list.
//
// What it reads, in `apps/pages/` (`server/`, `views/`, `tree-govuk/`, `modules/`, `identity-govuk/` and the area folders `areas/`):
//   TypeScript and JavaScript   `import … from "x"`, `import "x"`, `import("x")` and `export … from "x"`, with a relative "x"
//                               (a package's name is the library or a dependency, never an area);
//   Nunjucks                    `{% include "x" %}`, `{% import "x" as … %}`, `{% from "x" import … %}` and `{% extends "x" %}`, with
//                               a quoted name, looked up in the app's template folders in the server's order (`server/app.ts`);
//                               a name found in none of them is the pack's (`packages/themes/<pack>/`), the library.
// Where each end belongs: a file in `areas/<id>/` is in area `<id>`; any other file is placed by the area list (`areas.json`), the
// longest listed path that holds it deciding. An import is reach-across when both ends are in areas (the shell group counts as one)
// and the areas differ. The common layer, the library and a file the list does not place are never reach-across; the files the
// list does not place are reported on their own.
//
//   node scripts/reachAcross.mjs        prints the report; exits 0 whatever it finds
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative, sep } from "node:path";

export const APP_DIR = join(import.meta.dirname, "..");
export const AREAS_FILE = join(APP_DIR, "areas.json");
export const SCANNED = ["server", "views", "tree-govuk", "modules", "identity-govuk", "areas"];
/** The app's own template folders, in the order the GOV.UK tree's server looks a name up (`server/app.ts`): the pack-neutral views, then
 *  the area folders' views, then, after the pack's own, the tree's pages and the identity's. */
export const TEMPLATE_DIRS = ["views", "tree-govuk", "identity-govuk"];

const CODE = /\.(?:ts|mts|mjs|js)$/;
const TS_IMPORTS = [
  /\bimport\s+(?:type\s+)?[\w*${}\s,]*?\s+from\s+["']([^"']+)["']/g,
  /\bimport\s+["']([^"']+)["']/g,
  /\bimport\(\s*["']([^"']+)["']\s*\)/g,
  /\bexport\s+(?:type\s+)?(?:\*|\{[^}]*\})(?:\s+as\s+\w+)?\s+from\s+["']([^"']+)["']/g,
];
const NJK_IMPORTS = [
  [/\{%-?\s*include\s+["']([^"']+)["']/g, "include"],
  [/\{%-?\s*import\s+["']([^"']+)["']/g, "import"],
  [/\{%-?\s*from\s+["']([^"']+)["']\s+import\b/g, "from"],
  [/\{%-?\s*extends\s+["']([^"']+)["']/g, "extends"],
];

const posix = (path) => path.split(sep).join("/");

/** The text with its comments blanked, so an import named in a comment is not read as one. */
function withoutComments(text, njk) {
  if (njk) return text.replace(/\{#[\s\S]*?#\}/g, " ");
  return text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
}

function* files(root, dir) {
  const at = join(root, dir);
  if (!existsSync(at)) return;
  for (const name of readdirSync(at).sort()) {
    const path = join(at, name);
    if (statSync(path).isDirectory()) yield* files(root, join(dir, name));
    else if (CODE.test(name) || name.endsWith(".njk")) yield posix(join(dir, name));
  }
}

/** The area list: `{ areas: [{ id, paths }], common: { paths } }`. */
export function readAreas(file = AREAS_FILE) {
  const list = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(list.areas)) throw new Error(`${file} has no "areas" list`);
  return list;
}

/** Where a file belongs: an area's id, "common", or null when nothing places it. */
export function groupOf(file, list) {
  const inFolder = /^areas\/([^/]+)\//.exec(file);
  if (inFolder) return list.areas.some((a) => a.id === inFolder[1]) ? inFolder[1] : null;
  let best = null;
  let length = -1;
  const consider = (path, group) => {
    const holds = path.endsWith("/") ? file.startsWith(path) : file === path;
    if (holds && path.length > length) {
      best = group;
      length = path.length;
    }
  };
  for (const area of list.areas) for (const path of area.paths ?? []) consider(path, area.id);
  for (const path of list.common?.paths ?? []) consider(path, "common");
  return best;
}

/** A relative TypeScript import, as the app file it names, or null when it names none. */
function resolveCode(root, from, spec) {
  if (!spec.startsWith(".")) return null;
  const base = normalize(join(dirname(from), spec));
  const stem = base.replace(/\.(?:js|mjs)$/, "");
  for (const candidate of [base, `${stem}.ts`, `${stem}.mts`, `${stem}.mjs`, `${stem}.js`, join(base, "index.ts")]) {
    if (existsSync(join(root, candidate)) && statSync(join(root, candidate)).isFile()) return posix(candidate);
  }
  return null;
}

/** A template name, as the app file the server would find first, or null when it is the pack's (or no file at all). */
function resolveTemplate(root, name, areaIds) {
  for (const dir of [TEMPLATE_DIRS[0], ...areaIds.map((id) => `areas/${id}/views`), ...TEMPLATE_DIRS.slice(1)]) {
    const candidate = posix(join(dir, name));
    if (existsSync(join(root, candidate))) return candidate;
  }
  return null;
}

/** Every import the app's files make of other app files: `{ from, to, kind }`. */
export function importsOf(root = APP_DIR, list = readAreas()) {
  const ids = list.areas.map((a) => a.id);
  const found = [];
  for (const dir of SCANNED) {
    for (const file of files(root, dir)) {
      const njk = file.endsWith(".njk");
      const text = withoutComments(readFileSync(join(root, file), "utf8"), njk);
      if (njk) {
        for (const [pattern, kind] of NJK_IMPORTS) {
          for (const m of text.matchAll(pattern)) {
            const to = resolveTemplate(root, m[1], ids);
            if (to) found.push({ from: file, to, kind });
          }
        }
      } else {
        for (const pattern of TS_IMPORTS) {
          for (const m of text.matchAll(pattern)) {
            const to = resolveCode(root, file, m[1]);
            if (to) found.push({ from: file, to, kind: "import" });
          }
        }
      }
    }
  }
  return found;
}

/** The report: each import reaching from one area into another, and each file the list does not place. */
export function reachAcross(root = APP_DIR, list = readAreas()) {
  const across = [];
  for (const edge of importsOf(root, list)) {
    const fromArea = groupOf(edge.from, list);
    const toArea = groupOf(edge.to, list);
    if (fromArea && toArea && fromArea !== "common" && toArea !== "common" && fromArea !== toArea) {
      across.push({ ...edge, fromArea, toArea });
    }
  }
  const unplaced = [];
  for (const dir of SCANNED) for (const file of files(root, dir)) if (groupOf(file, list) === null) unplaced.push(file);
  return { across, unplaced };
}

/** The report in words, one line to an import, grouped by the two areas. */
export function reportText(report) {
  const lines = [`Reach-across (ADR-160, report only): ${report.across.length} imports from one area into another.`];
  const pairs = new Map();
  for (const a of report.across) {
    const key = `${a.fromArea} -> ${a.toArea}`;
    pairs.set(key, [...(pairs.get(key) ?? []), a]);
  }
  for (const [key, edges] of [...pairs].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`  ${key} (${edges.length})`);
    for (const e of edges) lines.push(`    ${e.from} ${e.kind} ${e.to}`);
  }
  lines.push(`Not placed by the area list: ${report.unplaced.length} files.`);
  for (const file of report.unplaced) lines.push(`  ${file}`);
  return lines.join("\n");
}

if (process.argv[1] && relative(process.argv[1], import.meta.filename) === "") {
  console.log(reportText(reachAcross()));
}

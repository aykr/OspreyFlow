// The import check (ADR-160 decision 7; 0.7.6 item 9.3 reported it, 0.7.7 step 1b makes it fail): every import from one area of the
// pages service into another. It prints the report and exits non-zero on a reach-across that is not on the allow-list
// (`reachAcrossAllowed.json`: importer, imported, reason), on an allow-list entry that no longer matches one (stale), and on a file the
// area list does not place. The frame's wall (ADR-163 step 3): an entry naming one of the frame's internals (`isFrameInternal`) is a failure
// itself, so no area import of them can be allowed; the door's entry, `server/door.ts`, is the one way in.
//
// What it reads, in `apps/pages/` (`server/`, `views/`, `tree-govuk/`, `modules/`, `identity-govuk/` and the area folders `areas/`):
//   TypeScript and JavaScript   `import … from "x"`, `import "x"`, `import("x")` and `export … from "x"`, with a relative "x"
//                               (a package's name is the library or a dependency, never an area);
//   Nunjucks                    `{% include "x" %}`, `{% import "x" as … %}`, `{% from "x" import … %}` and `{% extends "x" %}`, with
//                               a quoted name, looked up in the app's template folders in the server's order (`server/app.ts`);
//                               a name found in none of them is the pack's (`packages/themes/<pack>/`), the library.
// Where each end belongs: a file in `areas/<id>/` is in area `<id>`; any other file is placed by the area list (`areas.json`), the
// longest listed path that holds it deciding. An import is reach-across when both ends are in areas (the shell group counts as one)
// and the areas differ. The common layer and the library are never reach-across; a file the list does not place is a failure of its own.
//
//   node scripts/reachAcross.mjs        prints the report, then each failure; exits 1 on any, 0 on none
//   node scripts/reachAcross.mjs --root <app folder> --areas <areas.json> --allowed <allow-list>   the same on another app (the tests' own)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative, sep } from "node:path";

export const APP_DIR = join(import.meta.dirname, "..");
export const AREAS_FILE = join(APP_DIR, "areas.json");
export const ALLOWED_FILE = join(APP_DIR, "reachAcrossAllowed.json");
export const SCANNED = ["server", "views", "tree-govuk", "modules", "identity-govuk", "areas"];
/** The app's own template folders, in the order the GOV.UK tree's server looks a name up (`server/app.ts`): the pack-neutral views, then
 *  the area folders' views, then, after the pack's own, the tree's pages and the identity's. */
export const TEMPLATE_DIRS = ["views", "tree-govuk", "identity-govuk"];

const CODE = /\.(?:ts|mts|mjs|js)$/;
// Each shape, and whether it re-exports what it names (INT's read of ADR-163 step 3, point 2: the shapes written with no space,
// `import{x}from"…"` and `export*from"…"`, a template string with no `${}`, `import(new URL(…))`, `require` and `createRequire`).
const TS_IMPORTS = [
  [/\bimport\s*(?:type\b\s*)?[\w*${}\s,]*?\s*\bfrom\s*["']([^"']+)["']/g, false],
  [/\bimport\s*["']([^"']+)["']/g, false],
  [/\bimport\(\s*["'`]([^"'`$]+)["'`]\s*[,)]/g, false],
  [/\bimport\(\s*new\s+URL\(\s*["'`]([^"'`$]+)["'`]/g, false],
  [/\bexport\s*(?:type\b\s*)?(?:\*|\{[^}]*\})(?:\s*as\s+\w+)?\s*from\s*["']([^"']+)["']/g, true],
  [/\brequire\(\s*["'`]([^"'`$]+)["'`]\s*\)/g, false],
  [/\bcreateRequire\([^)]*\)\(\s*["'`]([^"'`$]+)["'`]\s*\)/g, false],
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
        for (const [pattern, reexport] of TS_IMPORTS) {
          for (const m of text.matchAll(pattern)) {
            const to = resolveCode(root, file, m[1]);
            if (to) found.push({ from: file, to, kind: "import", ...(reexport ? { reexport: true } : {}) });
          }
        }
        found.push(...boundRequires(root, file, text), ...reexportsByValue(root, file, text));
      }
    }
  }
  return found;
}

/** INT 106: `const req = createRequire(import.meta.url); req("./x.js")`: each name bound to a `createRequire(…)`, called with a path. */
function boundRequires(root, file, text) {
  const found = [];
  for (const bound of text.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*createRequire\(/g)) {
    for (const m of text.matchAll(new RegExp(`\\b${bound[1]}\\(\\s*["'\`]([^"'\`$]+)["'\`]\\s*\\)`, "g"))) {
      const to = resolveCode(root, file, m[1]);
      if (to) found.push({ from: file, to, kind: "import" });
    }
  }
  return found;
}

/** INT 106: a binding imported from a file and exported again by name (`import { x } from "…"; export { x }`, or `export default
 *  x`), a re-export of that file by value, as `export … from` is by name. */
function reexportsByValue(root, file, text) {
  const from = new Map();
  for (const m of text.matchAll(/\bimport\s*(?:type\b\s*)?([\w$]+\s*,\s*)?(\{[^}]*\}|\*\s*as\s+[\w$]+|[\w$]+)?\s*from\s*["']([^"']+)["']/g)) {
    const to = resolveCode(root, file, m[3]);
    if (!to) continue;
    const names = [];
    if (m[1]) names.push(m[1].replace(/[\s,]/g, ""));
    const clause = m[2] ?? "";
    if (clause.startsWith("{")) {
      for (const part of clause.slice(1, -1).split(",")) {
        const local = part.trim().split(/\s+as\s+/).pop();
        if (local) names.push(local.replace(/^type\s+/, ""));
      }
    } else if (clause.startsWith("*")) names.push(clause.split(/\s+as\s+/).pop().trim());
    else if (clause) names.push(clause.trim());
    for (const name of names) from.set(name, to);
  }
  const exported = [];
  for (const m of text.matchAll(/\bexport\s*\{([^}]*)\}(?!\s*from)/g)) {
    for (const part of m[1].split(",")) exported.push(part.trim().split(/\s+as\s+/)[0].replace(/^type\s+/, ""));
  }
  for (const m of text.matchAll(/\bexport\s+default\s+([\w$]+)\s*;?/g)) exported.push(m[1]);
  const found = [];
  for (const name of exported) if (from.has(name)) found.push({ from: file, to: from.get(name), kind: "import", reexport: true });
  return found;
}

/** The report: each import reaching from one area into another, and each file the list does not place. */
export function reachAcross(root = APP_DIR, list = readAreas()) {
  const across = [];
  const relayed = [];
  for (const edge of importsOf(root, list)) {
    const fromArea = groupOf(edge.from, list);
    const toArea = groupOf(edge.to, list);
    if (fromArea && toArea && fromArea !== "common" && toArea !== "common" && fromArea !== toArea) {
      across.push({ ...edge, fromArea, toArea });
    }
    // INT's read of step 3, point 1: a common file re-exporting a frame internal would let any area reach it with no reach-across;
    // the door's entry alone re-exports the shell (its door).
    // The door's entry is held as any common file: its own door (`areas/shell/server/door.ts`) is no internal, anything else is
    // (INT 106: the exclusion of the entry would have let it re-export an internal).
    if (edge.reexport && fromArea === "common" && isFrameInternal(edge.to)) relayed.push(edge);
  }
  const unplaced = [];
  for (const dir of SCANNED) for (const file of files(root, dir)) if (groupOf(file, list) === null) unplaced.push(file);
  return { across, relayed, unplaced };
}

/** The allow-list (step 1b; ADR-160 decision 7): `{ allowed: [{ importer, imported, reason }] }`, each a reach-across the walls let stand. */
export function readAllowed(path = ALLOWED_FILE) {
  const list = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(list.allowed)) throw new Error(`${path} has no "allowed" list`);
  for (const entry of list.allowed) {
    for (const name of ["importer", "imported", "reason"]) {
      if (typeof entry[name] !== "string" || entry[name].trim() === "") {
        throw new Error(`${path}: an entry has no "${name}": ${JSON.stringify(entry)}`);
      }
    }
  }
  return list;
}

/** The report held against the allow-list: `unlisted` are reach-across imports no entry names (new ones); `stale` are entries naming
 *  an import that is no longer reach-across (gone, moved into the common layer, or into the same area). */
export function wallCheck(report, allowed = readAllowed()) {
  const key = (importer, imported) => `${importer}\u0000${imported}`;
  const listed = new Set(allowed.allowed.map((e) => key(e.importer, e.imported)));
  const found = new Set(report.across.map((a) => key(a.from, a.to)));
  const unlisted = report.across.filter((a) => !listed.has(key(a.from, a.to)));
  const stale = allowed.allowed.filter((e) => !found.has(key(e.importer, e.imported)));
  return { unlisted, stale };
}

/** The report in words, one line to an import, grouped by the two areas. */
export function reportText(report) {
  const lines = [`Reach-across (ADR-160): ${report.across.length} imports from one area into another.`];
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

/** The door's entry for the areas (ADR-163 decision 2): in the common layer, the one way into the frame. */
export const DOOR_ENTRY = "server/door.ts";
/** True when `file` is one of the frame's internals (ADR-163 step 3): anything in `areas/shell/server/` but the door. Since step 2 every
 *  frame file is there (the adviser's 045), so the folder alone decides. */
export function isFrameInternal(file) {
  if (file === DOOR_ENTRY || file === "areas/shell/server/door.ts") return false;
  return file.startsWith("areas/shell/server/");
}

/** Every way the report fails the walls, in words: a reach-across not on the allow-list, a stale entry, a file the list does not place,
 *  and an allow-list entry naming a frame internal, which no entry may let through (ADR-163 step 3, the frame's wall). */
export function failures(report, allowed = readAllowed()) {
  const { unlisted, stale } = wallCheck(report, allowed);
  return [
    ...allowed.allowed
      .filter((e) => isFrameInternal(e.imported))
      .map((e) => `the frame's internals cannot be allowed (ADR-163 step 3): ${e.importer} -> ${e.imported}`),
    ...unlisted.map((a) => `not on the allow-list: ${a.from} ${a.kind} ${a.to} (${a.fromArea} -> ${a.toArea})`),
    ...stale.map((e) => `stale allow-list entry (no such reach-across now): ${e.importer} -> ${e.imported}`),
    ...(report.relayed ?? []).map((e) => `a common file re-exports the frame's internals (ADR-163 step 3): ${e.from} -> ${e.to}`),
    ...report.unplaced.map((file) => `not placed by the area list: ${file}`),
  ];
}

if (process.argv[1] && relative(process.argv[1], import.meta.filename) === "") {
  const args = process.argv.slice(2);
  const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
  const report = reachAcross(option("--root", APP_DIR), readAreas(option("--areas", AREAS_FILE)));
  console.log(reportText(report));
  const failed = failures(report, readAllowed(option("--allowed", ALLOWED_FILE)));
  for (const line of failed) console.error(line);
  console.log(`Walls: ${failed.length === 0 ? "pass" : `${failed.length} failures`}.`);
  process.exit(failed.length === 0 ? 0 : 1);
}

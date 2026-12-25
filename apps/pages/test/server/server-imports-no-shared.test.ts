/**
 * The pages server's built `dist` resolves no `@ospreyflow/glass-shared` at run time from a browser module: a server file's own import
 * of the package is bundled with it (`shared-entries.test.ts`), but a module under `modules/` that a server file imports is built to
 * `dist/modules/` as it is, and its import of the package is not found (INT's UX09e_red.md: `liveGraphWords.ts` imported
 * `modules/graph/liveActions.ts`, which imports the shared package, and the built server would not start: ERR_MODULE_NOT_FOUND).
 *
 * Which test fails if the rule is broken (rule 12):
 *  - a server file reaching `@ospreyflow/glass-shared` through a relative import into `modules/`, at any depth -> SI1
 *  - the walk not following an import (its own plant: a file that does reach the package is found)            -> SI2
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SHARED = "@ospreyflow/glass-shared";

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...filesUnder(path));
    else if (name.endsWith(".ts")) out.push(path);
  }
  return out;
}

/** The specifiers a file imports or re-exports (static forms; the server uses no dynamic import of a module). */
function importsOf(text: string): string[] {
  return [...text.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s+["']([^"']+)["']/g)].map((m) => m[1] as string);
}

/** The `.ts` file a relative `.js` specifier names, or nothing. */
function fileOf(from: string, spec: string): string | undefined {
  if (!spec.startsWith(".")) return undefined;
  const path = resolve(dirname(from), spec.replace(/\.js$/, ".ts"));
  return existsSync(path) ? path : undefined;
}

/** The chain from `start` to the shared package through relative imports into `modules/`, or nothing. */
export function reachesShared(start: string, read: (path: string) => string = (p) => readFileSync(p, "utf8")): string[] | undefined {
  const seen = new Set<string>();
  const walk = (path: string, chain: string[]): string[] | undefined => {
    if (seen.has(path)) return undefined;
    seen.add(path);
    for (const spec of importsOf(read(path))) {
      // A server file's own import of the package is bundled with it (`shared-entries.test.ts`); one inside a browser module under
      // `modules/`, built to `dist/modules/`, is not.
      if ((spec === SHARED || spec.startsWith(`${SHARED}/`)) && path.includes(`${join(PAGES, "modules")}`)) return [...chain, spec];
      const next = fileOf(path, spec);
      if (next !== undefined) {
        const found = walk(next, [...chain, relative(PAGES, next)]);
        if (found) return found;
      }
    }
    return undefined;
  };
  return walk(start, [relative(PAGES, start)]);
}

describe("the pages server reaches no @ospreyflow/glass-shared (INT's UX09e_red.md)", () => {
  it("SI1: no file under server/ reaches the shared package through a browser module it imports", () => {
    const offenders: string[] = [];
    // ADR-163 step 1: the area folders' server code (the shell's frame files among them) is server code too.
    for (const file of [join(PAGES, "server"), join(PAGES, "areas")].flatMap(filesUnder)) {
      const text = readFileSync(file, "utf8");
      // Only the imports into `modules/` are the trap; the server's own files never name the package.
      if (!importsOf(text).some((s) => s.includes("/modules/"))) continue;
      const chain = reachesShared(file);
      if (chain) offenders.push(chain.join(" -> "));
    }
    expect(offenders).toEqual([]);
  });

  it("SI2: the walk finds a file that does reach the package, through a module, as the real fault did", () => {
    const actions = join(PAGES, "modules", "graph", "liveActions.ts");
    // liveActions.ts itself imports the shared package (it is a browser module, bundled): the walk finds it from a server-like file.
    const planted = join(PAGES, "server", "views", "planted.ts");
    const read = (path: string): string => (path === planted ? 'import { FIND_WORDS } from "../../modules/graph/liveActions.js";\n' : readFileSync(path, "utf8"));
    expect(reachesShared(planted, read)).toEqual(["server/views/planted.ts", relative(PAGES, actions), SHARED]);
  });
});

/**
 * ADR-163 decision 2, held by step 2: "No area file reads `session.auth`, imports the session's internals or calls `accessTokenFor`."
 * An area page reaches sign-in and the session through the door (`server/door.ts`, the common layer's entry to
 * `areas/shell/server/door.ts`) and nothing else.
 *
 * WHAT AN AREA FILE IS. A `.ts` file that the import check (`apps/pages/scripts/reachAcross.mjs`, its own `groupOf` over the real `areas.json`)
 * places in an area other than the shell: a file in `server/` (or `modules/`, `views/`, …) listed under an area, or a file in
 * `areas/<id>/` with `<id>` not `shell`. The common layer is not an area (decision 1 keeps start-up and the Conduit's plumbing there),
 * and the shell's own files are the frame's. Imports are read by the check's own `importsOf`, so an import is found exactly as the
 * walls find it (comments blanked, relative specifiers resolved to the file).
 *
 * WHAT HOLDING THE TOKEN IS, in each shape the real code writes it:
 *  - `req.session.auth`, `req.session?.auth`, `session.auth` (a session held in a variable), `req.session!.auth`;
 *  - `req.session["auth"]`;
 *  - `const { auth } = req.session` (and `{ auth: record }`);
 *  - `(req.session as { auth?: … } | undefined)?.auth` (`basemapChoice.ts`, `liveGraph.ts`);
 *  - a call of `accessTokenFor(`;
 *  - an import of a frame internal: anything under `areas/shell/server/` but nothing else there (the door's own file included: an
 *    area takes the door from its entry, `server/door.ts`, which is allowed), and the six frame files that leave `server/` at the end of
 *    step 2, named wherever they are (`server/` or `areas/shell/server/`).
 *  A comment naming any of them does not count.
 *
 * Which case fails if the check is broken (rule 12; each plant takes the shape the real call site has, rule 15):
 *  - a read shape not recognised, or an import of an internal not found                      -> NA1 (one plant of each shape)
 *  - the shell's own files or the common layer reported, the entry refused, a comment counted -> NA2
 *  - a new file in the shell's folder not counted as internal                                  -> NA1 (an internal made up for the test)
 *  - the real app holding the token in an area file                                            -> NA0 (red until step 2's pages move)
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { APP_DIR, SCANNED, groupOf, importsOf, isFrameInternal as wallsInternal, readAreas } from "../../scripts/reachAcross.mjs";

type AreaList = ReturnType<typeof readAreas>;

/** The six frame files step 2 moved last into `areas/shell/server/` (the adviser's 045). */
export const STEP2_INTERNALS = ["accessToken.ts", "csrf.ts", "sessionStore.ts", "sessionPolicy.ts", "staging.ts", "providerSessions.ts"];
/** The door's entry for the areas, in the common layer: the one way in. */
export const DOOR_ENTRY = "server/door.ts";
const SHELL_SERVER = "areas/shell/server/";

/** True when `file` (an app path) is a file of the frame an area may not import: the wall's own internals (`reachAcross.mjs`'s
 *  `isFrameInternal`, one definition: INT's read of step 3, point 3) and, stricter here, the shell's own `door.ts`, which the wall leaves
 *  out only because an allow-list entry naming it is merely stale. An area takes the door through `server/door.ts` alone. */
export function isFrameInternal(file: string): boolean {
  return wallsInternal(file) || file === `${SHELL_SERVER}door.ts`;
}

/** The reads of the sign-in record, each as the real code writes it. */
const READS: [string, RegExp][] = [
  ["session.auth", /\bsession\s*!?\s*(?:\?\.|\.)\s*auth\b/g],
  ['session["auth"]', /\bsession\s*!?\s*(?:\?\.)?\[\s*["'`]auth["'`]\s*\]/g],
  ["{ auth } = session", /\{[^{}]*\bauth\b[^{}]*\}\s*=\s*[\w.?!]*\bsession\b/g],
  ["(session as …).auth", /\(\s*[\w.?!]*\bsession\s+as\b[^;]*?\)\s*!?\s*(?:\?\.|\.)\s*auth\b/g],
  ["accessTokenFor(", /\baccessTokenFor\s*\(/g],
];

/** The text with its comments blanked (as the import check reads code), keeping each line where it was. */
function withoutComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "))
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
}

function* tsFiles(root: string, dir: string): Generator<string> {
  const at = join(root, dir);
  if (!existsSync(at)) return;
  for (const name of readdirSync(at).sort()) {
    const path = join(at, name);
    if (statSync(path).isDirectory()) yield* tsFiles(root, `${dir}/${name}`);
    else if (name.endsWith(".ts")) yield `${dir}/${name}`;
  }
}

export interface Offence {
  file: string;
  area: string;
  line: number;
  what: string;
}

/** Every place an area file holds the token, reads the record or imports a frame internal. */
export function offences(root: string = APP_DIR, list: AreaList = readAreas()): Offence[] {
  const areaOf = (file: string): string | null => {
    const group = groupOf(file, list) as string | null;
    return group === null || group === "common" || group === "shell" ? null : group;
  };
  const found: Offence[] = [];
  for (const dir of SCANNED) {
    for (const file of tsFiles(root, dir)) {
      const area = areaOf(file);
      if (area === null) continue;
      const text = withoutComments(readFileSync(join(root, file), "utf8"));
      for (const [what, pattern] of READS) {
        for (const m of text.matchAll(pattern)) {
          found.push({ file, area, line: text.slice(0, m.index).split("\n").length, what });
        }
      }
    }
  }
  for (const edge of importsOf(root, list) as { from: string; to: string }[]) {
    if (!edge.from.endsWith(".ts")) continue;
    const area = areaOf(edge.from);
    if (area !== null && isFrameInternal(edge.to)) found.push({ file: edge.from, area, line: 0, what: `import ${edge.to}` });
  }
  return found.sort((a, b) => a.area.localeCompare(b.area) || a.file.localeCompare(b.file) || a.line - b.line || a.what.localeCompare(b.what));
}

/** The offences in words, grouped by area with a count of files and of offences each. */
export function offenceText(found: Offence[]): string {
  const lines = [`Area files holding the token (ADR-163 decision 2): ${found.length} in ${new Set(found.map((o) => o.file)).size} files.`];
  const byArea = new Map<string, Offence[]>();
  for (const o of found) byArea.set(o.area, [...(byArea.get(o.area) ?? []), o]);
  for (const [area, list] of byArea) {
    const files = [...new Set(list.map((o) => o.file))];
    lines.push(`  ${area}: ${files.length} files, ${list.length} offences`);
    for (const file of files) {
      const whats = list.filter((o) => o.file === file).map((o) => (o.line === 0 ? o.what : `${o.line}: ${o.what}`));
      lines.push(`    ${file}  [${whats.join("; ")}]`);
    }
  }
  return lines.join("\n");
}

const made: string[] = [];
afterEach(() => {
  for (const root of made.splice(0)) rmSync(root, { recursive: true, force: true });
});

function app(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "no-area-token-"));
  made.push(root);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), text);
  }
  return root;
}

/** The frame's files the plants import, so the import check resolves each to its file. */
const FRAME = {
  "server/door.ts": 'export * from "../areas/shell/server/door.js";\n',
  "areas/shell/server/door.ts": "export function requestContext(): void {}\n",
  "areas/shell/server/oidc.ts": "export const BACKCHANNEL_LOGOUT_PATH = 1;\n",
  "areas/shell/server/newFrameFile.ts": "export const made = 1;\n",
  ...Object.fromEntries(STEP2_INTERNALS.map((name) => [`areas/shell/server/${name}`, "export const x = 1; export class SessionEnded {}\n"])),
};

describe("the check finds each way an area holds the token (NA1, NA2)", () => {
  it("NA1: each shape the real code writes is reported, in a file in server/ placed by the list and in an area folder", () => {
    const list = readAreas();
    // Case workspace (server/cases.ts and server/basemapChoice.ts are listed under it): the reads as today's pages write them.
    const root = app({
      ...FRAME,
      "server/cases.ts": [
        "export function a(req: any) {",
        "  if (!req.session.auth || !settings) return;",
        "  const shown = req.session?.auth?.displayName;",
        "  const ctx = { req }; return ctx.req.session.auth!.csrfToken;",
        "}",
        "export function b(session: any) { if (!session.auth) throw new Error(); return session?.auth; }",
        'export function c(req: any) { return req.session["auth"]; }',
        "export function d(req: any) { const { auth } = req.session; const { auth: record, ...rest } = req.session; return [auth, record, rest]; }",
        "export async function e(req: any) { return await accessTokenFor(req.session.auth as NonNullable<typeof req.session.auth>); }",
        "",
      ].join("\n"),
      "server/basemapChoice.ts": "export function f(req: any) { return (req.session as { auth?: { subject?: unknown } } | undefined)?.auth?.subject; }\n",
      "server/liveGraph.ts": "export function g(req: any) { return (req.session as { auth?: { subject?: unknown } }).auth?.subject; }\n",
      // Load data, in its own folder: the six internals by name, the shell's own files and the door's own file imported directly.
      "areas/load-data/server/page.ts": [
        'import { SessionEnded, accessTokenFor } from "../../shell/server/accessToken.js";',
        'import type { x as csrf } from "../../shell/server/csrf.js";',
        'import { x as store } from "../../shell/server/sessionStore.js";',
        'import type { x as policy } from "../../shell/server/sessionPolicy.js";',
        'import { x as staged } from "../../shell/server/staging.js";',
        'export { x as ended } from "../../shell/server/providerSessions.js";',
        'import { BACKCHANNEL_LOGOUT_PATH } from "../../shell/server/oidc.js";',
        'import { requestContext } from "../../shell/server/door.js";',
        'const later = await import("../../shell/server/newFrameFile.js");',
        "",
      ].join("\n"),
    });
    const found = offences(root, list).map((o) => `${o.area} ${o.file} ${o.what}`);
    expect(found).toEqual([
      "case-workspace server/basemapChoice.ts (session as …).auth",
      "case-workspace server/cases.ts session.auth",
      "case-workspace server/cases.ts session.auth",
      "case-workspace server/cases.ts session.auth",
      "case-workspace server/cases.ts session.auth",
      "case-workspace server/cases.ts session.auth",
      'case-workspace server/cases.ts session["auth"]',
      "case-workspace server/cases.ts { auth } = session",
      "case-workspace server/cases.ts { auth } = session",
      "case-workspace server/cases.ts accessTokenFor(",
      "case-workspace server/cases.ts session.auth",
      "case-workspace server/cases.ts session.auth",
      "case-workspace server/liveGraph.ts (session as …).auth",
      "load-data areas/load-data/server/page.ts import areas/shell/server/accessToken.ts",
      "load-data areas/load-data/server/page.ts import areas/shell/server/csrf.ts",
      "load-data areas/load-data/server/page.ts import areas/shell/server/door.ts",
      "load-data areas/load-data/server/page.ts import areas/shell/server/newFrameFile.ts",
      "load-data areas/load-data/server/page.ts import areas/shell/server/oidc.ts",
      "load-data areas/load-data/server/page.ts import areas/shell/server/providerSessions.ts",
      "load-data areas/load-data/server/page.ts import areas/shell/server/sessionPolicy.ts",
      "load-data areas/load-data/server/page.ts import areas/shell/server/sessionStore.ts",
      "load-data areas/load-data/server/page.ts import areas/shell/server/staging.ts",
    ]);
    // Once moved, the six are found by name in the shell's folder all the same.
    for (const name of STEP2_INTERNALS) expect(isFrameInternal(`areas/shell/server/${name}`), name).toBe(true);
    expect(offenceText(offences(root, list))).toContain("  case-workspace: 3 files, 13 offences");
  });

  it("NA2: the shell's own files, the common layer, the door's entry and comments are not reported", () => {
    const list = readAreas();
    const reads = 'import { accessTokenFor } from "./accessToken.js";\nexport function a(req: any) { return accessTokenFor(req.session.auth); }\n';
    const root = app({
      ...FRAME,
      // The shell, by the list and by its folder; the common layer.
      "server/home.ts": reads,
      "areas/shell/server/page.ts": 'import { x } from "./sessionPolicy.js";\nexport const y = (req: any) => (req.session as { auth?: unknown }).auth ?? x;\n',
      "server/conduit.ts": reads,
      // An area page taking the door from its entry, and naming the record only in comments.
      "server/cases.ts": [
        'import { requestContext, SessionEnded } from "./door.js";',
        '// import { accessTokenFor } from "./accessToken.js"; req.session.auth',
        "/* const { auth } = req.session; accessTokenFor(req.session.auth) */",
        "/**",
        ' * Reads `req.session["auth"]` no more: (req.session as { auth?: unknown }).auth',
        " */",
        "export const page = (req: any) => requestContext(req).signedIn && SessionEnded && req.session.boardSaid;",
        "",
      ].join("\n"),
    });
    expect(groupOf("server/home.ts", list)).toBe("shell");
    expect(groupOf("server/conduit.ts", list)).toBe("common");
    expect(isFrameInternal(DOOR_ENTRY)).toBe(false);
    expect(offences(root, list)).toEqual([]);
  });
});

describe("the real app (NA0)", () => {
  it("NA0: no area file reads session.auth, imports the session's internals or calls accessTokenFor", () => {
    const found = offences();
    console.log(offenceText(found));
    expect(found.map((o) => `${o.file}${o.line === 0 ? "" : `:${o.line}`} ${o.what}`)).toEqual([]);
  });
});

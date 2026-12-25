// The pages behind the door (ADR-163 step 2; the adviser's 030): a page of an area that has moved onto the door reaches sign-in and the
// session through `requestContext` alone. It reads no `req.session` (nor its sign-in record), imports nothing of `accessToken.ts` and
// makes no Conduit client of its own with `conduitFor`. Its page state still lives at the session's same keys, through `pageState`; the
// `declare module "express-session"` that names a page's keys is a type, not a read, and comments are not code.
//
// What a mistake would do, and the case that catches it (rule 12):
// - a page of a moved area reading the session, or making its own client  -> DP1 (and its plants, DP2: each shape it could take)
// - an area dropped from the list, or a list that finds no files           -> DP1's count of each area's server files
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { readAreas } from "../../scripts/reachAcross.mjs";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The areas whose pages are behind the door. Step 2's other half adds its own here as it lands. */
const MOVED = ["case-workspace", "rules-and-alerts"] as const;

/** Each server file of an area: its listed `server/` files, and every `.ts` file under a listed `server/` folder. */
function serverFilesOf(id: string): string[] {
  const area = (readAreas().areas as { id: string; paths?: string[] }[]).find((a) => a.id === id);
  if (area === undefined) throw new Error(`no area ${id} in areas.json`);
  const files: string[] = [];
  const walk = (rel: string): void => {
    for (const name of readdirSync(join(PAGES, rel))) {
      const child = `${rel}${name}`;
      if (statSync(join(PAGES, child)).isDirectory()) walk(`${child}/`);
      else if (child.endsWith(".ts")) files.push(child);
    }
  };
  for (const path of area.paths ?? []) {
    if (!path.startsWith("server/")) continue;
    if (path.endsWith("/")) walk(path);
    else if (path.endsWith(".ts")) files.push(path);
  }
  return files.sort();
}

/** The ways a page could reach round the door, found in its code (comments left out). */
function roundTheDoor(name: string, text: string): string[] {
  const code = text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .join("\n");
  const found: string[] = [];
  if (/\.session\b/.test(code)) found.push(`${name} reads the session`);
  if (/from\s+"[^"]*\/accessToken(\.js)?"/.test(code)) found.push(`${name} imports accessToken`);
  if (/\bconduitFor\b/.test(code)) found.push(`${name} makes a Conduit client with conduitFor`);
  if (/\bconduitWhenAsked\s*\(\s*(settings|forward)\b/.test(code)) found.push(`${name} makes a Conduit client with conduitWhenAsked`);
  return found;
}

describe("the pages behind the door (ADR-163 step 2)", () => {
  it("DP1: no server file of Case workspace or Rules and alerts reads the session, imports accessToken or calls conduitFor", () => {
    const found: string[] = [];
    for (const id of MOVED) {
      const files = serverFilesOf(id);
      // The list finds the area's pages (a path renamed or an area dropped would find nothing and pass vacuously).
      expect(files.length, id).toBeGreaterThan(10);
      for (const file of files) found.push(...roundTheDoor(file, readFileSync(join(PAGES, file), "utf8")));
    }
    expect(found).toEqual([]);
  });

  it("DP2: each way round the door, planted in a real page, is found; the same words in a comment are not", () => {
    const name = "server/rules.ts";
    const real = readFileSync(join(PAGES, name), "utf8");
    expect(roundTheDoor(name, real)).toEqual([]);
    const plant = (extra: string): string[] => roundTheDoor(name, `${real}\n${extra}\n`);
    expect(plant("export const held = (req: Request) => req.session.auth;")).toEqual([`${name} reads the session`]);
    expect(plant("export const held = (req: Request) => (req.session as { auth?: unknown }).auth;")).toEqual([`${name} reads the session`]);
    expect(plant("export const shown = (ctx: { req: Request }) => ctx.req.session.boardSaid;")).toEqual([`${name} reads the session`]);
    expect(plant('import { accessTokenFor } from "./accessToken.js";')).toEqual([`${name} imports accessToken`]);
    expect(plant('import { conduitFor } from "./conduit.js";')).toEqual([`${name} makes a Conduit client with conduitFor`]);
    expect(plant("export const late = conduitWhenAsked(settings.forward, record, log);")).toEqual([`${name} makes a Conduit client with conduitWhenAsked`]);
    expect(plant("// req.session.auth, conduitFor and accessToken named in a comment\n/** req.session.boardSaid */")).toEqual([]);
  });
});

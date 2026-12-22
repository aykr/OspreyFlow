// The area folders (ADR-160 decision 4; 0.7.6 item 9.5): new front-end code goes in its area's folder from the start,
// `apps/pages/areas/<id>/`, laid out as the app is (`server/`, `views/`), and existing code stays where it is. This finds them, for the
// template search (`app.ts`) and the build (`apps/pages/scripts/build.mjs` copies each area's `views/` and help topics beside the compiled code, so
// `dist/areas/` is laid out as the sources are).
//
// The ids are the area list's (`apps/pages/areas.json`): `case-workspace`, `load-data`, `rules-and-alerts`, `reports`, `admin` and
// `shell`. A folder with another name is not an area's and is never searched; `test/kit/area-folders.test.ts` (AF1) fails on one.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const AREA_IDS = ["case-workspace", "load-data", "rules-and-alerts", "reports", "admin", "shell"] as const;
export type AreaId = (typeof AREA_IDS)[number];

/** The app's area folders: beside `server/` in the sources, and beside the compiled `server/` in a build. */
export const AREAS_FOLDER = fileURLToPath(new URL("../areas", import.meta.url));

/** The `views/` folder of each area that has one, in the area list's order: searched after the pack-neutral views. */
export function areaViewFolders(areasFolder: string = AREAS_FOLDER): string[] {
  if (!existsSync(areasFolder)) return [];
  const present = new Set(readdirSync(areasFolder));
  return AREA_IDS.filter((id) => present.has(id))
    .map((id) => join(areasFolder, id, "views"))
    .filter((dir) => existsSync(dir) && statSync(dir).isDirectory());
}

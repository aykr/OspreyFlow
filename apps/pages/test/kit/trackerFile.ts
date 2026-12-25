import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The layout tracker's page list (`tools/layout_tracker/pages.yaml`, D-149), which is not the product's: it belongs to the tree the
 * product is built in, so the product's own files never name that tree (`test_core_stands_alone`, ADR-114 Amendment 2). Where a sibling
 * folder of the product's holds it, this finds it there (a checkout of the whole repository, CI's); the environment's
 * `OSPREY_LAYOUT_TRACKER` names a copy elsewhere. Alone, the product's tracker checks have no list to hold the pages to, and are
 * skipped, not passed: they say so (049/050, CI run 1).
 */
export function trackerFile(): string | null {
  const named = process.env.OSPREY_LAYOUT_TRACKER;
  if (named) return existsSync(named) ? named : null;
  const core = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
  const root = join(core, "..");
  for (const sibling of readdirSync(root)) {
    const file = join(root, sibling, "tools", "layout_tracker", "pages.yaml");
    if (sibling !== "node_modules" && existsSync(file)) return file;
  }
  return null;
}

/** A page of 0.7.6's list, which the kit's checks were written for: its old id, the screen of v9 it is held to, its address. */
export interface LegacyPage {
  id: string;
  prototype: string;
  path: string;
}

/**
 * The pages the kit's v9 checks (structure, frame row, column widths) are held to, by the ids they have always used (`legacyPages.json`,
 * copied from the list as it stood before 0.7.7's list took the tracker's own ids, p01 and n05). Those ids no longer name rows of the
 * list, so the checks cannot read them from it; each page is found in the list by its address instead, and a page whose address the list
 * has lost is an error here, so the list cannot drop one of these pages unseen. Pages that only 0.7.7's list holds have no v9 screen and
 * no entry; they are held by the tracker's own checks (`tools/layout_tracker`).
 */
export function legacyPages(): LegacyPage[] | null {
  const file = trackerFile();
  if (file === null) return null;
  const rows = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "legacyPages.json"), "utf8")) as LegacyPage[];
  const list = readFileSync(file, "utf8");
  const gone = rows.filter((r) => !list.includes(`path: "${r.path}"`)).map((r) => `${r.id} (${r.path})`);
  if (gone.length > 0) throw new Error(`the tracker's list no longer holds the address of: ${gone.join(", ")}`);
  return rows;
}

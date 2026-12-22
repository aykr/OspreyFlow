import { existsSync, readdirSync } from "node:fs";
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

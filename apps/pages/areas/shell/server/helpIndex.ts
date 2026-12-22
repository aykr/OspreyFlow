// The help index (0.7.6 item S.7; D-112; ADR-160 decision 5): each area supplies its help topics as a data file,
// `apps/pages/areas/<area>/help-topics.json`, and search reads them all here. The files are read as data, never imported as code. The
// areas folder is found from this file's own place, which is the same beside the sources (`areas/shell/server/`) and in a build
// (`dist/areas/shell/server/`, where `apps/pages/scripts/build.mjs` copies each area's file), so no other file is needed to find it.
//
// A bad file or topic throws, naming the area and the topic: the service starts with the topics whole or not at all (`app.ts` loads
// them once). Nothing here is a call, a right or a count: the topics are the same for every signed-in person, as Help is.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The areas, in the area list's order (`apps/pages/areas.json`; `server/areaFolders.ts` holds the same list, held equal by AF1). */
const AREAS = ["case-workspace", "load-data", "rules-and-alerts", "reports", "admin", "shell"] as const;

export interface HelpTopic {
  slug: string;
  title: string;
  /** Who it is for, as the file says it ("Analysts"); drawn lower-cased after "For". */
  audience: string;
  /** The words search matches with the title, as one string. */
  keywords: string;
  summary: string;
  /** The page or guide section it opens: a path. */
  link: string;
}

const AREAS_FOLDER = fileURLToPath(new URL("../..", import.meta.url));
const FIELDS = ["slug", "title", "audience", "keywords", "summary", "link"] as const;

/** Every area's topics, area by area in the list's order and each file's order; throws on a missing or bad file or topic. */
export function loadHelpTopics(areasFolder: string = AREAS_FOLDER): HelpTopic[] {
  const topics: HelpTopic[] = [];
  const seen = new Set<string>();
  for (const area of AREAS) {
    const file = join(areasFolder, area, "help-topics.json");
    let body: { area?: unknown; topics?: unknown };
    try {
      body = JSON.parse(readFileSync(file, "utf8")) as typeof body;
    } catch (error) {
      throw new Error(`help topics: ${area}: ${file} could not be read as JSON (${(error as Error).message})`);
    }
    if (typeof body !== "object" || body === null) throw new Error(`help topics: ${area}: not a JSON object`);
    if (body.area !== area) throw new Error(`help topics: ${area}: names the area ${JSON.stringify(body.area)}`);
    if (!Array.isArray(body.topics)) throw new Error(`help topics: ${area}: has no topics list`);
    (body.topics as unknown[]).forEach((raw, i) => {
      const at = `help topics: ${area}: topic ${i + 1}`;
      const t = raw as Record<string, unknown>;
      for (const field of FIELDS) {
        const value = typeof t === "object" && t !== null ? t[field] : undefined;
        if (typeof value !== "string" || value.trim() === "") throw new Error(`${at} has no ${field}`);
      }
      const topic = t as unknown as HelpTopic;
      if (!topic.link.startsWith("/")) throw new Error(`${at}'s link is not a path`);
      if (seen.has(topic.slug)) throw new Error(`${at}: the slug "${topic.slug}" is repeated`);
      seen.add(topic.slug);
      topics.push({ slug: topic.slug, title: topic.title, audience: topic.audience, keywords: topic.keywords, summary: topic.summary, link: topic.link });
    });
  }
  return topics;
}

let shipped: HelpTopic[] | undefined;
/** The shipped topics, read once. */
export function helpTopics(): HelpTopic[] {
  shipped ??= loadHelpTopics();
  return shipped;
}

/** The topics that match the words, as the prototype's `helpBlock` does: the whole phrase in the title and keywords, or any word of more than 2 letters. */
export function findHelp(words: string, topics: readonly HelpTopic[] = helpTopics()): HelpTopic[] {
  const phrase = words.toLowerCase().trim();
  if (phrase === "") return [];
  const each = phrase.split(/\s+/).filter((w) => w.length > 2);
  return topics.filter((t) => {
    const text = `${t.title} ${t.keywords}`.toLowerCase();
    return text.includes(phrase) || each.some((w) => text.includes(w));
  });
}

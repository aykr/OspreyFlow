// A source number in Ask's answer beside the graph lights its items on the graph (0.7.6 item 3b.1; the release brief's group 3b: "Choosing a
// source number lights its items on the graph"), with no DOM in it. The page's server half names, per source number of the latest answer,
// only the items the reader's own graph holds (`askLight` in the page's data, from the graph's members it read as the person); this file
// finds them for a number chosen and says what was lit. Nothing is read or sent: the page module lights them as Find paths lights a route.
export const ASK_LIGHT_WORDS = {
  lit: (label: string, n: number): string => `${label} is lit on the graph: ${n} ${n === 1 ? "item" : "items"}.`,
  none: (label: string): string => `${label} is not on the graph.`,
} as const;

/** The items a source number lights: its ids in the page's data, kept only where the graph drawn now holds them, each once; none for a
 * number the data does not name, or data that is not the server's shape. */
export function askLightOf(light: unknown, label: string, held: (id: string) => boolean): string[] {
  if (typeof light !== "object" || light === null || Array.isArray(light) || !Object.prototype.hasOwnProperty.call(light, label)) return [];
  const ids = (light as Record<string, unknown>)[label];
  if (!Array.isArray(ids)) return [];
  const out: string[] = [];
  for (const id of ids) if (typeof id === "string" && held(id) && !out.includes(id)) out.push(id);
  return out;
}

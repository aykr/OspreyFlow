// Fenwick Moor's graph as the harness draws it (izi 005; moved out of graph-open.spec.ts so other specs can use it: a spec file is never imported).
import { GAPS_ENTITY_TYPES, GAPS_SNAPSHOT } from "./graphGapsWorld.js";
import { edgeOf, nodeOf } from "./liveGraphServer.js";

const ICONS = ["person", "building", "pin", "calendar", "device", "device", "vehicle"];
export const ONTOLOGY = { around: {}, entityTypes: GAPS_ENTITY_TYPES.map((t, i) => ({ ...t, icon: ICONS[i] })) } as never;

/** The Preview's Prison Intelligence case's sixteen items, then `extra` more people, phones and incidents hung on the wing and the yards: two
 * hubs with spokes, as Fenwick Moor's graph is, so the organic layout has two clumps to place. */
export function fenwickOf(extra: number) {
  const nodes = [...GAPS_SNAPSHOT.nodes] as ReturnType<typeof nodeOf>[];
  const edges = [...GAPS_SNAPSHOT.edges] as unknown[];
  const family = ["Okafor", "Fairlop", "Thackwray", "Marsh", "Penhale", "Ashdown", "Greaves", "Holloway", "Iqbal", "Jessop", "Kerrigan", "Lowther"];
  for (let i = 0; i < extra; i += 1) {
    const kind = i % 3;
    const id = `x-${i}`;
    if (kind === 0) nodes.push(nodeOf(id, "Person", { family_name: family[i % family.length] as string, given_names: `Casey ${i}` }));
    else if (kind === 1) nodes.push(nodeOf(id, "Endpoint", { value_normalised: `07700 90${String(1000 + i).slice(1)}` }));
    else nodes.push(nodeOf(id, "Incident", { name: `Incident ${i}, Yard 0${(i % 4) + 1}`, when: "2026-03-14T06:00:00Z" }));
    const hub = kind === 2 ? (i % 2 === 0 ? "g-yard4" : "g-yard3") : "g-wing";
    edges.push({ ...edgeOf(`x-e${i}`, id, hub), type: "HELD_AT" });
    if (i > 2) edges.push({ ...edgeOf(`x-c${i}`, id, `x-${i - 3}`), type: "KNOWS" });
  }
  return { seq: 1, op: "snapshot", withheld: false, nodes, edges };
}


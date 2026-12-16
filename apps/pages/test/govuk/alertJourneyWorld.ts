/** The seed's rich alert as a recording (group 5): six items, seven links on the rule's path, an `ALERTED_ON` link that is not the path, two dated
 * events, a dossier, and the timeline's own reads. Shared by the page tests and the keyboard spec. */
import { recording } from "../kit/page.js";
import type { Recording } from "../kit/page.js";

export const ALERT = "/alerts?alert=alert-b9-s1";
export const EXPLAIN = "GET /v1/investigations/case-b9/alert-queue/alert-b9-s1";
export const ADD = "POST /v1/investigations/case-b9/working-set/add-by-ids";

const NODES = [
  { id: "n-alert", type: "Alert", properties: { title: "A throw-over at Yard 04 within two hours of a call from the coordinator's number" } },
  { id: "n-person", type: "Person", properties: { name: "Coordinator" } },
  { id: "n-phone", type: "Phone number", properties: { name: "07700 900418" } },
  { id: "n-device", type: "Device", properties: { name: "Handset seized in Wing F" } },
  { id: "n-yard", type: "Location", properties: { name: "Yard 04" } },
  { id: "n-throw", type: "Incident", properties: { name: "Throw-over" } },
  { id: "n-van", type: "Vehicle", properties: { name: "Grey van" } },
];
const link = (id: string, type: string, source: string, target: string) => ({ id, type, source, target });
const EDGES = [
  link("e1", "USES", "n-person", "n-phone"),
  link("e2", "FOUND_ON", "n-phone", "n-device"),
  link("e3", "CALLED", "n-person", "n-phone"),
  link("e4", "AT", "n-throw", "n-yard"),
  link("e5", "SEEN_AT", "n-van", "n-yard"),
  link("e6", "NEAR", "n-throw", "n-van"),
  link("e7", "PRESENT_AT", "n-person", "n-yard"),
  link("e-alerted", "ALERTED_ON", "n-alert", "n-person"),
];

/** The b9 alert's recording, its explanation made the seed's composite alert (six items, seven links, two dated events). */
export function composite(): Recording {
  const rec = recording("b9-alert");
  return {
    ...rec,
    answers: [...rec.answers.filter((a) => a.request !== "POST /v1/analytics/histogram"), { request: "POST /v1/analytics/histogram", status: 200, body: { bucketing: "fixed_interval", buckets: [], total: 0 } }, { request: "GET /v1/investigations/case-b9/events/holders", status: 200, body: { has_events: false, held_by: [] } }, { request: "GET /v1/investigations/case-b9/dossiers", status: 200, body: { dossiers: [{ id: "d-yard", hypothesis: "The coordinator runs the throw-overs", status: "working", question_id: null, for_count: 0, against_count: 0, versions: 1, started_by_name: "Sam Example", last_by_name: "Sam Example", last_at: "2026-12-01T09:00:00Z" }] } }, { request: "POST /v1/analytics/histogram", when: { bucketing: "categorical" }, status: 200, body: { bucketing: "categorical", buckets: [{ start: null, end: null, weekday: null, hour: null, label: "CALLED", count: 3 }], total: 3 } }, { request: "POST /v1/analytics/events", status: 200, body: { total: 3, events: [EVENT("ev9", "2026-11-29T08:00:00Z"), EVENT("ev2", "2026-11-30T09:30:00Z"), EVENT("ev1", "2026-11-28T10:00:00Z")] } }].map((a) => {
      if (a.request !== EXPLAIN) return a;
      const body = structuredClone(a.body) as Record<string, unknown>;
      body["nodes"] = NODES;
      body["edges"] = EDGES;
      body["kind"] = "monitor";
      body["transactions"] = [
        { event_id: "ev1", edge_id: "e4", source_id: "n-throw", target_id: "n-yard", occurred_at: "2026-11-28T10:00:00Z", amount: null },
        { event_id: "ev2", edge_id: "e3", source_id: "n-person", target_id: "n-phone", occurred_at: "2026-11-30T09:30:00Z", amount: null },
      ];
      return { ...a, body };
    }),
  };
}

const EVENT = (id: string, at: string) => ({ event_id: id, edge_type: "CALLED", occurred_at: at, source: { id: "n-person", label: "Coordinator" }, target: { id: "n-phone", label: "07700 900418" } });

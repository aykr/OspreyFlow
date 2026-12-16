/**
 * The Drawing board's *Suggested from documents* (0.7.5 group 4, B2; the owner's word of 13 December 2026): what a read of the case's
 * most recent documents found and nobody has yet placed or dismissed, each with *Place on the board*.
 *
 * Two existing reads, no case-wide one: the case's documents list (`GET …/documents`, newest first), then for each of the **five** most
 * recent `GET …/ingest/candidates?document_id=…`. Every read is made as the person and the Conduit authorises each (rules 3 and 4). The
 * candidates route asks `extract_files`: a reader without it is refused (403), and then the column is not drawn at all (a right not held
 * is not a column of nothing). Where the documents list is refused the same. Anything else that cannot be read is **said** and never
 * drawn as "none waiting" (rule 2): the list failing says the suggestions could not be read; some documents failing says how many.
 * When the case holds more than five documents the page says only the five most recent were read; when more suggestions were found
 * than are drawn, how many are not. *Place on the board* is the document's own findings page, which asks which of the person's boards,
 * the marking and the grading: nothing is placed from here.
 */
import { v1 } from "./conduit.js";
import type { Call, Conduit, Reply } from "./conduit.js";
import { ConduitUnreachable } from "./conduit.js";
import { caseDocumentsOf, nameOf } from "./views/caseDocumentsWords.js";
import { documentHref } from "./views/documentWords.js";
import { findingsOf } from "./views/documentFindingsWords.js";

/** The most recent documents whose findings are read. */
export const SUGGEST_DOCUMENTS = 5;
/** The most suggestions drawn; the rest are counted, never dropped silently. */
export const SUGGEST_CARDS = 12;

export interface SuggestionCard {
  name: string;
  type: string;
  from: string;
  placeHref: string;
}

export type Suggested =
  | { kind: "hidden" }
  | { kind: "ended"; body: unknown }
  | { kind: "unreadable" }
  | { kind: "list"; cards: SuggestionCard[]; more: number; documentsRead: number; documentsTotal: number; unreadDocuments: number };

async function ask(conduit: Conduit, call: Call): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

const refusedRead = (reply: Reply): boolean => reply.status >= 400 && reply.status < 500 && reply.status !== 401;

export async function suggestedFor(conduit: Conduit, caseId: string): Promise<Suggested> {
  const listed = await ask(conduit, { path: v1("investigations", caseId, "documents") });
  if (listed?.status === 401) return { kind: "ended", body: listed.json };
  if (listed !== undefined && refusedRead(listed)) return { kind: "hidden" };
  const documents = listed?.status === 200 ? caseDocumentsOf(listed.json) : undefined;
  if (documents === undefined) return { kind: "unreadable" };
  const recent = documents.slice(0, SUGGEST_DOCUMENTS);
  const found: SuggestionCard[] = [];
  let unread = 0;
  for (const document of recent) {
    const reply = await ask(conduit, { path: v1("investigations", caseId, "ingest", "candidates"), query: { document_id: document.id } });
    if (reply?.status === 401) return { kind: "ended", body: reply.json };
    // The right to see findings is not held (or the case is not theirs): no column, as for the list.
    if (reply !== undefined && refusedRead(reply)) return { kind: "hidden" };
    const rows = reply?.status === 200 ? findingsOf(reply.json, undefined) : undefined;
    if (rows === undefined) {
      unread += 1;
      continue;
    }
    for (const row of rows) {
      if (row.kind !== "suggestion") continue;
      found.push({ name: row.name, type: row.type, from: nameOf(document), placeHref: `${documentHref(caseId, document.id)}&findings=1&place=${encodeURIComponent(row.id)}` });
    }
  }
  return { kind: "list", cards: found.slice(0, SUGGEST_CARDS), more: Math.max(0, found.length - SUGGEST_CARDS), documentsRead: recent.length, documentsTotal: documents.length, unreadDocuments: unread };
}

// The full-screen reader's text (ADR-092): `GET .../documents/{id}/reader` answers only to someone
// who can see the Document in the case, with one `document_not_found` for hidden and missing alike.
import type { MessageSpan } from "../dossier/models";
/** `services/api/document_reader.py`'s `DocumentReaderView`. */
export interface DocumentReaderView {
  document_id: string;
  title: string | null;
  text: string;
  truncated: boolean;
  spans: MessageSpan[];
  sent_at: string | null;
  sender_id: string | null;
  recipient_id: string | null;
  edge_id: string | null;
  event_id: string | null;
  /** ADR-094: `text`, `image` or `video` for a Document written from held content. */
  media_kind?: string | null;
  /** The Document has a file in the media store, fetched by `fetchDocumentFile`. */
  has_file?: boolean;
}

function documentUrl(apiBaseUrl: string, investigationId: string, documentId: string): string {
  return (
    `${apiBaseUrl}/v1/investigations/${encodeURIComponent(investigationId)}/documents/` +
    encodeURIComponent(documentId)
  );
}

/** A held Document's file, as a URL an `<img>` or `<video>` can show (it needs the analyst's token,
 * which an element's own request cannot carry). The caller revokes it. */
export async function fetchDocumentFile(
  apiBaseUrl: string,
  bearerToken: string,
  investigationId: string,
  documentId: string,
): Promise<string> {
  const response = await fetch(`${documentUrl(apiBaseUrl, investigationId, documentId)}/file`, {
    headers: { Authorization: `Bearer ${bearerToken}` },
  });
  if (!response.ok) throw new Error("The file could not be opened.");
  return URL.createObjectURL(await response.blob());
}

export interface DocumentFinding {
  id: string;
  document_id: string;
  entity_type: string;
  properties: Record<string, unknown>;
  confidence: number;
  status: "pending" | "placed" | "accepted" | "rejected";
}


/** The id an email's Document is written under: the server's `email_document_id`. */
export function emailDocumentId(eventId: string): string {
  return `email:${eventId}`;
}



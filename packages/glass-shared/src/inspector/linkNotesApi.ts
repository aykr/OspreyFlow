
export type LinkNotesErrorKind =
  /** The link is not in this view, or the person may not see it — the server says one thing. */
  | "link_not_found"
  | "note_not_found"
  | "not_yours"
  | "invalid"
  /** A viewer-only case, or any other refusal. */
  | "forbidden"
  | "failed";

export class LinkNotesError extends Error {
  kind: LinkNotesErrorKind;
  constructor(kind: LinkNotesErrorKind, message: string) {
    super(message);
    this.name = "LinkNotesError";
    this.kind = kind;
  }
}



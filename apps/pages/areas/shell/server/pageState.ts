/**
 * The page-state store: what a page keeps between one request and the next (a banner to say once, the case last opened), read and
 * written through the frame's door (ADR-163 decision 2 and Q4 (a); `door.ts`).
 *
 * THE SAME KEYS, THE SAME SHAPE. Each page still names its own keys by adding them to `express-session`'s `SessionData` (its
 * `declare module "express-session"`), and the store reads and writes each one at the very key a page reads and writes today
 * (`req.session.boardSaid`), with the value as it is: nothing is copied, wrapped, prefixed or moved into a space of the area's own.
 * So a session stored before the door, by 0.7.6's code, reads back unchanged and keeps its pending banner, and a session written
 * through the door is the one today's code would have written (`test/shell/page-state.test.ts`). An area's own space is Q4 (b),
 * left to a later release; it would change the stored shape.
 *
 * WHAT IT WILL NOT TOUCH. The frame's own keys are not page state: `auth` (the sign-in record, which holds the tokens), `staged`
 * (the release folders' proof) and `cookie`, nor any of the session's own methods and fields (`id`, `save`, `destroy`, …). Their
 * types are left out of `PageStateKey`, and a name among them asked for at run time (a cast, a key read from a form) is refused with
 * `NotPageState`, so the store is no way round the door to the token.
 */
import type { SessionData } from "express-session";

/** The session's keys that are the frame's, and its own fields and methods: never a page's state. */
export const FRAME_KEYS: ReadonlySet<string> = new Set([
  "auth",
  "staged",
  "cookie",
  "id",
  "req",
  "regenerate",
  "destroy",
  "reload",
  "save",
  "touch",
  "resetMaxAge",
  "__proto__",
  "constructor",
  "prototype",
  "toString",
  "toJSON",
  "valueOf",
  "hasOwnProperty",
]);

/** A key a page has added to the session (its own `declare module "express-session"`): every key but the frame's. */
export type PageStateKey = Exclude<keyof SessionData, "auth" | "staged" | "cookie">;

/** What a page keeps at a key: the type its own declaration gives. */
export type PageStateValue<K extends PageStateKey> = NonNullable<SessionData[K]>;

/** A name that is the frame's, not a page's, was asked of the page-state store. */
export class NotPageState extends Error {
  constructor() {
    super("that key is the frame's, not a page's");
    this.name = "NotPageState";
  }
}

/** A page wrote state where there is no session (a path served before the session, or none at all). */
export class NoSession extends Error {
  constructor() {
    super("there is no session for this request");
    this.name = "NoSession";
  }
}

export interface PageState {
  /** The value at the page's key, or undefined when nothing is kept there. */
  get<K extends PageStateKey>(key: K): PageStateValue<K> | undefined;
  /** Keeps the value at the page's key, as `req.session[key] = value` does. */
  set<K extends PageStateKey>(key: K, value: PageStateValue<K>): void;
  /** Removes the page's key, as `delete req.session[key]` does. */
  clear(key: PageStateKey): void;
  /** The value at the page's key, removed as it is read: a banner said once. */
  take<K extends PageStateKey>(key: K): PageStateValue<K> | undefined;
}

type Held = Record<string, unknown>;

function checked(key: string): string {
  if (typeof key !== "string" || FRAME_KEYS.has(key)) throw new NotPageState();
  return key;
}

/**
 * The store over a request's session. `sessionOf` is asked at each use, not once, because the session a request holds may be replaced
 * or ended while it runs (a refused renewal destroys it).
 */
export function pageStateOver(sessionOf: () => object | undefined): PageState {
  const held = (): Held | undefined => sessionOf() as Held | undefined;
  const get = (key: string): unknown => {
    const session = held();
    if (session === undefined || !Object.prototype.hasOwnProperty.call(session, key)) return undefined;
    return session[key];
  };
  const state: PageState = {
    get<K extends PageStateKey>(key: K): PageStateValue<K> | undefined {
      return get(checked(key)) as PageStateValue<K> | undefined;
    },
    set<K extends PageStateKey>(key: K, value: PageStateValue<K>): void {
      const name = checked(key);
      const session = held();
      if (session === undefined) throw new NoSession();
      session[name] = value;
    },
    clear(key: PageStateKey): void {
      const name = checked(key);
      const session = held();
      if (session !== undefined) delete session[name];
    },
    take<K extends PageStateKey>(key: K): PageStateValue<K> | undefined {
      const name = checked(key);
      const value = get(name) as PageStateValue<K> | undefined;
      const session = held();
      if (session !== undefined) delete session[name];
      return value;
    },
  };
  return Object.freeze(state);
}

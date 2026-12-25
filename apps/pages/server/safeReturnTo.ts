/** Where to send the person after sign-in, in the common layer (1b step 3): the sign-in (`loginState.ts`, which re-exports it) and the pages that send a person to sign in both use it. */

const BASE = "https://application.invalid";

/**
 * Where to send the person after sign-in: a path inside the application, or the home page. A single leading
 * `/` not followed by another `/` or a `\`, no backslash or control character anywhere (a browser reads
 * `/\evil` and `/<tab>/evil` as `//evil`), and nothing that a URL parser takes to another origin. Anything
 * else, including a missing or repeated parameter, is dropped to `/`.
 */
export function safeReturnTo(raw: unknown): string {
  if (typeof raw !== "string" || raw === "" || raw.length > 2048) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return "/";
  try {
    if (new URL(raw, BASE).origin !== BASE) return "/";
  } catch {
    return "/";
  }
  return raw;
}

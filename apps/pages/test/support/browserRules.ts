/**
 * What a browser does that a test's HTTP client does not (rule 15: a fixture models the dependency's refusals, not only its grants).
 * `form-action` holds every redirect of a form submission to the page's own sources (Chrome); a 200 ends the submission.
 */
import { ORIGIN } from "./providerRig.js";

/** The sources of a directive in a Content-Security-Policy header. */
export function directive(csp: string, name: string): string[] | undefined {
  for (const part of csp.split(";")) {
    const [key, ...sources] = part.trim().split(/\s+/);
    if (key === name) return sources;
  }
  return undefined;
}

/** Whether a `form-action` holds a navigation to `target`, from a page at ORIGIN. */
export function formActionAllows(sources: string[] | undefined, target: URL): boolean {
  if (sources === undefined) return true;
  return sources.some((source) => (source === "'self'" ? target.origin === ORIGIN : source === target.origin));
}

/** The address a page hands the browser on: its refresh, and its link, which must name the same place. */
export function handOffOf(html: string): { refresh: string | undefined; link: string | undefined } {
  const unescape = (text: string): string => text.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const refresh = /<meta[^>]*http-equiv="refresh"[^>]*content="\s*\d+\s*;\s*url=([^"]+)"/i.exec(html)?.[1];
  const link = /<a[^>]*href="(https?:[^"]+)"/i.exec(html)?.[1];
  return { refresh: refresh === undefined ? undefined : unescape(refresh), link: link === undefined ? undefined : unescape(link) };
}


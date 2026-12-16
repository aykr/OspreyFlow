/**
 * 039 (the Load data block, group A): a page that says one thing twice in the same place. The real page and each planted one go through
 * the same function (rule 15), which reads the page's `main` as it is drawn: a heading, and a visible table caption, with the same words.
 * A caption said to a screen reader alone (`govuk-visually-hidden`) is not said twice: a table keeps a caption, and a heading over it
 * says it to the eye.
 */
const text = (s: string): string =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

/** The words a heading or a visible caption says more than once in the page's main, each with how many times it is seen. */
export function saidTwice(html: string): string[] {
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? html;
  const seen: string[] = [];
  for (const m of main.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)) seen.push(text(m[2] as string));
  for (const m of main.matchAll(/<caption\b([^>]*)>([\s\S]*?)<\/caption>/g)) {
    if (/govuk-visually-hidden/.test(m[1] as string)) continue;
    seen.push(text(m[2] as string));
  }
  const counts = new Map<string, number>();
  for (const s of seen) if (s !== "") counts.set(s, (counts.get(s) ?? 0) + 1);
  return [...counts].filter(([, n]) => n > 1).map(([s, n]) => `“${s}” is said ${n} times`);
}

/** The page with every caption drawn to the eye: the real page's markup with one thing changed, for a planted fault. */
export function withVisibleCaptions(html: string): string {
  return html.replace(/(<caption\b[^>]*?) govuk-visually-hidden/g, (_all, start: string) => start);
}

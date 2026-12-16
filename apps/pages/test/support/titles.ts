import { JSDOM } from "jsdom";

/** The h2s of a page whose text is its h1's, and the h2s drawn at the large size (`govuk-heading-l`) as the h1's next heading. */
export function doubledTitles(html: string): string[] {
  const doc = new JSDOM(html).window.document;
  const h1 = doc.querySelector("main h1")?.textContent?.replace(/\s+/g, " ").trim() ?? "";
  const found: string[] = [];
  for (const h of doc.querySelectorAll("main h2")) {
    const text = (h.firstChild?.textContent ?? "").replace(/\s+/g, " ").trim();
    if (h1 !== "" && (text === h1 || (h.textContent ?? "").replace(/\s+/g, " ").trim().startsWith(h1 + " "))) found.push("h2 repeats the h1: " + h1);
    if (h.classList.contains("govuk-heading-l")) found.push("a large h2: " + text);
  }
  return found;
}

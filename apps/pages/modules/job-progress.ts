// The library's job progress (UX foundations 1.5.0, 0.7.6 F11, D-048; `packages/themes/govuk/ui/jobProgress.njk`): a job's button, and
// its state in words next to it, kept up to date in place. The page draws it, with the job as the server last read it; this module only
// keeps it current. It reads the status address the page drew (`data-job-poll`), a pages-server address, same origin, with no credential
// of its own (the session cookie; the server reads the job as the person: `modules/batch-expansion.ts` does the same), every two seconds.
//
//   the status address  answers `{ "state": "waiting" | "running" | "done" | "failed", "lead"?, "words", "result"?: { "href", "text" },
//                       "failure"? }`, the page's own words (no Conduit shape reaches the browser); anything else is a missed read
//   announced           one polite live region, the status line (`role="status"`): it is rewritten only when the state changes (waiting
//                       to running, to done with its result, to failed with what went wrong), and on the press. A read whose state is
//                       the one already said changes nothing, so nothing is said every tick. The state the server drew is not said again.
//   stops               on `done` or `failed`; on a 401, 403 or 404 (no longer the person's to read: the page says it has stopped
//                       checking and shows the status page's link again); after MAX_MISSES reads in a row that fail or cannot be read
//   the button          never hidden or removed. While the job is not final it is `aria-disabled` (the server draws it so) and a press
//                       sends nothing; on a final state it is pressable again. Pressing it sends the form as with scripts off, says the
//                       page's `sending` words in the status line, and refuses a second press while the first is answered.
//   the link            "See how it is going" (the scripts-off status page) is hidden while this keeps the line current (pattern 2)
// A result's address is drawn only when it is a path on this site. Words are set with `textContent`. No motion. A page with no `[data-job]`
// gets nothing.

export const POLL_MS = 2_000;
export const MAX_MISSES = 5;
export const FINAL = new Set(["done", "failed"]);
const STATES = new Set(["waiting", "running", "done", "failed"]);
const STOP = new Set([401, 403, 404]);

export interface JobStatus {
  state: string;
  lead?: string;
  words: string;
  result?: { href: string; text: string };
  failure?: string;
}

const text = (v: unknown): string | undefined => (typeof v === "string" && v.trim() !== "" ? v : undefined);

/** A path on this site, and nothing that leaves it or runs. */
export const sitePath = (href: string): boolean => /^\/(?![/\\])/.test(href) && !/[\\\s]/.test(href);

/** The status address's answer, or undefined when it is not one. */
export function readStatus(body: unknown): JobStatus | undefined {
  const b = body as Record<string, unknown> | null;
  if (b === null || typeof b !== "object") return undefined;
  const state = text(b["state"]);
  const words = text(b["words"]);
  if (state === undefined || !STATES.has(state) || words === undefined) return undefined;
  const r = b["result"] as Record<string, unknown> | null | undefined;
  const href = text(r?.["href"]);
  const linkText = text(r?.["text"]);
  return {
    state,
    words,
    lead: text(b["lead"]),
    failure: text(b["failure"]),
    result: href !== undefined && linkText !== undefined && sitePath(href) ? { href, text: linkText } : undefined,
  };
}

/** The status line's content for `status`, as the drawing draws it. */
function say(line: HTMLElement, status: JobStatus): void {
  const doc = line.ownerDocument;
  const words = doc.createElement("p");
  words.className = "app-job__words";
  if (status.lead !== undefined) {
    const lead = doc.createElement("b");
    lead.textContent = status.lead;
    words.append(lead, " ");
  }
  words.append(status.words);
  const parts: HTMLElement[] = [words];
  if (status.state === "failed" && status.failure !== undefined) {
    const failure = doc.createElement("p");
    failure.className = "app-job__failure";
    failure.textContent = status.failure;
    parts.push(failure);
  }
  if (status.state === "done" && status.result !== undefined) {
    const p = doc.createElement("p");
    p.className = "app-job__result";
    const a = doc.createElement("a");
    a.className = line.closest("[data-job]")?.getAttribute("data-job-link-class") ?? "";
    a.href = status.result.href;
    a.textContent = status.result.text;
    p.append(a);
    parts.push(p);
  }
  line.replaceChildren(...parts);
}

function sayWords(line: HTMLElement, words: string): void {
  const p = line.ownerDocument.createElement("p");
  p.className = "app-job__words";
  p.textContent = words;
  line.replaceChildren(p);
}

/** Keeps one drawn job current. */
export function mountJob(root: HTMLElement): void {
  if (root.hasAttribute("data-job-mounted")) return;
  root.setAttribute("data-job-mounted", "");
  const line = root.querySelector<HTMLElement>(".app-job__state[role=status]");
  if (line === null) return;
  const button = root.querySelector<HTMLButtonElement>("[data-job-button]");
  const see = root.querySelector<HTMLElement>("[data-job-see]");
  const seeBlock = see?.closest<HTMLElement>(".app-job__see") ?? see;
  const sending = root.getAttribute("data-job-sending");
  const lost = root.getAttribute("data-job-lost");

  let pressed = false;
  const form = button?.form ?? null;
  if (button !== null && form !== null) {
    form.addEventListener("submit", (event) => {
      const by = (event as SubmitEvent).submitter ?? null;
      if (by !== button) return;
      if (pressed || button.getAttribute("aria-disabled") === "true") {
        event.preventDefault();
        return;
      }
      pressed = true;
      button.setAttribute("aria-disabled", "true");
      root.setAttribute("data-job-state", "sending");
      if (sending !== null && sending !== "") sayWords(line, sending);
    });
  }

  const poll = root.getAttribute("data-job-poll");
  const drawn = root.getAttribute("data-job-state") ?? "none";
  if (poll === null || !sitePath(poll) || FINAL.has(drawn) || drawn === "none") return;
  if (seeBlock) seeBlock.hidden = true;

  let current = drawn;
  let misses = 0;
  const stopLost = (): void => {
    if (lost !== null && lost !== "") sayWords(line, lost);
    root.setAttribute("data-job-state", "lost");
    if (seeBlock) seeBlock.hidden = false;
  };
  const again = (): void => {
    misses += 1;
    if (misses >= MAX_MISSES) stopLost();
    else setTimeout(() => void read(), POLL_MS);
  };
  const read = async (): Promise<void> => {
    if (pressed) return;
    let answer: Response;
    try {
      answer = await fetch(poll, { credentials: "same-origin", headers: { Accept: "application/json" } });
    } catch {
      again();
      return;
    }
    if (STOP.has(answer.status)) {
      stopLost();
      return;
    }
    const status = answer.ok ? readStatus(await answer.json().catch(() => undefined)) : undefined;
    if (status === undefined) {
      again();
      return;
    }
    misses = 0;
    if (status.state !== current) {
      current = status.state;
      root.setAttribute("data-job-state", current);
      say(line, status);
    }
    if (FINAL.has(current)) {
      button?.removeAttribute("aria-disabled");
      return;
    }
    setTimeout(() => void read(), POLL_MS);
  };
  setTimeout(() => void read(), POLL_MS);
}

/** Every job on the page. */
export function mountJobs(within: ParentNode = document): void {
  for (const root of Array.from(within.querySelectorAll<HTMLElement>("[data-job]"))) mountJob(root);
}

mountJobs();

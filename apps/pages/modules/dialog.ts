// The library's dialog (UX foundations 1.1.0, 0.7.6 F3; `packages/themes/govuk/ui/dialog.njk`): the link to a plain page that the server drew,
// replaced by a button that opens the same thing as a modal (the frozen v8 prototype's `.ofmodal`).
//
//   the opener      a button (`aria-haspopup="dialog"`) in the link's place, with its words (pattern 2: the link is gone)
//   open            the dialog element shown modal (`showModal()`, which makes the rest of the page inert; the `open` attribute where a
//                   browser has none), and the focus put on its first control
//   focus kept      Tab from its last control goes to its first, Shift+Tab from its first to its last, and a focus that lands outside
//                   it while it is open is brought back to its first control; a radio group counts once, at the radio Tab stops on
//                   (its chosen one), so a dialog that starts or ends with one wraps as the browser would (1.4.0, `sendToDossier`)
//   close           Esc, or its close button (`[data-dialog-close]`); the focus returns to the button that opened it
// No motion: it appears and goes at once. A page with no `[data-dialog]` gets nothing. It makes no request.

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type Modal = HTMLElement & { showModal?: () => void; close?: () => void };

let current: { dialog: Modal; opener: HTMLElement } | null = null;

const isRadio = (el: HTMLElement): el is HTMLInputElement => el.tagName === "INPUT" && (el as HTMLInputElement).type === "radio";

/** Whether Tab stops on `el`: any control but a radio; a radio only if it is its group's chosen one, or the first when none is chosen. */
function tabStop(el: HTMLElement, all: HTMLElement[]): boolean {
  if (!isRadio(el) || el.name === "") return true;
  const group = all.filter((o): o is HTMLInputElement => isRadio(o) && o.name === el.name && o.form === el.form);
  const chosen = group.find((o) => o.checked);
  return chosen === undefined ? group[0] === el : chosen === el;
}

const controls = (dialog: HTMLElement): HTMLElement[] => {
  const all = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.closest("[hidden]") === null);
  return all.filter((el) => tabStop(el, all));
};

/** Shows `dialog` modal and puts the focus on its first control; `opener` gets the focus back when it closes. */
export function openDialog(dialog: Modal, opener: HTMLElement): void {
  if (current !== null) return;
  current = { dialog, opener };
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  (controls(dialog)[0] ?? dialog).focus();
}

/** Closes the open dialog and returns the focus to what opened it. */
export function closeDialog(): void {
  if (current === null) return;
  const { dialog, opener } = current;
  current = null;
  if (typeof dialog.close === "function" && dialog.hasAttribute("open")) dialog.close();
  dialog.removeAttribute("open");
  opener.focus();
}

/** Turns one server-drawn dialog and its opener into the scripted form. */
export function mountDialog(dialog: Modal): void {
  if (dialog.hasAttribute("data-dialog-mounted")) return;
  dialog.setAttribute("data-dialog-mounted", "");
  const link = document.querySelector<HTMLAnchorElement>(`a[data-dialog-opener="${dialog.id}"]`);
  if (link !== null) {
    const opener = document.createElement("button");
    opener.type = "button";
    opener.className = link.className;
    opener.setAttribute("aria-haspopup", "dialog");
    // Its words as the link drew them, a visually hidden part of its name kept hidden (a palette's "Add" named for its kind; hand-off 090).
    opener.append(...Array.from(link.childNodes));
    // A page's own opener named for a screen reader (Ask's "Add this drawing to a dossier", by its question) keeps that name.
    const label = link.getAttribute("aria-label");
    if (label !== null) opener.setAttribute("aria-label", label);
    opener.addEventListener("click", () => openDialog(dialog, opener));
    link.replaceWith(opener);
  }
  for (const close of Array.from(dialog.querySelectorAll<HTMLElement>("[data-dialog-close]"))) close.addEventListener("click", () => closeDialog());
  dialog.addEventListener("keydown", (event) => {
    if (current?.dialog !== dialog) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeDialog();
      return;
    }
    if (event.key !== "Tab") return;
    const all = controls(dialog);
    const first = all[0];
    const last = all[all.length - 1];
    if (first === undefined || last === undefined) {
      event.preventDefault();
      return;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  // The browser's own Esc on a modal dialog (its cancel), and a close by any other way, end as ours does: the focus back on the opener.
  // The browser sends `close` later, as a task: one that arrives once the dialog is open again (opened straight after Esc) is the old one's.
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialog();
  });
  dialog.addEventListener("close", () => {
    if (current?.dialog === dialog && !dialog.hasAttribute("open")) closeDialog();
  });
}

/** Every dialog on the page. */
export function mountDialogs(within: ParentNode = document): void {
  for (const dialog of Array.from(within.querySelectorAll<Modal>("[data-dialog]"))) mountDialog(dialog);
}

document.addEventListener("focusin", (event) => {
  if (current !== null && !current.dialog.contains(event.target as Node)) (controls(current.dialog)[0] ?? current.dialog).focus();
});

mountDialogs();

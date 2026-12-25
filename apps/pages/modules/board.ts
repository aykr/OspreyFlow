// The board module (slice GG4e2; ADR-143 C6 and C7; ADR-152 decisions 1, 3 and 8; scenario BD102 to BD115): on GG4e1's picture, the board's
// creator moves an item by dragging it or by the arrow keys, and draws a link from its handle, or by Enter on one item and Enter on
// another, into GG4d's *Draw a link* form with both ends chosen. It runs only when the page's data block is the board's (`page: "board"`,
// which the server writes for the board's creator and a picture alone); with no script, or for any other reader, the picture is GG4e1's,
// unchanged. A move is kept by the board's layout route (`PUT …/layout`, one item, through the `/v1` forwarder with the page's token),
// after the keys stop for 400 ms or at once on a drop, one at a time; a refused move is put back and said (`modules/board/move.ts`).
//
// Every place is an SVG attribute set with `setAttribute` (`x`, `y`, `x1`…); no style is ever written (decision 8), and no markup as a
// string (decision 3). An item is named by its label alone; its id is only in the data block and the link form's address (rule 7).
//
// FE3 (R94, "Board to be made easier to draw on"): a double-click on an empty space opens GG4d's choice of type with that place, and N on
// an item opens it with the place beside the item; a file dropped on one of the reader's own drawn items fills and shows the picture's
// upload form the page holds hidden below the board (`#board-drop`), which the reader completes and sends as the picture page's form.
// The module shows the board's hint (`#board-hint`), which says what it adds. With no script none of this exists, and the page's own
// links and forms are the way: *Add an item*, each item's picture page, *Draw a link*, and *Arrange* (a form, never the module's).
//
// The owner's ruling of 6 December 2026: Ctrl+Z (or Cmd+Z) sends the page's own *Undo* form (`#board-undo`, one step, the last Arrange
// or Add), or says there is nothing to undo when the page offers none; Delete on one of the reader's own items opens its Withdraw page,
// the confirmation its own link opens. Neither is taken from a text field.
//
// 0.7.5 group 4 (B3, B5): *Add an item*, a double-click and N open GG4d's choice of type, and then its form, **beside the board** in the
// *Your board* panel (`#board-add-panel`), read from the page's own address and drawn from its parsed nodes (never a string of markup); the
// form posts as it always did. Escape or *Close* shuts it and returns the focus to *Add an item*. With no script the link is the page.
// Choosing an item (focus or a click on its box) says where it stands in the panel (`#board-chosen`), in words the picture's own line holds.
import { MOVE_WORDS, besidePlace, fractionOf, linkFormHref, moveQueue, nudge, quickAddHref, sendMove } from "./board/move.js";
import type { Place } from "./board/move.js";

interface BoardData {
  page: "board";
  case: string;
  board: string;
  surface: { width: number; height: number };
  items: { id: string; x: number; y: number; picture?: boolean; withdraw?: string | null; takeOff?: boolean; said?: string }[];
  links: { from: number; to: number }[];
  linkForm: string | null;
  addForm?: string;
}

const SVG = "http://www.w3.org/2000/svg";

function dataOf(): BoardData | undefined {
  try {
    const data = JSON.parse(document.getElementById("page-data")?.textContent ?? "") as BoardData;
    return data.page === "board" && Array.isArray(data.items) ? data : undefined;
  } catch {
    return undefined;
  }
}

function start(): void {
  const data = dataOf();
  const svg = document.querySelector<SVGSVGElement>("svg.board-picture");
  const said = document.getElementById("board-moves");
  if (!data || !svg || !said) return;
  const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? "";
  const boxes = Array.from(svg.querySelectorAll<SVGRectElement>("rect.board-picture__item"));
  const labels = Array.from(svg.querySelectorAll<SVGTextElement>("text.board-picture__label"));
  const typeLines = Array.from(svg.querySelectorAll<SVGTextElement>("text.board-picture__type"));
  const lines = Array.from(svg.querySelectorAll<SVGLineElement>("line.board-picture__line"));
  if (boxes.length !== data.items.length || labels.length !== data.items.length || lines.length !== data.links.length) return;
  const width = Number(boxes[0]?.getAttribute("width") ?? 0);
  const height = Number(boxes[0]?.getAttribute("height") ?? 0);
  const places: Place[] = data.items.map((item) => ({ x: item.x, y: item.y }));
  const names = labels.map((label) => label.textContent ?? "");
  const say = (words: string): void => {
    said.textContent = words;
  };

  // B3: the panel's line for the chosen item: its name and the line under it on the box (its type and where it stands).
  const panel = document.querySelector<HTMLElement>("aside.board-panel");
  const typeTexts = Array.from(svg.querySelectorAll<SVGTextElement>("text.board-picture__type"));
  let chosenLine: HTMLParagraphElement | null = null;
  const choose = (i: number): void => {
    if (!panel) return;
    if (!chosenLine) {
      chosenLine = document.createElement("p");
      chosenLine.id = "board-chosen";
      panel.querySelector("h2")?.after(chosenLine);
    }
    // ET-S (0.7.7): a line the box cuts is said in full where the page gives it (the item's `said`).
    chosenLine.textContent = `${MOVE_WORDS.chosen} ${names[i] ?? ""}, ${data.items[i]?.said ?? typeTexts[i]?.textContent ?? ""}`;
    const line = document.getElementById("board-choose");
    if (line) line.hidden = true;
    // 0.7.7 W7: the page's *Show what is linked to it* has the chosen item chosen in it (by its id).
    const radio = document.querySelector<HTMLInputElement>(`#board-expand input[type='radio'][name='node'][value='${data.items[i]?.id ?? ""}']`);
    const pick = document.querySelector<HTMLSelectElement>("#board-expand select[name='node']");
    if (radio) radio.checked = true;
    else if (pick) pick.value = data.items[i]?.id ?? "";
    // 0.7.7 W7 (seat 2 030): the control is shown once an item is chosen; *Take off this sketch* only for an item from the dataset, named by
    // its id in the form's value and by its label to a screen reader.
    const expand = document.getElementById("board-expand");
    if (expand) expand.hidden = false;
    const takeOff = document.getElementById("board-takeoff");
    if (takeOff instanceof HTMLFormElement) {
      const fromDataset = data.items[i]?.takeOff === true;
      takeOff.hidden = !fromDataset;
      const node = takeOff.querySelector<HTMLInputElement>("input[name='node']");
      if (node) node.value = fromDataset ? (data.items[i]?.id ?? "") : "";
      const name = document.getElementById("board-takeoff-name");
      if (name) name.textContent = fromDataset ? ` ${names[i] ?? ""}` : "";
    }
  };

  // B5: the add panel beside the board.
  const addButton = document.getElementById("board-add");
  let addPanel: HTMLElement | null = null;
  const closeAdd = (): void => {
    if (!addPanel) return;
    addPanel.remove();
    addPanel = null;
    (addButton ?? document.body).focus();
  };
  const openAdd = async (href: string): Promise<void> => {
    if (!panel) return void window.location.assign(href);
    try {
      const reply = await fetch(href, { credentials: "same-origin", headers: { Accept: "text/html" } });
      if (!reply.ok) return void window.location.assign(href);
      const parsed = new DOMParser().parseFromString(await reply.text(), "text/html");
      const content = parsed.querySelector("main");
      // The choice of a type is a list of links, the form after it a form: either is drawn here; anything else is the page's.
      if (!content || !content.querySelector("form, ul a")) return void window.location.assign(href);
      if (!addPanel) {
        addPanel = document.createElement("section");
        addPanel.id = "board-add-panel";
        addPanel.className = "board-add-panel";
        addPanel.setAttribute("aria-labelledby", "board-add-title");
        addPanel.tabIndex = -1;
        panel.append(addPanel);
        addPanel.addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            closeAdd();
          }
        });
        // A link inside the panel that is the add page's own (the choice of a type) fills the panel again; any other link is a page.
        addPanel.addEventListener("click", (event) => {
          const link = (event.target as Element | null)?.closest("a");
          if (link instanceof HTMLAnchorElement && link.href.includes("add=item") && link.closest("#board-add-panel")) {
            event.preventDefault();
            void openAdd(link.href);
          }
        });
      }
      addPanel.replaceChildren();
      const title = document.createElement("h2");
      title.id = "board-add-title";
      title.tabIndex = -1;
      title.textContent = content.querySelector("h1")?.textContent ?? MOVE_WORDS.addTitle;
      addPanel.append(title);
      // What follows the page's own heading, in its own container: the lede, the choice or the form (and an error summary before it).
      const heading = content.querySelector("h1");
      const host = heading?.parentElement ?? content;
      for (const node of Array.from(host.children)) {
        if (node === heading || node.matches("nav, script, h2")) continue;
        if (node.querySelector("form, ul a") || node.matches("p, form, ul, [role='alert']")) addPanel.append(document.importNode(node, true));
      }
      const close = document.createElement("a");
      close.href = window.location.href;
      close.textContent = MOVE_WORDS.addClose;
      close.addEventListener("click", (event) => {
        event.preventDefault();
        closeAdd();
      });
      const closeRow = document.createElement("p");
      closeRow.append(close);
      addPanel.append(closeRow);
      title.focus();
    } catch {
      window.location.assign(href);
    }
  };
  addButton?.addEventListener("click", (event) => {
    event.preventDefault();
    void openAdd((addButton as HTMLAnchorElement).href);
  });

  /** Draws item `i` at `place`: its box, its label, its handle and the ends of its lines, each an SVG attribute. */
  const handles: SVGCircleElement[] = [];
  const draw = (i: number, place: Place): void => {
    places[i] = place;
    boxes[i]?.setAttribute("x", String(place.x - width / 2));
    boxes[i]?.setAttribute("y", String(place.y - height / 2));
    labels[i]?.setAttribute("x", String(place.x));
    labels[i]?.setAttribute("y", String(place.y - 8));
    typeLines[i]?.setAttribute("x", String(place.x));
    typeLines[i]?.setAttribute("y", String(place.y + 14));
    handles[i]?.setAttribute("cx", String(place.x + width / 2));
    handles[i]?.setAttribute("cy", String(place.y));
    data.links.forEach((link, n) => {
      if (link.from === i) {
        lines[n]?.setAttribute("x1", String(place.x));
        lines[n]?.setAttribute("y1", String(place.y));
      }
      if (link.to === i) {
        lines[n]?.setAttribute("x2", String(place.x));
        lines[n]?.setAttribute("y2", String(place.y));
      }
    });
  };
  const indexOf = (id: string): number => data.items.findIndex((item) => item.id === id);
  const kept: Record<string, Place> = Object.fromEntries(data.items.map((item) => [item.id, fractionOf(item, data.surface)]));
  const queue = moveQueue({
    send: (id, at) => sendMove(data.case, data.board, csrf, id, at),
    kept,
    putBack: (id, at) => draw(indexOf(id), { x: at.x * data.surface.width, y: at.y * data.surface.height }),
    refused: (id) => say(MOVE_WORDS.notKept(names[indexOf(id)] ?? "")),
    // A kept move is the last thing done (the Undo review's S1): the step the page offers is no longer Undo's.
    done: () => document.getElementById("board-undo")?.remove(),
  });

  // The picture becomes a group of buttons: each item a stop, named by its label, with what its keys do.
  svg.setAttribute("role", "group");
  let linkFrom: number | null = null;
  const openLink = (from: number, to: number): void => {
    const a = data.items[from]?.id;
    const b = data.items[to]?.id;
    if (data.linkForm === null || a === undefined || b === undefined || from === to) return;
    window.location.assign(linkFormHref(data.linkForm, a, b));
  };
  // FE3 (the review's S6): the item chosen on the board (focused, or pressed) is Hierarchy's top item in Arrange's form, as the
  // prototype's "Arrange with Hierarchy after choosing an item". Its value is its place in the picture's order, as the form's own.
  const chooseTop = (i: number): void => {
    const radio = document.querySelector<HTMLInputElement>(`form.board-arrange input[name='top'][value='${i}']`);
    if (radio) radio.checked = true;
    const list = document.querySelector<HTMLSelectElement>("form.board-arrange select[name='top']");
    if (list) list.value = String(i);
  };
  boxes.forEach((box, i) => {
    box.addEventListener("focus", () => {
      chooseTop(i);
      choose(i);
    });
    box.addEventListener("click", () => choose(i));
    box.setAttribute("tabindex", "0");
    box.setAttribute("role", "button");
    box.setAttribute("aria-label", `${names[i] ?? ""}. ${MOVE_WORDS.keys}${data.items[i]?.withdraw ? MOVE_WORDS.deleteKey : ""}`);
    box.classList.add("board-picture__item--movable");
    box.addEventListener("keydown", (event) => {
      // The owner's ruling (b): Delete on one's own item opens its Withdraw page; on any other item it does nothing. Backspace too, as the
      // prototype has it (a Mac's delete key: the Undo review's S3). Only an item takes it, never a text field.
      if ((event.key === "Delete" || event.key === "Backspace") && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const withdraw = data.items[i]?.withdraw;
        if (typeof withdraw === "string" && withdraw !== "") {
          event.preventDefault();
          window.location.assign(withdraw);
        }
        return;
      }
      // FE3: N adds an item beside this one, by GG4d's choice of type with the place.
      if ((event.key === "n" || event.key === "N") && !event.ctrlKey && !event.metaKey && !event.altKey && data.addForm !== undefined) {
        event.preventDefault();
        void openAdd(quickAddHref(data.addForm, besidePlace(places[i] as Place, data.surface), data.surface));
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        if (linkFrom === null) {
          if (data.linkForm === null) return;
          linkFrom = i;
          box.classList.add("board-picture__item--from");
          say(MOVE_WORDS.linkFrom(names[i] ?? ""));
        } else if (linkFrom !== i) {
          openLink(linkFrom, i);
        }
        return;
      }
      if (event.key === "Escape" && linkFrom !== null) {
        event.preventDefault();
        boxes[linkFrom]?.classList.remove("board-picture__item--from");
        linkFrom = null;
        say(MOVE_WORDS.linkStopped);
        return;
      }
      const to = nudge(places[i] as Place, event.key, event.shiftKey, data.surface);
      if (!to) return;
      event.preventDefault();
      draw(i, to);
      const id = data.items[i]?.id;
      if (id !== undefined) queue.held(id, fractionOf(to, data.surface));
    });
  });

  // Dragging an item, and its link handle, by pointer: the point in the picture's own units.
  const pointOf = (event: MouseEvent): Place => {
    const box = svg.getBoundingClientRect();
    const view = svg.viewBox.baseVal;
    return { x: ((event.clientX - box.left) / box.width) * view.width, y: ((event.clientY - box.top) / box.height) * view.height };
  };
  const itemAt = (point: Place): number =>
    places.findIndex((p) => Math.abs(point.x - p.x) <= width / 2 && Math.abs(point.y - p.y) <= height / 2);
  const drag: { now: { i: number; dx: number; dy: number } | null } = { now: null };
  // On the picture as a whole, so a press on an item's label moves the item too: the item under the point is the one dragged.
  svg.addEventListener("pointerdown", (event) => {
    const at = pointOf(event);
    const i = itemAt(at);
    if (i === -1) return;
    chooseTop(i);
    drag.now = { i, dx: (places[i] as Place).x - at.x, dy: (places[i] as Place).y - at.y };
    svg.setPointerCapture(event.pointerId);
    svg.classList.add("board-picture--dragging");
  });
  svg.addEventListener("pointermove", (event) => {
    const now = drag.now;
    if (now === null) return;
    const at = pointOf(event);
    draw(now.i, { x: Math.min(data.surface.width, Math.max(0, at.x + now.dx)), y: Math.min(data.surface.height, Math.max(0, at.y + now.dy)) });
  });
  svg.addEventListener("pointerup", () => {
    const now = drag.now;
    if (now === null) return;
    drag.now = null;
    svg.classList.remove("board-picture--dragging");
    const id = data.items[now.i]?.id;
    if (id !== undefined) queue.dropped(id, fractionOf(places[now.i] as Place, data.surface));
  });
  if (data.linkForm !== null) {
    places.forEach((place, i) => {
      const handle = document.createElementNS(SVG, "circle");
      handle.setAttribute("class", "board-picture__handle");
      handle.setAttribute("r", "6");
      handle.setAttribute("cx", String(place.x + width / 2));
      handle.setAttribute("cy", String(place.y));
      handle.setAttribute("aria-hidden", "true");
      handle.addEventListener("pointerdown", (event) => {
        event.stopPropagation();
        handle.setPointerCapture(event.pointerId);
      });
      handle.addEventListener("pointerup", (event) => {
        const to = itemAt(pointOf(event));
        if (to !== -1 && to !== i) openLink(i, to);
      });
      handles[i] = handle;
      svg.append(handle);
    });
  }

  // FE3: a double-click on an empty space adds an item there.
  if (data.addForm !== undefined) {
    const addForm = data.addForm;
    svg.addEventListener("dblclick", (event) => {
      const at = pointOf(event);
      if (itemAt(at) !== -1) return;
      event.preventDefault();
      void openAdd(quickAddHref(addForm, at, data.surface));
    });
  }

  // FE3: a file dropped on one of the reader's own drawn items fills the picture's form below the board and shows it.
  const drop = document.getElementById("board-drop");
  const dropForm = drop?.querySelector("form");
  const dropTitle = document.getElementById("board-drop-title");
  const dropNode = dropForm?.querySelector<HTMLInputElement>("input[name='node']");
  const dropFile = dropForm?.querySelector<HTMLInputElement>("input[type='file']");
  const carriesFiles = (event: DragEvent): boolean => Array.from(event.dataTransfer?.types ?? []).includes("Files");
  svg.addEventListener("dragover", (event) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    svg.classList.add("board-picture--drop");
  });
  svg.addEventListener("dragleave", () => svg.classList.remove("board-picture--drop"));
  svg.addEventListener("drop", (event) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    svg.classList.remove("board-picture--drop");
    const file = event.dataTransfer?.files[0];
    if (file === undefined) return;
    const i = itemAt(pointOf(event));
    const name = names[i] ?? "";
    if (i === -1) return say(MOVE_WORDS.dropNoItem);
    if (data.items[i]?.picture !== true || !drop || !dropTitle || !dropNode || !dropFile) return say(MOVE_WORDS.dropNotYours(name));
    const one = new DataTransfer();
    one.items.add(file);
    dropFile.files = one.files;
    dropNode.value = data.items[i]?.id ?? "";
    dropTitle.textContent = MOVE_WORDS.dropFor(file.name, name);
    drop.hidden = false;
    say(MOVE_WORDS.dropOpened(name));
    dropTitle.focus();
  });

  // The owner's ruling (a): Ctrl+Z undoes one step by the page's own form, never from a text field, where it is the field's own.
  // Sent once: a key held, or pressed again while Undo is on its way, sends nothing more (the Undo review's S2).
  let undoSent = false;
  document.addEventListener("keydown", (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || (event.key !== "z" && event.key !== "Z")) return;
    const at = event.target;
    if (at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement || at instanceof HTMLSelectElement || (at instanceof HTMLElement && at.isContentEditable)) return;
    event.preventDefault();
    if (event.repeat || undoSent) return;
    const undo = document.getElementById("board-undo");
    if (undo instanceof HTMLFormElement) {
      undoSent = true;
      undo.requestSubmit();
    } else say(MOVE_WORDS.nothingToUndo);
  });

  // What the module adds, said now that it runs.
  const hint = document.getElementById("board-hint");
  if (hint) hint.hidden = false;
  // D-322: v9's *Your sketch* line, true only once the module runs (choosing, double-clicking), until an item is chosen.
  const chooseLine = document.getElementById("board-choose");
  if (chooseLine) chooseLine.hidden = false;
  // 0.7.7 W7 (seat 2 030): while no item is chosen the panel says to choose one, and *Show what is linked to it* waits for the choice (with
  // no script the control is shown, with its own choice of item).
  const expandForm = document.getElementById("board-expand");
  if (expandForm) expandForm.hidden = true;
}

start();

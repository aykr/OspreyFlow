// The Pipeline editor's Guided/Expert mode, remembered in this browser (0.7.5 group 1; `spec/09_INGEST_STUDIO.md` §1.5: "a per-person
// preference kept in the browser", no server preference). Only saves a press: the address decides the mode with this script never loaded
// (`&mode=guided` or `&mode=expert`, none being Guided), and the switch's two links are plain links.
//
//   a page whose address or form named a mode    keeps it, under `ospreyflow.pipeline-mode`
//   a plain GET naming none, no changes held     if Expert was kept, opens the editor in Expert (`location.replace`, so Back is not trapped)
//   a post's page, or a page holding changes     never moved: the server sets no restore address there, so a working copy is not left
// A store that is missing, refuses a read or a write, or holds anything but "expert" or "guided" leaves the address's own mode.
export const PIPELINE_MODE_KEY = "ospreyflow.pipeline-mode";

/** What this browser kept: "expert", "guided", or nothing (an unset, refused or hand-edited store). */
export function keptMode(storage: Pick<Storage, "getItem"> | null): "expert" | "guided" | null {
  try {
    const value = storage?.getItem(PIPELINE_MODE_KEY);
    return value === "expert" || value === "guided" ? value : null;
  } catch {
    return null;
  }
}

function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function run(): void {
  const nav = document.querySelector<HTMLElement>("nav.pipeline-mode");
  if (nav === null) return;
  const storage = store();
  const mode = nav.getAttribute("data-mode");
  if (nav.hasAttribute("data-chosen") && (mode === "expert" || mode === "guided")) {
    try {
      storage?.setItem(PIPELINE_MODE_KEY, mode);
    } catch {
      // A store that refuses a write leaves the choice for this page only.
    }
    return;
  }
  const restore = nav.getAttribute("data-restore");
  if (restore !== null && keptMode(storage) === "expert") window.location.replace(restore);
}

if (typeof document !== "undefined") run();

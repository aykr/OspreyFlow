/**
 * Load data's own limits on a release folder the Studio reads (slice IS5a). Over either, nothing is held and the person is told in
 * words (`studio.ts`). They are Load data's alone: the frame holds the folder for the session (`areas/shell/server/staging.ts`, reached
 * through the door's `heldFolders`), and its own guard is the store's `MAX_STAGED_VALUE_BYTES` (ADR-163 step 2; the adviser's 045,
 * point 5: "Load data keeps what is only its own").
 */

/** At most this much file text in one folder (2 MB). */
export const MAX_FOLDER_BYTES = 2 * 1024 * 1024;
/** At most this many files in one folder. */
export const MAX_FOLDER_FILES = 200;

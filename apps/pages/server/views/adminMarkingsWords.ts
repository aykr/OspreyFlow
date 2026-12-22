/**
 * Admin › Markings and grading's words (ADR-157; 0.7.6 items UX16, UX23, UX24; hand-off 039). v8 draws the section as "not final" (its
 * grading table, and "Markings: the list is managed here and chosen from a drop-down"), so these words are proposed (D-145): the
 * managed list's rules as ADR-157 states them, in the Admin pages' own plain words. A refusal is said in the Conduit's own sentence where
 * it sends one (each route words its refusals), and in these words where it does not.
 */
export const MARKINGS_SECTION_HREF = "/admin?section=markings";

export const ADMIN_MARKINGS_WORDS = {
  title: "Markings and grading",
  caption: "Markings, lowest first",
  lede:
    "The markings people choose from, lowest first. A marking used on a record keeps its place and can be retired, never deleted; the lowest marking stays lowest. Every change is audited.",
  columns: ["Marking", "Code", "State", "Actions"],
  used: "In use",
  notUsed: "Not used yet",
  retiredTag: "Retired",
  lowestTag: "Lowest",
  renameLink: (label: string): string => `Rename ${label}`,
  retireButton: (label: string): string => `Retire ${label}`,
  restoreButton: (label: string): string => `Offer ${label} again`,
  deleteLink: (label: string): string => `Delete ${label}`,
  moveUp: (label: string): string => `Move ${label} up`,
  moveDown: (label: string): string => `Move ${label} down`,
  // Adding
  addHeading: "Add a marking",
  labelLabel: "Label",
  labelHint: "What people see, up to 60 characters. Its code is made from it and never changes.",
  aboveLegend: "Just above",
  add: "Add the marking",
  labelMissing: "Give the marking a label",
  added: (label: string): string => `${label} is added.`,
  // Renaming
  renameTitle: (label: string): string => `Rename ${label}`,
  renameHint: "Its code, and every record holding it, stay as they are.",
  save: "Save",
  renamed: (label: string): string => `The marking is now called ${label}.`,
  // Retiring, offering again, moving
  retired: (label: string): string => `${label} is retired: it is offered nowhere from now on, and what holds it keeps it.`,
  restored: (label: string): string => `${label} is offered again.`,
  moved: (label: string): string => `${label} is moved.`,
  // Deleting
  deleteTitle: (label: string): string => `Delete ${label}?`,
  deleteSays: (label: string): string => `Delete ${label}? It has never been used, so nothing holds it. This cannot be undone.`,
  deleteConfirm: (label: string): string => `Delete ${label}`,
  deleted: (label: string): string => `${label} is deleted.`,
  // Profiles
  profilesHeading: "Starting profiles",
  profilesLede: "A profile adds the markings it holds that the list does not have yet, each above the rest. Nothing on the list is moved.",
  applyProfile: (name: string): string => `Apply ${name}`,
  applied: (name: string): string => `${name}'s markings are added where the list did not hold them.`,
  // Grading
  gradingHeading: "Grading scheme",
  gradingLede: "The scheme every new grade is given in. Grades given before keep the scheme they were given in.",
  gradingLegend: "Which scheme?",
  installedNote: (scheme: string): string => `This installation's own scheme is ${scheme}.`,
  saveGrading: "Save the grading scheme",
  gradingSaved: (scheme: string): string => `New grades are given in ${scheme} from now on.`,
  // Refusals and the rest
  errorTitle: "There is a problem",
  errorPrefix: "Error:",
  cancel: "Cancel",
  back: "Back to Markings and grading",
  unreadable: "The markings could not be read just now. Try again in a few minutes.",
  notDone: "That could not be done just now. Nothing was changed. Try again in a few minutes.",
} as const;

/**
 * What a case is for, on Case settings (0.7.5 group 7; the prototype's "What this case is for" and "Case record"; R97's purpose and questions;
 * scenario CP of `spec/08_ACCEPTANCE_SCENARIOS.md`). The settings page reads the case's purpose (`GET …/purpose`), its dossiers
 * (`GET …/dossiers`) and its saved results (`GET …/results`), all existing routes, each once, and says what they hold: the purpose, each
 * question with its status, and how many dossiers and saved results the case has. The Author holding `work_cases` is offered one page that
 * changes them (`edit=purpose`): the purpose, each question's words, one more question, and a question removed, each a write of its own
 * (`PUT …/purpose`, `PUT` and `DELETE …/purpose/questions/{id}`, `POST …/purpose/questions`), whose refusals are said in the page's words.
 * Nothing here marks a question answered: a person does that, on a dossier (rule 5). Never an id on the page.
 * Plain words, British English.
 */
import { purposeOf, resultsOf, summariesOf } from "./dossiersWords.js";
import type { Purpose } from "./dossiersWords.js";
import { caseSettingsHref } from "./casesWords.js";

export const purposeEditHref = (caseId: string): string => `${caseSettingsHref(caseId)}&edit=purpose`;

/** The most a purpose holds, and a question, and how many questions a case holds (the route's own limits, said before anything is sent). */
export const PURPOSE_MAX = 2000;
export const QUESTION_MAX = 2000;
export const QUESTIONS_MAX = 20;

export const PURPOSE_WORDS = {
  heading: "What this case is for",
  noPurpose: "No purpose has been written for this case.",
  questionsHeading: "Questions this case should answer",
  noQuestions: "No questions have been added.",
  open: "Open",
  answered: "Answered",
  change: "Change the purpose and questions",
  unreadable: "The purpose and questions could not be read just now.",
  recordHeading: "Case record",
  record: (dossiers: number, results: number): string =>
    `${dossiers} ${dossiers === 1 ? "dossier" : "dossiers"} and ${results} saved ${results === 1 ? "result" : "results"}.`,
  openDossiers: "Open the dossiers",
  recordUnreadable: "The case's dossiers and saved results could not be counted just now.",
  // The page that changes them.
  editTitle: "Change the purpose and questions",
  purposeLabel: "What is this case for?",
  purposeHint: "At most 2,000 characters. Leave it empty to clear it.",
  savePurpose: "Save the purpose",
  questionLabel: (n: number): string => `Question ${n}`,
  questionHint: "A person marks a question answered, on a dossier, never a model.",
  saveQuestion: "Save question",
  removeQuestion: "Remove question",
  removeHidden: (n: number): string => ` ${n}`,
  addLabel: "Add a question",
  addHint: "Up to 20 questions, each at most 2,000 characters.",
  addButton: "Add question",
  full: "A case can have at most 20 questions.",
  toSettings: "Back to Case settings",
  problem: "There is a problem",
  errorPrefix: "Error:",
  purposeTooLong: "The purpose can be at most 2,000 characters",
  questionEmpty: "Enter the question",
  questionTooLong: "A question can be at most 2,000 characters",
  tooMany: "A case can have at most 20 questions",
  questionGone: "That question is no longer in this case",
  onlyAuthor: "Only the case's Author can change its purpose and questions",
  nothingChanged: "Nothing was changed. Try again.",
  // Said once, on Case settings, after a write.
  purposeSaved: "The purpose was saved.",
  purposeCleared: "The purpose was cleared.",
  questionAdded: "The question was added.",
  questionSaved: "The question was saved.",
  questionRemoved: "The question was removed.",
} as const;

export interface PurposeView {
  purpose: string;
  questions: { id: string; text: string; answered: boolean; n: number }[];
}

export function purposeViewOf(body: unknown): PurposeView | undefined {
  const held: Purpose | undefined = purposeOf(body);
  if (held === undefined) return undefined;
  return { purpose: held.purpose, questions: held.questions.map((q, i) => ({ id: q.id, text: q.text, answered: q.status === "answered", n: i + 1 })) };
}

/** The case record's counts from the two lists' bodies; `undefined` when either is not what the routes send. */
export function recordOf(dossiers: unknown, results: unknown): { dossiers: number; results: number } | undefined {
  const d = summariesOf(dossiers);
  const r = resultsOf(results);
  return d === undefined || r === undefined ? undefined : { dossiers: d.length, results: r.length };
}

import { SERVICE } from "../serviceName.js";
/**
 * Ask AI outside a case (adviser hand-off 053; ADR-098 Amendment 18, PROPOSED, D-218): the words of `/help/ask` and of the frame's
 * "Ask AI" outside a case. Plain words, British English. The starter questions are the frozen v9 prototype's ("Or ask how to use
 * OspreyFlow", `ask.html`).
 */
export const HELP_ASK_PATH = "/help/ask";

export const HELP_ASK_WORDS = {
  /** The frame's button outside a case, and the page's heading (v9: "Ask AI"). */
  button: "Ask AI",
  title: "Ask AI",
  lead: `Ask how to use ${SERVICE}. Ask AI reads only the help guides for analysts, data engineers and administrators. No case data is read.`,
  notKept: "Answers here are not kept. When you leave this page the question and its answer are gone, and nobody else sees them.",
  inCase: "To ask about a case, open the case and use Ask AI about this case.",
  hint: "For example: how do I confirm a probable match?",
  starters: `Or ask how to use ${SERVICE}`,
  /** v9's three, each with who it is for. */
  starterQuestions: [
    { question: "How do I confirm a probable match?", for: "For analysts" },
    { question: "How do I set what a dataset's probable matches compare?", for: "For data engineers" },
    { question: "How do I give someone the right to edit matching rules?", for: "For administrators" },
  ],
  /** The Model chip: help questions are always answered on this service. */
  model: "Model",
  onService: "On this service",
  thisModel: "This service's model",
  stays: "Help questions are always answered on this service",
  /** The question box's two lines, true of a page that keeps nothing (the case's say the answer will be there, and the words are kept). */
  wait: "A local model can take a few minutes. Stay on this page: the answer is shown here once and not kept.",
  recorded: "That you asked is recorded, as every question to the model is; your question and its answer are not kept.",
  notAskedTitle: "Your question was not asked",
  notAsked: `${SERVICE} could not reach the service that answers questions. Nothing was sent. Try again in a few minutes.`,
  deadlineTitle: "The answer took too long",
  deadline: "No answer came in time, so none is shown. Try again, or ask a shorter question.",
  rightTitle: "You cannot ask the model",
} as const;

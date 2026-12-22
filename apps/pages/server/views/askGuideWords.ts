/**
 * The Ask safeguards guide's own words (0.7.6 P2; the frozen v9 prototype's `drawGuide()` in `ask.html`, its `GT` and its tab bodies).
 * The seventeen safeguards' words are not here: they are the register's (`server/askSafeguards.json`, F9), shared with the checklist and
 * Admin's Board. Words marked "proposed" are not v9's: v9 names invented case material in its worked example, and a page of the product
 * names none.
 */

/** The guide's four parts, each its own address (`?part=<id>`), so that the guide needs no script; v9's `GT`. */
export const GUIDE_PARTS = [
  { id: "safeguards", name: "The seventeen safeguards" },
  { id: "reading", name: "Reading the checklist" },
  { id: "limits", name: "What they do not do" },
  { id: "background", name: "Background" },
] as const;

export type GuidePartId = (typeof GUIDE_PARTS)[number]["id"];

const NUMBER_WORDS: Record<number, string> = { 1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine", 10: "Ten", 11: "Eleven", 12: "Twelve" };

export const GUIDE_WORDS = {
  title: "Ask safeguards guide",
  caption: "Ask AI",
  lede: "What protects you, the case and the organisation when you ask the AI, in plain words. Each safeguard here has the same number and name as on the checklist under every answer.",
  back: "Back to Ask AI",
  parts: "Parts of the guide",
  /** v9: "Eleven are in the service today. Six are new in 0.7.6." The counts are the register's. */
  count: (built: number, added: number): string => `${NUMBER_WORDS[built] ?? String(built)} are in the service today. ${NUMBER_WORDS[added] ?? String(added)} are new in 0.7.6.`,
  status: { built: "Built", new: "New in 0.7.6" },
  does: "What it does",
  see: "What you see",
  not: "What it does not do",
  marks: {
    heading: "Three marks",
    head: ["Mark", "Means", "What to do"],
    rows: [
      ["✓ Met", "The safeguard applied to this answer and found nothing.", "Nothing."],
      ["! Flagged", "The safeguard applied and found something. The answer was still given.", "Check the answer against the source it names. You can leave the source out and ask again."],
      ["– Not for this answer", "The safeguard is real and switched on, and works somewhere else: on Ask to search, or across many questions.", "Nothing."],
    ],
  },
  flaggable: {
    heading: "Which safeguards can be flagged",
    before: "Two, on an answer: ",
    first: { code: "AS-12", name: "Material is data", when: ", when a document you asked about contains text written as instructions to a model; and " },
    second: { code: "AS-13", name: "Unsourced sentences marked", when: ", when a sentence in the answer has no source. The others either hold or the question is refused. A refused question has no answer and so no checklist: you are told which safeguard refused it and why." },
  },
  example: {
    heading: "A worked example",
    // proposed: v9's example names its invented case ("How is Vance, Ryan linked to the seized handset?"); the counts are its checklist's.
    text: "An answer with two flags shows 12 met, 2 flagged and 3 not for this answer. The two flags are a planted instruction in one of the documents read, and one sentence with no source.",
  },
  steps: {
    heading: "Two kinds of step",
    text: [
      "In \"How this was answered\", a solid line is ",
      "looked up",
      ": matched by name or attribute in the case's data, with nothing interpreted. A dashed line is ",
      "read from text",
      ": the model read a document and drew a statement from it. Check those against the source.",
    ],
  },
  limits: [
    ["They do not make an answer correct.", "A model can misread a document it was properly given. The sources and the marks show you what is supported. You still check the source."],
    ["Material is data lowers the risk from planted instructions and does not remove it.", "Whatever a document persuades the model to say, the model can do nothing, and a person decides."],
    ["The Ask watch sees patterns after the event.", "It tells a person. It does not stop a question, apart from the personal limit."],
    ["A word list catches listed words.", "It does not understand meaning, and a match may only repeat what a document says."],
    ["Answer quality has a measured floor only for Ask to search.", "Ask about a case has none yet."],
  ] as const,
  background: {
    lede: "For readers who want to know where the safeguards come from. Mappings are for convenience. They claim no assessment or certification.",
    designHeading: "Design choices",
    design: [
      ["Built into the service.", "The safeguards are rules in the service's own code and in Admin. No outside guardrail product runs between you and the model."],
      ["Rules before judgement.", "Where a fixed rule can do the job (access, size, sources, plain text), a rule is used. A second model is not asked to judge the first."],
      ["The model has no hands.", "This is the safeguard the others lean on."],
      ["The service writes the record.", "The account of each answer is written by the service and never by the model."],
    ] as const,
    owaspHeading: "Against the OWASP list for LLM applications (2025)",
    owaspHead: ["Risk", "Safeguards"],
    owasp: [
      ["Prompt injection", "AS-01, AS-02, AS-03, AS-12"],
      ["Sensitive information disclosure", "AS-01, AS-04, AS-06, AS-10"],
      ["Improper output handling", "AS-02, AS-07, AS-10"],
      ["Excessive agency", "AS-02"],
      ["Misinformation", "AS-07, AS-13, AS-17"],
      ["Unbounded consumption", "AS-05, AS-11, AS-14"],
      ["Supply chain; data and model poisoning", "Outside this guide"],
    ],
    railsHeading: "In the words of guardrail libraries",
    railsLede: "Some guardrail libraries describe five kinds of \"rail\". The same safeguards, in those words:",
    railsHead: ["Rail type", "Guards", "Safeguards"],
    rails: [
      ["Input", "What goes to the model", "AS-03, AS-04, AS-09, AS-11, AS-12, AS-14"],
      ["Retrieval", "The material fetched for the model", "AS-01, AS-05, AS-06, AS-12"],
      ["Execution", "Tools the model may call", "AS-02. Ask has no tools"],
      ["Output", "What comes back to you", "AS-07, AS-10, AS-13"],
      ["Dialog", "The path a conversation may take", "None today"],
      ["No equivalent", "", "AS-08, AS-15, AS-16, AS-17"],
    ],
    furtherHeading: "Further reading",
    further: "For administrators: Admin, Ask safeguards, Assurance report (drawn in a later round).",
  },
} as const;

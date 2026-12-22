/** The words of Load data › New dataset (adviser hand-off 061, U-01). British English. The frozen prototype draws no such screen: its
 * help's own sentence ("New datasets are made only here, in Load data") and the route's refusals are the words it keeps to. */
export const NEW_DATASET_WORDS = {
  title: "Load data · New dataset",
  intro: "A new dataset starts empty, for one of your units. Every Analyst in the unit can start cases on it once data is loaded.",
  name: "Dataset name",
  nameHint: "Say what the data is, so analysts can tell it apart.",
  unit: "Which of your units is it for?",
  create: "Create the dataset",
  cancel: "Cancel",
  nameEmpty: "Enter a name for the dataset.",
  nameTooLong: (most: number): string => `The name must be ${most} characters or fewer.`,
  needsRight: "Making a dataset needs Edit pipelines. Ask an administrator to give it to you.",
  doing: "Making the dataset",
  problem: "There is a problem",
} as const;

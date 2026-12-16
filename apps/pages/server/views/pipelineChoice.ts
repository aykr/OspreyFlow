/**
 * The one Pipeline choice of Test before loading and Load rules (hand-off dfl 001, p58 and p60; `studio/pipeline-choice.njk`): the
 * dataset's pipelines by name, the chosen one marked. Display only: the route still checks the pipeline posted against the dataset's
 * own, and the Conduit authorises every read and run as the person (rules 3 and 4).
 */
import { pipelineParts } from "./pipelineNames.js";

export interface ChoiceRow {
  value: string;
  text: string;
  checked: boolean;
}

export function choiceRows(pipelines: readonly { id: string; name: string }[], chosen: string | null): ChoiceRow[] {
  return pipelines.map((p) => ({ value: p.id, text: pipelineParts(p.name).title, checked: p.id === chosen }));
}


import type { WorkingSetDelta } from "../workingset/models";

export type {
  Bridge,
  Group,
  Groups,
  BusiestDays,
  BusyDay,
  RankedLink,
  RankedLinks,
  RankedNode,
  RankedNodes,
  TypeCounts,
  ConfirmedNode,
  LoadSummary,
  MarkedNode,
  WhatsNew,
  StarterQuestion,
  StarterQuestions,
} from "../../../schemas/generated";


export interface RankingPage {
  entityType?: string;
  limit?: number;
  offset?: number;
}


export interface StarterRun {
  delta: WorkingSetDelta;
  added_nodes: number;
  added_links: number;
}



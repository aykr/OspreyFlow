/** Step 1a's import check's own types (`reachAcross.mjs`; ADR-160 decision 7). */
export declare const APP_DIR: string;
export declare const AREAS_FILE: string;
export declare const SCANNED: string[];
export declare const TEMPLATE_DIRS: string[];
export interface AreaList {
  areas: { id: string; name?: string; owner?: string; folder?: string; paths?: string[] }[];
  common?: { owner?: string; paths?: string[] };
}
export interface AppImport {
  from: string;
  to: string;
  kind: "import" | "include" | "from" | "extends";
}
export interface ReachAcross extends AppImport {
  fromArea: string;
  toArea: string;
}
export interface ReachAcrossReport {
  across: ReachAcross[];
  unplaced: string[];
}
export declare function readAreas(file?: string): AreaList;
export declare function groupOf(file: string, list: AreaList): string | null;
export declare function importsOf(root?: string, list?: AreaList): AppImport[];
export declare function reachAcross(root?: string, list?: AreaList): ReachAcrossReport;
export declare function reportText(report: ReachAcrossReport): string;

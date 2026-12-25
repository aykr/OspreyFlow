/** The import check's own types (`reachAcross.mjs`; ADR-160 decision 7). */
export declare const APP_DIR: string;
export declare const AREAS_FILE: string;
export declare const SCANNED: string[];
export declare const ALLOWED_FILE: string;
export declare const TEMPLATE_DIRS: string[];
export interface AllowedEntry {
  importer: string;
  imported: string;
  reason: string;
}
export interface AllowedList {
  allowed: AllowedEntry[];
}
export interface AreaList {
  areas: { id: string; name?: string; owner?: string; folder?: string; paths?: string[] }[];
  common?: { owner?: string; paths?: string[] };
}
export interface AppImport {
  from: string;
  to: string;
  kind: "import" | "include" | "from" | "extends";
  /** An `export … from` (ADR-163 step 3's wall: a common file re-exporting a frame internal fails). */
  reexport?: boolean;
}
export interface ReachAcross extends AppImport {
  fromArea: string;
  toArea: string;
}
export interface ReachAcrossReport {
  across: ReachAcross[];
  /** Common files, other than the door's entry, re-exporting a frame internal (ADR-163 step 3). */
  relayed?: AppImport[];
  unplaced: string[];
}
export interface WallCheck {
  unlisted: ReachAcross[];
  stale: AllowedEntry[];
}
export declare function readAllowed(file?: string): AllowedList;
export declare function wallCheck(report: ReachAcrossReport, allowed?: AllowedList): WallCheck;
export declare function readAreas(file?: string): AreaList;
export declare function groupOf(file: string, list: AreaList): string | null;
export declare function importsOf(root?: string, list?: AreaList): AppImport[];
export declare function reachAcross(root?: string, list?: AreaList): ReachAcrossReport;
export declare function reportText(report: ReachAcrossReport): string;
export declare function failures(report: ReachAcrossReport, allowed?: AllowedList): string[];
/** The door's entry for the areas, in the common layer (ADR-163 decision 2). */
export declare const DOOR_ENTRY: string;
/** Whether `file` is one of the frame's internals (ADR-163 step 3): in `areas/shell/server/`, but the door. */
export declare function isFrameInternal(file: string): boolean;

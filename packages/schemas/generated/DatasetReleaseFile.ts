// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Apiversion = "ospreyflow.io/v1";
export type Kind = "DatasetReleaseFile";
export type Name = string;
export type Version = string;

/**
 * 0.7.6 item 8.16: a release as one YAML file, to download and to import. It holds the bundle
 * exactly as Export writes it, each file's text by its path, the manifest (`release.yaml`) with
 * its checksums among them; so it unpacks to that bundle, which is then read and checked as any
 * bundle is. Its `metadata` repeats the manifest's, so a file can be named and checked without
 * opening it.
 */
export interface DatasetReleaseFile {
  apiVersion: Apiversion;
  kind: Kind;
  metadata: ReleaseMetadata;
  files: Files;
}
export interface ReleaseMetadata {
  name: Name;
  version: Version;
}
export interface Files {
  [k: string]: string;
}

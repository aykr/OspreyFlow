
/** A release's name as Kubernetes takes one: lower case, digits, '-' and '.'. */
export function releaseName(datasetName: string): string {
  const slug = datasetName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.slice(0, 60) || "release";
}

/** The bundle's files from a chosen folder: each path below the folder, as the export wrote it. */
export async function bundleFromFolder(
  files: readonly File[],
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const file of files) {
    const relative =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
      file.name;
    const parts = relative.split("/");
    const path =
      parts.length > 1 ? parts.slice(1).join("/") : (parts[0] ?? file.name);
    out[path] = await file.text();
  }
  return out;
}

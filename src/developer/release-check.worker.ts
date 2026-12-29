import { unpack } from "@/lib/studio";
import { inspectPackage, type PackageAudit } from "./preflight";
import type { DevExtension } from "./types";

export type InspectionResult =
  | { error: string }
  | { audit: PackageAudit; bytes: Uint8Array };

self.onmessage = async (event: MessageEvent<{ file: File; extension: DevExtension }>) => {
  const { file, extension } = event.data;
  try {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const audit = inspectPackage(extension, unpack(bytes));
    if (!audit.manifest) {
      const problem = audit.checks.find(check => check.group === "Manifest" && check.level === "fail");
      throw new Error(problem?.detail || "The package needs a valid manifest.json.");
    }
    if (audit.manifest.id && audit.manifest.id !== extension.ext_id) {
      throw new Error(`The selected package belongs to ${audit.manifest.id}. Choose a package for ${extension.ext_id}.`);
    }
    // Return the exact inspected bytes for upload. Extracted files stay in this short-lived worker.
    self.postMessage({ audit, bytes } satisfies InspectionResult, { transfer: [buffer] });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "";
    self.postMessage({ error: detail || "The package could not be opened." } satisfies InspectionResult);
  }
};

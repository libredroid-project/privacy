import { zipSync } from "fflate";
import { sanitizeUnpackedArchive } from "@/lib/security";
import { unpack } from "@/lib/studio";

export type EditorFiles = Record<string, Uint8Array>;
type Input = { files: EditorFiles } | { bytes: ArrayBuffer };

self.onmessage = ({ data }: MessageEvent<Input>) => {
  try {
    if ("files" in data) {
      const zipped = zipSync(data.files, { level: 6 });
      self.postMessage({ result: zipped }, { transfer: [zipped.buffer] });
    } else {
      const files = sanitizeUnpackedArchive(unpack(new Uint8Array(data.bytes)));
      const buffers = new Set(Object.values(files).map(file => file.buffer));
      self.postMessage({ result: files }, { transfer: [...buffers] });
    }
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : "The package could not be processed." });
  }
};

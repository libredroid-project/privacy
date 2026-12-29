import { api, ApiError, assertSafeUploadUrl } from "@/lib/api";
import type { DevExtension } from "@/developer/types";

/** fflate returns views that may not be backed by a plain ArrayBuffer. */
export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.buffer instanceof ArrayBuffer && bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(bytes));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export interface PublishOptions {
  version: string;
  versionCode: number;
  changelog?: string;
  permissions: string[];
  minAppVersion?: number;
}

type Progress = { signal?: AbortSignal; stage?: (text: string) => void };
type Resume = (progress: Progress) => Promise<void>;

// Only the open release form retains this continuation. It captures the same bytes and
// signed upload target. Never put it in a draft, browser storage, logs or a URL.
export class InterruptedRelease extends Error {
  readonly step: "upload" | "verification";
  readonly resume: Resume;
  constructor(step: "upload" | "verification", resume: Resume) {
    super(step === "upload"
      ? "The package upload was interrupted. Retry this upload or check the reserved version in Releases."
      : "Verification was interrupted. Retry verification without uploading the package again.");
    this.step = step;
    this.resume = resume;
  }
}

/**
 * The one path every release takes: announce, upload to the signed target,
 * let the server verify hash, size and manifest. The listing fields travel
 * along because a fresh version re-enters the review.
 */
export async function publishVersion(
  ext: DevExtension,
  bytes: Uint8Array,
  options: PublishOptions,
  progress: Progress = {},
): Promise<void> {
  if (!ext.license?.trim()) {
    throw new Error("Add a license in the store listing before publishing.");
  }

  progress.stage?.("Preparing the release…");
  const sha256 = await sha256Hex(bytes);
  progress.signal?.throwIfAborted();
  const payload = {
    ext_id: ext.ext_id,
    name: ext.name,
    version: options.version,
    version_code: options.versionCode,
    min_app_version: options.minAppVersion ?? 0,
    license: ext.license,
    author: ext.author || null,
    summary: ext.summary || null,
    description: ext.description || null,
    category: ext.category || "other",
    homepage_url: ext.homepage_url || null,
    source_url: ext.source_url || null,
    icon_url: ext.icon_url || null,
    screenshots: ext.screenshots || [],
    changelog: options.changelog || null,
    permissions: options.permissions,
    sha256,
    file_size: bytes.byteLength,
  };

  const created = await api<{ upload: { signed_url: string } }>(
    `/v1/extensions/${encodeURIComponent(ext.ext_id)}/versions`,
    {
      method: "POST",
      signal: progress.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  const target = created.upload.signed_url;
  assertSafeUploadUrl(target);
  const packageBlob = new Blob([toArrayBuffer(bytes)], { type: "application/zip" });

  async function verify({ signal, stage }: Progress) {
    signal?.throwIfAborted();
    stage?.("Verifying the uploaded package…");
    try {
      const result = await api<{ verified: boolean; sha256: string; file_size: number }>(
        `/v1/extensions/${encodeURIComponent(ext.ext_id)}/finalize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version_code: options.versionCode }),
          signal,
        });
      if (!result.verified || result.sha256 !== sha256 || result.file_size !== packageBlob.size) {
        throw new Error("The server did not confirm these package bytes. Check the release before continuing.");
      }
    } catch (error) {
      if (!signal?.aborted && (error instanceof TypeError || (error instanceof ApiError && error.status >= 500))) {
        throw new InterruptedRelease("verification", verify);
      }
      throw error;
    }
  }

  async function upload(next: Progress) {
    next.signal?.throwIfAborted();
    next.stage?.("Uploading the package…");
    let put: Response;
    try {
      put = await fetch(target, {
        method: "PUT",
        headers: { "Content-Type": "application/zip" },
        body: packageBlob,
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: next.signal,
      });
    } catch (error) {
      if (next.signal?.aborted) throw error;
      throw new InterruptedRelease("upload", upload);
    }
    if (put.status >= 500 || put.status === 408 || put.status === 429) throw new InterruptedRelease("upload", upload);
    if (!put.ok) throw new Error(`The upload was refused (${put.status}). Check the reserved version in Releases.`);
    await verify(next);
  }
  await upload(progress);
}

export const PUBLISH_ERRORS: Record<string, string> = {
  email_not_verified:
    "Verify your e-mail first. The console has a verification card on the overview page.",
  too_many_pending_submissions:
    "You already have 3 submissions in review. Wait for the review before uploading more.",
  pending_version_exists:
    "This extension already has a version in review. Wait for the decision before the next release.",
  version_code_too_low: "The version code must be higher than the last submitted one.",
  sha256_mismatch: "The uploaded package did not match the announced hash. Try again.",
  file_size_mismatch: "The uploaded package changed on the way up. Try again.",
  manifest_id_mismatch: "manifest.json must contain the same id as the extension.",
  manifest_version_code_mismatch:
    "manifest.json has a different versionCode than the upload. The editor bumps it for you.",
  manifest_license_missing: "manifest.json needs a license field.",
  manifest_permission_unknown: "manifest.json lists a permission the app does not know.",
  invalid_package: "The package could not be read as a zip. Rebuild it and try again.",
  not_a_zip: "The uploaded file is not a zip.",
  upload_missing: "The upload did not arrive. Try again.",
};

export function publishErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return Object.hasOwn(PUBLISH_ERRORS, message) ? PUBLISH_ERRORS[message] : message;
}

import type { ApiErrorCode } from "./api/errors";
import type { FileRecord, SessionLimits } from "./api/types";
import { kindFromFile } from "./limits";

export interface Rejection {
  fileName: string;
  code: ApiErrorCode;
}

export interface ValidationResult {
  accepted: File[];
  rejected: Rejection[];
}

/**
 * Client-side checks give instant feedback (S07). They are a convenience only:
 * the server repeats every check (PRD 7.5).
 */
export function validateSelection(
  incoming: File[],
  existing: FileRecord[],
  limits: SessionLimits,
): ValidationResult {
  const accepted: File[] = [];
  const rejected: Rejection[] = [];

  // Failed files still occupy a slot and storage until the visitor removes them.
  const active = existing;
  let count = active.length;
  let bytes = active.reduce((sum, f) => sum + f.size, 0);
  const seen = new Set(active.map((f) => `${f.name}::${f.size}`));

  for (const file of incoming) {
    const reject = (code: ApiErrorCode) => rejected.push({ fileName: file.name, code });

    if (!kindFromFile(file) || !limits.acceptedKinds.includes(kindFromFile(file)!)) {
      reject("UNSUPPORTED_TYPE");
      continue;
    }
    if (file.size === 0) {
      reject("EMPTY_FILE");
      continue;
    }
    if (file.size > limits.maxFileBytes) {
      reject("FILE_TOO_LARGE");
      continue;
    }
    const key = `${file.name}::${file.size}`;
    if (seen.has(key)) {
      reject("DUPLICATE");
      continue;
    }
    if (count >= limits.maxFiles) {
      reject("FILE_LIMIT_REACHED");
      continue;
    }
    if (bytes + file.size > limits.maxSessionBytes) {
      reject("STORAGE_LIMIT_REACHED");
      continue;
    }
    seen.add(key);
    count += 1;
    bytes += file.size;
    accepted.push(file);
  }

  return { accepted, rejected };
}

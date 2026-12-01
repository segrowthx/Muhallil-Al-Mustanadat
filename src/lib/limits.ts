import type { FileKind, SessionLimits } from "./api/types";

/**
 * Placeholder limits drawn in the Figma file ("00 · Cover and open decisions").
 * All of these still need the owner's written approval (PRD §13). The server is the
 * source of truth: the session snapshot returns the real limits and the UI uses those.
 */
export const DEFAULT_LIMITS: SessionLimits = {
  maxFileBytes: 10 * 1024 * 1024,
  maxFiles: 5,
  maxSessionBytes: 50 * 1024 * 1024,
  maxQuestionChars: 2000,
  acceptedKinds: ["pdf", "docx"],
};

/** Show the "storage nearly full" warning (S17) at this fraction of the session quota. */
export const STORAGE_WARNING_RATIO = 0.9;

export const ACCEPT_ATTRIBUTE =
  ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const MIME_BY_KIND: Record<FileKind, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export function kindFromFile(file: Pick<File, "name" | "type">): FileKind | null {
  const ext = file.name.toLowerCase().split(".").pop();
  // The extension decides the candidate; a declared MIME type that contradicts it is rejected.
  // Browsers often send an empty type, so an empty type is accepted here — the server
  // re-checks the real content (magic bytes), as required by PRD 7.5.
  if (ext === "pdf" && (file.type === "" || file.type === MIME_BY_KIND.pdf)) return "pdf";
  if (ext === "docx" && (file.type === "" || file.type === MIME_BY_KIND.docx)) return "docx";
  return null;
}

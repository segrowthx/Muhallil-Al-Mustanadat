import type { Citation, FileKind } from "./api/types";

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`;
}

export function kindLabel(kind: FileKind): string {
  return kind === "pdf" ? "PDF" : "DOCX";
}

/** "p. 4" for PDFs, "Section: Payment schedule" for DOCX. Never invents a page number (PRD 4.5). */
export function citationLocation(c: Pick<Citation, "page" | "section">): string | null {
  if (typeof c.page === "number") return `p. ${c.page}`;
  if (c.section) return `Section: ${c.section}`;
  return null;
}

export function pluralFiles(n: number): string {
  return `${n} ready file${n === 1 ? "" : "s"}`;
}

export function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  // Fallback for very old browsers; IDs used client-side only (clientMsgId)
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

import type { Citation } from "@/lib/api";
import { citationLocation, kindLabel } from "@/lib/format";
import { KindBadge } from "./FileItem";

/**
 * Figma component "CitationCard" — Kind: PDF | DOCX | Removed.
 * Surface, 1px border, radius 8, padding 12, 32px type badge.
 * Clickable (opens the source preview, S12) unless the file was removed.
 */
export function CitationCard({ citation, onOpen }: { citation: Citation; onOpen?: (c: Citation) => void }) {
  const location = citationLocation(citation);

  if (citation.removed) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-line bg-sunken p-3">
        <KindBadge label="—" size={32} muted />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="truncate text-body-sm text-muted">{citation.fileName}</p>
          <p className="text-caption text-muted">File removed</p>
        </div>
      </div>
    );
  }

  const content = (
    <>
      <KindBadge label={kindLabel(citation.kind)} size={32} />
      <span className="flex min-w-0 flex-col gap-1 text-start">
        <span className="truncate text-body-sm text-ink">{citation.fileName}</span>
        {location ? <span className="text-caption text-muted">{location}</span> : null}
      </span>
    </>
  );

  if (!onOpen) {
    return <div className="flex items-center gap-3 rounded-md border border-line bg-surface p-3">{content}</div>;
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(citation)}
      aria-label={`View source: ${citation.fileName}${location ? `, ${location}` : ""}`}
      className="flex w-full items-center gap-3 rounded-md border border-line bg-surface p-3 transition-colors hover:border-line-strong hover:bg-app"
    >
      {content}
    </button>
  );
}

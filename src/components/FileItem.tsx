import type { FileRecord } from "@/lib/api";
import { formatBytes, kindLabel } from "@/lib/format";
import { StatusPill } from "./ui/StatusPill";
import { CloseIcon, RetryIcon } from "./ui/Icon";

/** Small square badge showing the file type (Figma "file-icon": 36px, accent/subtle, radius 6). */
export function KindBadge({ label, size = 36, muted = false }: { label: string; size?: number; muted?: boolean }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={`flex shrink-0 items-center justify-center rounded-sm text-caption ${
        muted ? "bg-surface text-muted" : "bg-accent-subtle text-accent"
      } ${label.length > 3 ? "text-[10px]" : ""}`}
    >
      {label}
    </span>
  );
}

/**
 * Figma component "FileItem" — State: Selected | Uploading | Processing | Ready | Failed.
 * Card: surface, 1px border, radius 8, padding 12. Uploading adds a 4px progress track;
 * Failed adds a caption with the reason. Remove and Retry controls are required by PRD 4.2 / FR-17.
 */
export function FileItem({
  file,
  onRemove,
  onRetry,
}: {
  file: FileRecord;
  onRemove: (file: FileRecord) => void;
  onRetry: (file: FileRecord) => void;
}) {
  const meta =
    file.status === "uploading" ? `${formatBytes(file.size)} · uploading` : `${formatBytes(file.size)} · ${kindLabel(file.kind)}`;

  return (
    <li className="flex flex-col gap-2 rounded-md border border-line bg-surface p-3">
      <div className="flex items-start gap-3">
        <KindBadge label={kindLabel(file.kind)} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="truncate text-body-sm text-ink" title={file.name}>
            {file.name}
          </p>
          <p className="text-caption text-muted">{meta}</p>
          <div className="flex items-center justify-between gap-2">
            <StatusPill status={file.status} progress={file.progress} />
            <div className="-mr-1.5 flex shrink-0 gap-0.5">
              {file.status === "failed" ? (
                <button
                  type="button"
                  onClick={() => onRetry(file)}
                  aria-label={`Retry ${file.name}`}
                  title="Retry"
                  className="flex size-7 items-center justify-center rounded-sm text-ink-2 hover:bg-sunken hover:text-ink"
                >
                  <RetryIcon size={15} />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onRemove(file)}
                aria-label={
                  file.status === "uploading" || file.status === "selected"
                    ? `Cancel upload of ${file.name}`
                    : `Remove ${file.name}`
                }
                title={file.status === "uploading" || file.status === "selected" ? "Cancel upload" : "Remove file"}
                className="flex size-7 items-center justify-center rounded-sm text-ink-2 hover:bg-sunken hover:text-ink"
              >
                <CloseIcon size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {file.status === "uploading" ? (
        <div
          role="progressbar"
          aria-label={`Uploading ${file.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={file.progress ?? 0}
          className="h-1 overflow-hidden rounded-full bg-sunken"
        >
          <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${file.progress ?? 0}%` }} />
        </div>
      ) : null}

      {file.status === "failed" ? (
        <p className="text-caption text-danger">
          {file.errorMessage ?? "Couldn't extract text from this file. Retry or remove it."}
        </p>
      ) : null}
    </li>
  );
}

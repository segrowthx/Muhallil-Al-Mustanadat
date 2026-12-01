import type { FileStatus } from "@/lib/api";

export type PillStatus = FileStatus | "removed";

/**
 * Figma component "StatusPill". Every state pairs colour with a text label,
 * so status never relies on colour alone (PRD 7.4).
 */
const STYLES: Record<PillStatus, { wrap: string; dot: string; label: string }> = {
  selected: { wrap: "bg-sunken text-ink-2", dot: "bg-ink-2", label: "Ready to upload" },
  uploading: { wrap: "bg-accent-subtle text-accent", dot: "bg-accent", label: "Uploading" },
  processing: { wrap: "bg-processing-bg text-processing", dot: "bg-processing", label: "Processing…" },
  ready: { wrap: "bg-success-bg text-success", dot: "bg-success", label: "Ready" },
  failed: { wrap: "bg-danger-bg text-danger", dot: "bg-danger", label: "Processing failed" },
  removed: { wrap: "bg-sunken text-muted", dot: "bg-muted", label: "File removed" },
};

export function StatusPill({ status, progress, label }: { status: PillStatus; progress?: number; label?: string }) {
  const s = STYLES[status];
  const text =
    label ?? (status === "uploading" && typeof progress === "number" ? `${s.label} ${progress}%` : s.label);
  return (
    <span className={`inline-flex h-6 w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-label ${s.wrap}`}>
      <span
        aria-hidden
        className={`size-1.5 rounded-full ${s.dot} ${status === "processing" ? "animate-pulse" : ""}`}
      />
      {text}
    </span>
  );
}

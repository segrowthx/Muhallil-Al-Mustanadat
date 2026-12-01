import type { ReactNode } from "react";
import { CloseIcon } from "./Icon";

export type BannerTone = "info" | "warning" | "error";

const TONES: Record<BannerTone, { wrap: string; dot: string }> = {
  info: { wrap: "bg-accent-subtle text-ink", dot: "bg-accent" },
  warning: { wrap: "bg-processing-bg text-processing", dot: "bg-processing" },
  error: { wrap: "bg-danger-bg text-danger", dot: "bg-danger" },
};

/** Figma component "Banner" — Tone: Info | Warning | Error. Padding 12/16, gap 12, radius 8. */
export function Banner({
  tone = "info",
  children,
  onDismiss,
  action,
  className = "",
}: {
  tone?: BannerTone;
  children: ReactNode;
  onDismiss?: () => void;
  action?: ReactNode;
  className?: string;
}) {
  const t = TONES[tone];
  return (
    <div
      role={tone === "info" ? "status" : "alert"}
      className={`flex items-start gap-3 rounded-md px-4 py-3 text-body-sm ${t.wrap} ${className}`}
    >
      <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${t.dot}`} />
      <div className="min-w-0 flex-1">
        {children}
        {action ? <div className="mt-1">{action}</div> : null}
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="-mr-1 -mt-0.5 rounded-sm p-1 opacity-70 hover:opacity-100"
        >
          <CloseIcon size={14} />
        </button>
      ) : null}
    </div>
  );
}

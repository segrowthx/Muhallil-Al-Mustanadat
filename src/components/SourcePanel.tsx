"use client";

import { useEffect, useRef, useState } from "react";
import type { Citation, SourcePreview } from "@/lib/api";
import { toApiError } from "@/lib/api";
import { Button } from "./ui/Button";
import { Banner } from "./ui/Banner";

type Load = { state: "loading" } | { state: "ready"; data: SourcePreview } | { state: "error"; message: string };

/**
 * S12 · Source preview (optional in the MVP). Desktop: 420px panel on the right with
 * Overlay elevation. Mobile/tablet: full-screen sheet. Access is checked by the server
 * against the visitor's own session (PRD 4.5 / 6.2).
 */
export function SourcePanel({
  citation,
  load,
  onClose,
}: {
  citation: Citation;
  load: (c: Citation) => Promise<SourcePreview>;
  onClose: () => void;
}) {
  const [result, setResult] = useState<Load>({ state: "loading" });
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResult({ state: "loading" });
    load(citation)
      .then((data) => alive && setResult({ state: "ready", data }))
      .catch((e) => alive && setResult({ state: "error", message: toApiError(e).message }));
    return () => {
      alive = false;
    };
  }, [citation, load]);

  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const where =
    typeof citation.page === "number"
      ? `Page ${citation.page} · Cited in this answer`
      : citation.section
        ? `${citation.section} · Cited in this answer`
        : "Cited in this answer";

  return (
    <aside
      aria-label={`Source: ${citation.fileName}`}
      className="fixed inset-0 z-40 flex flex-col bg-surface lg:static lg:z-auto lg:w-[420px] lg:shrink-0 lg:border-l lg:border-line lg:shadow-overlay"
    >
      <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="truncate text-h3 text-ink" title={citation.fileName}>
            {citation.fileName}
          </h2>
          <p className="text-caption text-muted">{where}</p>
        </div>
        <Button ref={closeBtn} variant="ghost" onClick={onClose}>
          Close
        </Button>
      </header>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-6">
        {result.state === "error" ? (
          <Banner tone="error">{result.message}</Banner>
        ) : (
          <>
            {/* Page render placeholder — Phase 3 may replace with a session-scoped rendered page */}
            <div
              aria-hidden
              className="flex aspect-[370/480] w-full flex-col gap-3 rounded-md bg-sunken p-6"
            >
              {[92, 100, 84, 96, 70, 0, 100, 88, 94, 60].map((w, i) =>
                w === 0 ? (
                  <span key={i} className="h-2" />
                ) : (
                  <span key={i} className="h-2 rounded-full bg-line" style={{ width: `${w}%` }} />
                ),
              )}
            </div>
            <figure className="flex flex-col gap-2 rounded-md bg-accent-subtle px-4 py-3">
              <figcaption className="text-label text-accent">Cited passage</figcaption>
              {result.state === "loading" ? (
                <span className="h-4 w-3/4 animate-pulse rounded-full bg-line" />
              ) : (
                <blockquote className="text-body-sm text-ink">
                  {result.data.excerpt || "No excerpt is available for this source."}
                </blockquote>
              )}
            </figure>
          </>
        )}
        <p className="text-caption text-muted">Preview is limited to this session&apos;s file. Nothing is shared outside it.</p>
      </div>
    </aside>
  );
}

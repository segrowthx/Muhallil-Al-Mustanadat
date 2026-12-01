"use client";

import type { FileRecord } from "@/lib/api";
import type { Workspace } from "@/lib/useWorkspace";
import { formatBytes } from "@/lib/format";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { Dropzone } from "./Dropzone";
import { FileItem } from "./FileItem";
import { Wordmark } from "./Wordmark";

/**
 * Sidebar contents (S01–S07, S17) — also rendered inside the mobile drawer (S10–S11).
 * Top: wordmark, Upload Your Files, notices, file list. Bottom: privacy note + End session.
 */
export function FilePanel({
  ws,
  onRequestRemove,
  onRequestEndSession,
  onOpenPrivacy,
  headingLevel = "h1",
}: {
  ws: Workspace;
  onRequestRemove: (file: FileRecord) => void;
  onRequestEndSession: () => void;
  onOpenPrivacy: () => void;
  headingLevel?: "h1" | "div";
}) {
  const { files, limits } = ws;
  const storageFull = ws.usedBytes >= limits.maxSessionBytes;
  const uploadDisabled = ws.fileLimitReached || storageFull;

  return (
    <div className="flex min-h-full flex-col gap-4">
      <div className="flex flex-col gap-4">
        <Wordmark as={headingLevel} />

        <Dropzone limits={limits} disabled={uploadDisabled} onFiles={ws.addFiles} />

        {ws.fileLimitReached ? (
          <Banner tone="warning">
            You&apos;ve reached the {limits.maxFiles}-file limit for this session. Remove a file to add another.
          </Banner>
        ) : ws.storageNearlyFull ? (
          <Banner tone="warning">
            Storage is nearly full: {formatBytes(ws.usedBytes)} of {formatBytes(limits.maxSessionBytes)} used. Remove a
            file to free space.
          </Banner>
        ) : null}

        {ws.uploadNotices.map((n) => (
          <Banner key={n.id} tone={n.tone} onDismiss={() => ws.dismissNotice(n.id)}>
            {n.text}
          </Banner>
        ))}

        <section aria-labelledby="files-heading" className="flex flex-col gap-3">
          <h2 id="files-heading" className="text-label text-ink-2">
            Your files ({files.length})
          </h2>
          {files.length === 0 ? (
            <p className="text-body-sm text-muted">No files uploaded yet.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {files.map((f) => (
                <FileItem
                  key={f.id}
                  file={f}
                  onRetry={(file) => void ws.retryFile(file.id)}
                  onRemove={(file) =>
                    file.status === "selected" || file.status === "uploading"
                      ? void ws.removeFile(file.id)
                      : onRequestRemove(file)
                  }
                />
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-auto flex flex-col gap-4 pt-4">
        <Banner
          tone="info"
          action={
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="rounded-sm text-label text-accent underline-offset-2 hover:underline"
            >
              How your files are handled
            </button>
          }
        >
          Files and chats are private to this browser session and are deleted when it ends.
        </Banner>
        <Button variant="secondary" fullWidth onClick={onRequestEndSession}>
          End session and delete my data
        </Button>
      </div>
    </div>
  );
}

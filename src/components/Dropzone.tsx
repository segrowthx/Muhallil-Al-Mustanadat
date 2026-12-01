"use client";

import { useRef, useState, type DragEvent } from "react";
import { Button } from "./ui/Button";
import { ACCEPT_ATTRIBUTE } from "@/lib/limits";
import { formatBytes } from "@/lib/format";
import type { SessionLimits } from "@/lib/api";

/**
 * Figma component "Dropzone" — State: Idle | DragOver | Disabled.
 * Dashed 1.5px border, radius 12, padding 24, gap 8, centred.
 */
export function Dropzone({
  limits,
  disabled,
  onFiles,
}: {
  limits: SessionLimits;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const depth = useRef(0);

  const state = disabled ? "disabled" : dragOver ? "over" : "idle";

  const onDragEnter = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    depth.current += 1;
    if (!disabled) setDragOver(true);
  };
  const onDragLeave = (e: DragEvent) => {
    e.preventDefault();
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragOver(false);
  };
  const onDragOver = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = disabled ? "none" : "copy";
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    depth.current = 0;
    setDragOver(false);
    if (disabled) return;
    onFiles(Array.from(e.dataTransfer.files));
  };

  const hint = `PDF or DOCX · up to ${formatBytes(limits.maxFileBytes)} · ${limits.maxFiles} files per session`;

  return (
    <section
      aria-labelledby="upload-heading"
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={[
        "flex flex-col items-center gap-2 rounded-lg border-[1.5px] border-dashed p-6 text-center transition-colors",
        state === "over" && "border-accent bg-accent-subtle",
        state === "idle" && "border-line-strong bg-surface",
        state === "disabled" && "border-line bg-sunken",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <h2 id="upload-heading" className={`text-h3 ${disabled ? "text-muted" : "text-ink"}`}>
        Upload Your Files
      </h2>
      <p className="text-body-sm text-ink-2">
        {state === "over" ? "Drop to add your files" : "Drag and drop a PDF or DOCX here"}
      </p>
      <Button variant="secondary" disabled={disabled} onClick={() => input.current?.click()}>
        Browse files
      </Button>
      <p className="text-caption text-muted">{hint}</p>
      <input
        ref={input}
        type="file"
        accept={ACCEPT_ATTRIBUTE}
        multiple
        hidden
        disabled={disabled}
        aria-label="Choose PDF or DOCX files"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = ""; // allow re-selecting the same file after removal
          onFiles(list);
        }}
      />
    </section>
  );
}

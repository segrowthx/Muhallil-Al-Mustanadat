"use client";

import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Button } from "./ui/Button";
import { pluralFiles } from "@/lib/format";

export interface ComposerHandle {
  focus: () => void;
  setValue: (v: string) => void;
}

/**
 * Figma component "Composer" — State: Enabled | Disabled.
 * Surface, 1px strong border, radius 12, padding 12/16, gap 12.
 * Enter sends, Shift+Enter inserts a new line (PRD 4.4).
 */
export const Composer = forwardRef<
  ComposerHandle,
  {
    readyCount: number;
    hasMessages: boolean;
    busy: boolean;
    maxChars: number;
    onSend: (text: string) => boolean;
  }
>(function Composer({ readyCount, hasMessages, busy, maxChars, onSend }, ref) {
  const [value, setValue] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const disabled = readyCount === 0;

  useImperativeHandle(ref, () => ({
    focus: () => area.current?.focus(),
    setValue: (v: string) => {
      setValue(v);
      requestAnimationFrame(() => area.current?.focus());
    },
  }));

  // Auto-grow up to ~6 lines
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 6 * 24)}px`;
  }, [value]);

  const tooLong = value.length > maxChars;
  const canSend = !disabled && !busy && value.trim().length > 0 && !tooLong;

  const submit = () => {
    if (!canSend) return;
    if (onSend(value)) setValue("");
  };

  const placeholder = disabled
    ? "Upload and finish processing a file to start asking"
    : hasMessages
      ? "Ask a follow-up question"
      : "Ask a question about your files";

  const showCount = value.length > maxChars * 0.8;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className={`flex flex-col gap-3 rounded-lg border px-4 py-3 ${
        disabled ? "border-line bg-sunken" : "border-line-strong bg-surface focus-within:border-accent"
      }`}
    >
      <label htmlFor="composer-input" className="sr-only">
        Your question
      </label>
      <textarea
        id="composer-input"
        ref={area}
        rows={1}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        aria-describedby="composer-meta"
        className="w-full resize-none bg-transparent text-body text-ink outline-none placeholder:text-muted disabled:cursor-not-allowed"
        style={{ outline: "none" }}
      />
      <div className="flex items-center justify-between gap-3">
        <p id="composer-meta" className="min-w-0 truncate text-caption text-muted" aria-live="polite">
          {tooLong ? (
            <span className="text-danger">
              {value.length - maxChars} characters over the {maxChars}-character limit
            </span>
          ) : disabled ? (
            "No ready files yet"
          ) : (
            <>
              Searching {pluralFiles(readyCount)}
              {showCount ? ` · ${value.length}/${maxChars}` : ""}
              <span className="hidden sm:inline"> · Shift+Enter for a new line</span>
            </>
          )}
        </p>
        <Button type="submit" disabled={!canSend}>
          {busy ? "Answering…" : "Send"}
        </Button>
      </div>
    </form>
  );
});

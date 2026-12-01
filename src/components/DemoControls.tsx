"use client";

import { useState, type ReactNode } from "react";
import { API_MODE } from "@/lib/api";
import { mockControls, type MockAnswerMode } from "@/lib/api/mock";

/**
 * Phase 2 review helper — only rendered when NEXT_PUBLIC_API_MODE is "mock" (the default).
 * Lets the owner trigger states that are hard to reach by hand: not-found answers,
 * network errors, failed processing, session expiry and sample files.
 * It is removed automatically in live mode; it is not an admin feature and touches nothing server-side.
 */
export function DemoControls() {
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState<MockAnswerMode>(mockControls.nextAnswer);
  const [failNext, setFailNext] = useState(false);
  const [note, setNote] = useState("");

  if (API_MODE !== "mock") return null;

  const addSamples = (names: [string, number][]) => {
    const files = names.map(([name, size]) => {
      const type = name.endsWith(".pdf")
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      return new File([new Uint8Array(size)], name, { type });
    });
    window.dispatchEvent(new CustomEvent("muhallil:demo-files", { detail: files }));
    setNote(`Added ${files.length} sample file${files.length === 1 ? "" : "s"}.`);
  };

  return (
    <div className="fixed bottom-[168px] right-3 z-30 flex flex-col items-end gap-2 lg:bottom-6 lg:left-[316px] lg:right-auto lg:items-start">
      {open ? (
        <div
          id="demo-panel"
          className="flex w-72 flex-col gap-3 rounded-lg border border-line bg-surface p-4 text-body-sm shadow-overlay"
        >
          <div className="flex flex-col gap-1">
            <p className="text-label text-ink">Demo controls</p>
            <p className="text-caption text-muted">Mock data only. Hidden when connected to the real backend.</p>
          </div>

          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-caption text-ink-2">Next answer</legend>
            {(
              [
                ["auto", "Normal cited answer"],
                ["not_found", "Not found in documents"],
                ["error", "Network or API error"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="demo-answer"
                  checked={answer === value}
                  onChange={() => {
                    mockControls.nextAnswer = value;
                    setAnswer(value);
                  }}
                  className="accent-[var(--color-accent)]"
                />
                {label}
              </label>
            ))}
          </fieldset>

          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={failNext}
              onChange={(e) => {
                mockControls.failNextProcessing = e.target.checked;
                setFailNext(e.target.checked);
              }}
              className="accent-[var(--color-accent)]"
            />
            Fail processing of the next upload
          </label>

          <div className="flex flex-col gap-2">
            <DemoButton
              onClick={() =>
                addSamples([
                  ["Lease_policy_2026.pdf", 2_400_000],
                  ["Onboarding_guide.docx", 860_000],
                ])
              }
            >
              Add 2 sample files
            </DemoButton>
            <DemoButton onClick={() => addSamples([["Scanned_receipts.pdf", 3_000_000]])}>
              Add a file that fails (scanned PDF)
            </DemoButton>
            <DemoButton onClick={() => addSamples([["Annual_report_full.pdf", 12_000_000]])}>
              Add an oversized file (12 MB)
            </DemoButton>
            <DemoButton
              onClick={() => {
                const blob = new File(["x"], "notes.xlsx", { type: "application/vnd.ms-excel" });
                window.dispatchEvent(new CustomEvent("muhallil:demo-files", { detail: [blob] }));
                setNote("Tried to add an unsupported file.");
              }}
            >
              Add an unsupported file (.xlsx)
            </DemoButton>
            <DemoButton
              onClick={() => {
                mockControls.expireSession();
                setNote("Session expired. Your next action starts a new session.");
              }}
            >
              Expire the session now
            </DemoButton>
            <DemoButton
              onClick={() => {
                setOpen(false);
                window.dispatchEvent(new Event("muhallil:replay-splash"));
              }}
            >
              Replay the intro
            </DemoButton>
          </div>
          {note ? (
            <p className="text-caption text-muted" role="status">
              {note}
            </p>
          ) : null}
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="demo-panel"
        className="rounded-full border border-line bg-surface px-3 py-1.5 text-label text-ink-2 shadow-card hover:bg-sunken"
      >
        {open ? "Close demo" : "Demo"}
      </button>
    </div>
  );
}

function DemoButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border border-line px-3 py-2 text-start text-body-sm text-ink hover:bg-sunken"
    >
      {children}
    </button>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Citation, FileRecord } from "@/lib/api";
import { useWorkspace } from "@/lib/useWorkspace";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { CloseIcon, FilesIcon } from "./ui/Icon";
import { Dialog } from "./ui/Dialog";
import { FilePanel } from "./FilePanel";
import { Composer, type ComposerHandle } from "./Composer";
import { AssistantMessage, ErrorMessage, StreamingMessage, ThinkingMessage, UserBubble } from "./ChatMessage";
import { SourcePanel } from "./SourcePanel";
import { PrivacyDialog } from "./PrivacyDialog";
import { Wordmark } from "./Wordmark";
import { DemoControls } from "./DemoControls";

const SUGGESTIONS = [
  "Summarize this document.",
  "What are the key points?",
  "Find the important dates and deadlines.",
  "Explain this topic in simple language.",
];

type Confirm = { kind: "remove"; file: FileRecord } | { kind: "end" } | { kind: "clear" } | null;

export function Workspace() {
  const ws = useWorkspace();
  const composer = useRef<ComposerHandle>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [source, setSource] = useState<Citation | null>(null);
  const [announce, setAnnounce] = useState("");

  const hasMessages = ws.messages.length > 0 || ws.pending !== null;
  const busy = ws.pending !== null && ws.pending.phase !== "error";

  /* ---------- scrolling ---------- */

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  useEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTo({ top: el.scrollHeight });
  }, [ws.messages, ws.pending]);

  // Screen-reader announcement when an answer finishes (the streamed text itself is not live).
  const lastCount = useRef(ws.messages.length);
  useEffect(() => {
    if (ws.messages.length > lastCount.current) {
      const last = ws.messages[ws.messages.length - 1];
      setAnnounce(last.kind === "not_found" ? "The answer was not found in your documents." : "Answer ready.");
    }
    lastCount.current = ws.messages.length;
  }, [ws.messages]);

  // Demo controls (mock mode) inject sample files through a window event.
  const addFilesRef = useRef(ws.addFiles);
  useEffect(() => {
    addFilesRef.current = ws.addFiles;
  }, [ws.addFiles]);
  useEffect(() => {
    const onDemo = (e: Event) => addFilesRef.current((e as CustomEvent<File[]>).detail);
    window.addEventListener("muhallil:demo-files", onDemo);
    return () => window.removeEventListener("muhallil:demo-files", onDemo);
  }, []);

  /* ---------- actions ---------- */

  const send = (text: string) => {
    stickToBottom.current = true;
    return ws.ask(text);
  };

  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    // Failures surface as a notice from useWorkspace, so the dialog closes either way.
    if (confirm.kind === "remove") {
      await ws.removeFile(confirm.file.id);
      if (source?.fileId === confirm.file.id) setSource(null);
    }
    if (confirm.kind === "clear") await ws.clearChat();
    if (confirm.kind === "end") {
      await ws.endSession();
      setSource(null);
      setDrawerOpen(false);
    }
    setConfirmBusy(false);
    setConfirm(null);
  };

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const closeSource = useCallback(() => setSource(null), []);
  const closeConfirm = useCallback(() => setConfirm(null), []);
  const closePrivacy = useCallback(() => setPrivacyOpen(false), []);

  const openFromDrawer = (fn: () => void) => () => {
    setDrawerOpen(false);
    fn();
  };

  /* ---------- derived copy ---------- */

  const stillProcessing = ws.files.filter((f) => f.status === "processing" || f.status === "uploading");
  const processingBanner =
    ws.readyFiles.length > 0 && stillProcessing.length > 0
      ? stillProcessing.length === 1
        ? `${stillProcessing[0].name} is still processing. You can ask about ${namesList(ws.readyFiles)} now.`
        : `${stillProcessing.length} files are still processing. You can ask about ${namesList(ws.readyFiles)} now.`
      : null;

  if (ws.loading) {
    return (
      <div className="flex h-dvh items-center justify-center bg-app" role="status">
        <div className="flex flex-col items-center gap-4">
          <Wordmark />
          <p className="text-body-sm text-muted">Starting your private session…</p>
        </div>
      </div>
    );
  }

  if (ws.fatal) {
    return (
      <div className="flex h-dvh items-center justify-center bg-app p-4">
        <div className="flex max-w-md flex-col gap-4">
          <Wordmark />
          <Banner tone="error">Couldn&apos;t start a session. {ws.fatal}</Banner>
          <Button onClick={() => void ws.reload()}>Try again</Button>
        </div>
      </div>
    );
  }

  const panelProps = {
    ws,
    onRequestRemove: (file: FileRecord) => setConfirm({ kind: "remove", file }),
    onRequestEndSession: () => setConfirm({ kind: "end" }),
    onOpenPrivacy: () => setPrivacyOpen(true),
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-app">
      {/* Desktop sidebar — 300px, padding 24 */}
      <aside aria-label="Your files" className="hidden w-[300px] shrink-0 overflow-y-auto bg-surface p-6 [scrollbar-width:thin] lg:block">
        <FilePanel {...panelProps} />
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        {/* Mobile / tablet top bar — 72px (S08–S11) */}
        <header className="flex h-[72px] shrink-0 items-center justify-between gap-2 bg-surface px-4 py-3 lg:hidden">
          <Wordmark compact as="h1" />
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              disabled={ws.messages.length === 0 || busy}
              onClick={() => setConfirm({ kind: "clear" })}
              className="hidden min-[400px]:inline-flex"
            >
              New chat
            </Button>
            <Button
              variant="ghost"
              onClick={() => setDrawerOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={drawerOpen}
              aria-label={`Files, ${ws.files.length} uploaded`}
            >
              <FilesIcon />
              Files · {ws.files.length}
            </Button>
          </div>
        </header>

        {/* Desktop header — 80px, padding 16/32 */}
        <header className="hidden h-20 shrink-0 items-center justify-between gap-4 bg-surface px-8 py-4 lg:flex">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-h2 text-ink">Chat</h2>
            <p className="truncate text-caption text-muted">
              Private to this browser session. Clearing cookies or switching browsers starts a new, empty session.
            </p>
          </div>
          <Button
            variant="ghost"
            disabled={ws.messages.length === 0 || busy}
            onClick={() => setConfirm({ kind: "clear" })}
          >
            New chat
          </Button>
        </header>

        {/* Message thread — 760px column, gap 24 */}
        <div
          ref={scroller}
          onScroll={onScroll}
          className="relative flex-1 overflow-y-auto px-4 py-4 sm:px-8 sm:py-8"
          aria-label="Conversation"
          role="log"
        >
          <div className="mx-auto flex w-full max-w-[760px] flex-col gap-6">
            {ws.sessionNotice ? (
              <Banner tone="warning" onDismiss={ws.dismissSessionNotice}>
                {ws.sessionNotice}
              </Banner>
            ) : null}

            {!hasMessages ? (
              ws.readyFiles.length === 0 ? (
                <EmptyState hasPendingFiles={ws.files.length > 0} onOpenFiles={() => setDrawerOpen(true)} />
              ) : (
                <Welcome onPick={(q) => send(q)} />
              )
            ) : null}

            {ws.messages.map((m) =>
              m.role === "user" ? (
                <UserBubble key={m.id} text={m.content} />
              ) : (
                <AssistantMessage key={m.id} message={m} onOpenCitation={setSource} />
              ),
            )}

            {ws.pending ? (
              <>
                <UserBubble text={ws.pending.question} />
                {ws.pending.phase === "thinking" ? <ThinkingMessage /> : null}
                {ws.pending.phase === "streaming" ? <StreamingMessage text={ws.pending.text} /> : null}
                {ws.pending.phase === "error" ? (
                  <ErrorMessage text={ws.pending.errorText ?? ""} onRetry={ws.retryQuestion} />
                ) : null}
              </>
            ) : null}
          </div>
        </div>

        {/* Composer dock — padding 24/32 desktop, 12/16 mobile on surface */}
        <div className="shrink-0 bg-surface px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:bg-transparent lg:px-8 lg:pt-6 lg:pb-6">
          <div className="mx-auto flex w-full max-w-[760px] flex-col gap-3">
            {processingBanner ? <Banner tone="info">{processingBanner}</Banner> : null}
            <Composer
              ref={composer}
              readyCount={ws.readyFiles.length}
              hasMessages={hasMessages}
              busy={busy}
              maxChars={ws.limits.maxQuestionChars}
              onSend={send}
            />
          </div>
        </div>
      </main>

      {source ? <SourcePanel citation={source} load={ws.getSourcePreview} onClose={closeSource} /> : null}

      {/* Mobile file drawer — 320px, scrim (S10) */}
      {drawerOpen ? (
        <MobileDrawer onClose={closeDrawer}>
          <FilePanel
            {...panelProps}
            headingLevel="div"
            onRequestRemove={(file) => setConfirm({ kind: "remove", file })}
            onRequestEndSession={openFromDrawer(() => setConfirm({ kind: "end" }))}
            onOpenPrivacy={openFromDrawer(() => setPrivacyOpen(true))}
          />
        </MobileDrawer>
      ) : null}

      {/* S13 · Remove file */}
      <Dialog
        open={confirm?.kind === "remove"}
        title={confirm?.kind === "remove" ? `Remove ${confirm.file.name}?` : ""}
        onClose={closeConfirm}
        busy={confirmBusy}
        actions={
          <>
            <Button variant="secondary" data-autofocus onClick={closeConfirm} disabled={confirmBusy}>
              Cancel
            </Button>
            <Button onClick={runConfirm} disabled={confirmBusy}>
              {confirmBusy ? "Removing…" : "Remove file"}
            </Button>
          </>
        }
      >
        This permanently deletes the file, its extracted text and its search index. Answers that cite it will show it
        as removed.
      </Dialog>

      {/* S14 · End session and delete my data */}
      <Dialog
        open={confirm?.kind === "end"}
        title="End session and delete my data?"
        onClose={closeConfirm}
        busy={confirmBusy}
        actions={
          <>
            <Button variant="secondary" data-autofocus onClick={closeConfirm} disabled={confirmBusy}>
              Cancel
            </Button>
            <Button onClick={runConfirm} disabled={confirmBusy}>
              {confirmBusy ? "Deleting…" : "End session"}
            </Button>
          </>
        }
      >
        This deletes all uploaded files, their indexed content and this conversation. You&apos;ll start a new, empty
        session. This can&apos;t be undone.
      </Dialog>

      {/* S15 · Clear chat (files stay) */}
      <Dialog
        open={confirm?.kind === "clear"}
        title="Clear this chat?"
        onClose={closeConfirm}
        busy={confirmBusy}
        actions={
          <>
            <Button variant="secondary" data-autofocus onClick={closeConfirm} disabled={confirmBusy}>
              Cancel
            </Button>
            <Button onClick={runConfirm} disabled={confirmBusy}>
              {confirmBusy ? "Clearing…" : "Clear chat"}
            </Button>
          </>
        }
      >
        Your messages will be removed. Your uploaded files stay available in this session.
      </Dialog>

      <PrivacyDialog open={privacyOpen} onClose={closePrivacy} />

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <DemoControls />
    </div>
  );
}

/* ---------- pieces ---------- */

function namesList(files: FileRecord[]): string {
  if (files.length === 1) return files[0].name;
  if (files.length === 2) return `${files[0].name} and ${files[1].name}`;
  return `${files.length} ready files`;
}

/** S01 / S08 — no ready files yet */
function EmptyState({ hasPendingFiles, onOpenFiles }: { hasPendingFiles: boolean; onOpenFiles: () => void }) {
  return (
    <div className="flex max-w-[525px] flex-col gap-3">
      <h3 className="text-h2 text-ink">
        {hasPendingFiles ? "Your document is getting ready" : "Upload a document to start"}
      </h3>
      <p className="hidden text-body text-ink-2 lg:block">
        {hasPendingFiles
          ? "You can ask questions as soon as a file shows Ready in the sidebar."
          : "Add a PDF or Word file from the sidebar. You can ask questions once it's ready."}
      </p>
      <p className="text-body text-ink-2 lg:hidden">
        {hasPendingFiles
          ? "You can ask questions as soon as a file shows Ready in Files."
          : "Tap Files to add a PDF or Word document. You can ask questions once it's ready."}
      </p>
      <div className="lg:hidden">
        <Button variant="secondary" onClick={onOpenFiles}>
          <FilesIcon />
          Open Files
        </Button>
      </div>
    </div>
  );
}

/** S02 — welcome + suggested prompts (examples only, PRD 4.4) */
function Welcome({ onPick }: { onPick: (q: string) => void }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-[492px] flex-col gap-3">
        <h3 className="text-h2 text-ink">Hi! I&apos;m your document assistant.</h3>
        <p className="text-body text-ink-2">Upload a PDF or Word document, then ask me anything about its content.</p>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-caption text-muted">Try asking</p>
        <ul className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <li key={s}>
              {/* Figma component "SuggestedChip": pill, 1px border, padding 8/16 */}
              <button
                type="button"
                onClick={() => onPick(s)}
                className="rounded-full border border-line bg-surface px-4 py-2 text-start text-body-sm text-ink transition-colors hover:border-accent hover:bg-accent-subtle"
              >
                {s}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function MobileDrawer({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div className="absolute inset-0 animate-fade-in bg-scrim" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Your files"
        className="absolute inset-y-0 left-0 flex w-[min(320px,88vw)] animate-slide-in flex-col overflow-y-auto bg-surface p-6 shadow-overlay"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close files"
          className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-sm text-ink-2 hover:bg-sunken"
        >
          <CloseIcon />
        </button>
        {children}
      </div>
    </div>
  );
}

import type { ReactNode } from "react";
import type { ChatMessage as Message, Citation } from "@/lib/api";
import { AnswerText } from "./AnswerText";
import { CitationCard } from "./CitationCard";

/**
 * Figma component "ChatMessage" — Role: User | AI | NotFound | Error.
 * User: accent bubble, right-aligned, max 520. AI: surface + border, max 560.
 * NotFound: sunken. Error: error/bg with a Retry action. Padding 12/16, radius 12.
 */

export function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[min(520px,85%)] rounded-lg bg-accent px-4 py-3 text-body text-on-accent [overflow-wrap:anywhere] whitespace-pre-wrap">
        <span className="sr-only">You: </span>
        {text}
      </div>
    </div>
  );
}

function AssistantShell({ tone, children }: { tone: "answer" | "not_found" | "error"; children: ReactNode }) {
  const styles = {
    answer: "border border-line bg-surface text-ink",
    not_found: "bg-sunken text-ink",
    error: "bg-danger-bg text-danger",
  }[tone];
  return (
    <div className="flex justify-start">
      <div className={`flex w-full max-w-[560px] flex-col gap-2 rounded-lg px-4 py-3 text-body ${styles}`}>
        <span className="sr-only">Assistant: </span>
        {children}
      </div>
    </div>
  );
}

export function AssistantMessage({
  message,
  onOpenCitation,
}: {
  message: Message;
  onOpenCitation: (c: Citation) => void;
}) {
  const kind = message.kind ?? "answer";
  return (
    <AssistantShell tone={kind === "not_found" ? "not_found" : "answer"}>
      <AnswerText text={message.content} />
      {message.citations && message.citations.length > 0 ? (
        <ul className="flex flex-col gap-2" aria-label="Sources">
          {message.citations.map((c, i) => (
            <li key={`${c.fileId}-${i}`}>
              <CitationCard citation={c} onOpen={onOpenCitation} />
            </li>
          ))}
        </ul>
      ) : null}
    </AssistantShell>
  );
}

export function StreamingMessage({ text }: { text: string }) {
  return (
    <AssistantShell tone="answer">
      <AnswerText text={text} />
      <span aria-hidden className="inline-block h-4 w-0.5 animate-pulse bg-accent" />
    </AssistantShell>
  );
}

/** "AI is generating an answer" (PRD 4.7). Drawn as the thinking state in the Figma cover notes. */
export function ThinkingMessage() {
  return (
    <div className="flex justify-start">
      <div className="flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3" role="status">
        <span className="flex gap-1" aria-hidden>
          {[0, 150, 300].map((d) => (
            <span key={d} className="size-1.5 animate-dot rounded-full bg-accent" style={{ animationDelay: `${d}ms` }} />
          ))}
        </span>
        <span className="text-body-sm text-ink-2">Searching your documents…</span>
      </div>
    </div>
  );
}

export function ErrorMessage({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <AssistantShell tone="error">
      <p role="alert">{text}</p>
      <button type="button" onClick={onRetry} className="w-fit rounded-sm text-label text-danger underline-offset-2 hover:underline">
        Retry
      </button>
    </AssistantShell>
  );
}

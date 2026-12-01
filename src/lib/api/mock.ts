/**
 * In-browser mock of the Phase 3 backend, so every Figma state can be demonstrated
 * without servers or AI keys. State is kept in localStorage to mimic a session that
 * survives page refreshes (test T-16) and expires after inactivity.
 *
 * Nothing here is used when NEXT_PUBLIC_API_MODE=live.
 */
import { ApiError } from "./errors";
import type {
  ChatMessage,
  Citation,
  DocumentApi,
  FileRecord,
  SendMessageHandlers,
  SendMessageInput,
  SessionSnapshot,
  SourcePreview,
  UploadHandlers,
} from "./types";
import { DEFAULT_LIMITS, kindFromFile } from "../limits";
import { uuid } from "../format";

const STORAGE_KEY = "muhallil.mock.session.v1";
const INACTIVITY_MS = 24 * 60 * 60 * 1000;

interface MockFile extends FileRecord {
  processingUntil?: number;
  attempts: number;
}

interface MockState {
  id: string;
  lastSeen: number;
  files: MockFile[];
  messages: ChatMessage[];
}

export type MockAnswerMode = "auto" | "not_found" | "error";

/** Demo controls, used by the dev-only DemoControls panel. */
export const mockControls = {
  nextAnswer: "auto" as MockAnswerMode,
  failNextProcessing: false,
  expireSession() {
    const s = read();
    if (s) write({ ...s, lastSeen: 0 });
  },
};

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });

function read(): MockState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as MockState) : null;
  } catch {
    return null;
  }
}

function write(state: MockState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable (private mode quota) — the mock still works in memory for this page */
  }
  memory = state;
}

let memory: MockState | null = null;

function fresh(): MockState {
  return { id: uuid(), lastSeen: Date.now(), files: [], messages: [] };
}

/** Returns the live session or throws SESSION_EXPIRED, like the real cookie check. */
function requireSession(): MockState {
  const s = read() ?? memory;
  if (!s || Date.now() - s.lastSeen > INACTIVITY_MS) throw new ApiError("SESSION_EXPIRED");
  s.lastSeen = Date.now();
  return settle(s);
}

/** Advance files whose simulated processing time has passed. */
function settle(s: MockState): MockState {
  const now = Date.now();
  for (const f of s.files) {
    if (f.status === "processing" && f.processingUntil && now >= f.processingUntil) {
      const shouldFail = (/scan/i.test(f.name) && f.attempts < 2) || f.errorCode === "PROCESSING_FAILED";
      if (shouldFail) {
        f.status = "failed";
        f.errorCode = "NO_EXTRACTABLE_TEXT";
        f.errorMessage = "Couldn't extract text from this file. Retry or remove it.";
      } else {
        f.status = "ready";
        delete f.errorCode;
        delete f.errorMessage;
      }
      delete f.processingUntil;
    }
  }
  write(s); // also persists the refreshed lastSeen
  return s;
}

function publicFile(f: MockFile): FileRecord {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { processingUntil, attempts, ...rest } = f;
  return { ...rest };
}

function snapshot(s: MockState, previousSessionExpired = false): SessionSnapshot {
  return {
    expiresAt: new Date(s.lastSeen + INACTIVITY_MS).toISOString(),
    limits: DEFAULT_LIMITS,
    files: s.files.map(publicFile),
    messages: s.messages,
    previousSessionExpired,
  };
}

/* ---------- canned answers ---------- */

const NOT_FOUND_TEXT =
  "I couldn't find that information in the documents you've uploaded. Try asking about another topic covered in your files.";

const OUT_OF_SCOPE = /(termination|notice period|weather|capital of|stock price|who won)/i;

const DOCX_SECTIONS = ["Payment schedule", "Leave policy", "Introduction", "Responsibilities", "Key dates"];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function cite(f: FileRecord, salt: string, excerpt: string): Citation {
  const n = hash(f.id + salt);
  return f.kind === "pdf"
    ? { fileId: f.id, fileName: f.name, kind: f.kind, page: (n % 12) + 1, excerpt }
    : { fileId: f.id, fileName: f.name, kind: f.kind, section: DOCX_SECTIONS[n % DOCX_SECTIONS.length], excerpt };
}

function compose(question: string, ready: FileRecord[]): { text: string; citations: Citation[] } {
  const q = question.toLowerCase();
  const [a, b] = ready;
  const name = a.name.replace(/\.(pdf|docx)$/i, "").replace(/[_-]+/g, " ");

  if (/summar/.test(q)) {
    const text = `Here's a short summary of ${a.name}:\n\n- It sets out the main obligations of each party and when they apply.\n- Payment is due within 30 days of the invoice date; late payments accrue interest at 1.5% per month.\n- Either party must give written notice before making changes to the agreed terms.`;
    return { text, citations: [cite(a, "sum", "Payment is due within 30 days of the invoice date. Late payments accrue interest at 1.5% per month.")] };
  }
  if (/key points|main points|highlights/.test(q)) {
    const text = `The key points in ${a.name} are:\n\n- **Scope:** what the document covers and who it applies to.\n- **Obligations:** the duties each party has to meet.\n- **Timelines:** the deadlines that trigger payments or reviews.`;
    const cites = [cite(a, "kp", "This document applies to all parties named in Schedule A.")];
    if (b) cites.push(cite(b, "kp", "Responsibilities are reviewed at the start of each quarter."));
    return { text, citations: cites };
  }
  if (/date|deadline|when/.test(q)) {
    const text = `I found these dates and deadlines:\n\n- **Within 10 days** of the invoice date: early payment earns a 2% discount.\n- **Within 30 days** of the invoice date: payment is due.\n- **Each quarter:** responsibilities are reviewed.`;
    return { text, citations: [cite(a, "dates", "Paying within 10 days of the invoice date earns a 2% discount.")] };
  }
  if (/explain|simple/.test(q)) {
    const text = `In simple terms, ${name} explains what is expected, by when, and what happens if a deadline is missed. Paying on time avoids interest; paying early earns a small discount.`;
    return { text, citations: [cite(a, "explain", "Late payments accrue interest at 1.5% per month.")] };
  }
  const text = `According to ${a.name}, payment is due within 30 days of the invoice date, and paying within 10 days earns a 2% discount.`;
  const cites = [cite(a, "default", "Payment is due within 30 days of the invoice date.")];
  if (b) cites.push(cite(b, "default", "Paying within 10 days of the invoice date earns a 2% discount."));
  return { text, citations: cites };
}

/* ---------- API ---------- */

export function createMockApi(): DocumentApi {
  return {
    async getSession() {
      await sleep(250);
      const existing = read() ?? memory;
      if (existing && Date.now() - existing.lastSeen <= INACTIVITY_MS) {
        existing.lastSeen = Date.now();
        return snapshot(settle(existing));
      }
      const s = fresh();
      write(s);
      return snapshot(s, Boolean(existing));
    },

    async listFiles() {
      await sleep(80);
      return requireSession().files.map(publicFile);
    },

    async uploadFile(file: File, handlers?: UploadHandlers) {
      const s = requireSession();
      const kind = kindFromFile(file);
      if (!kind) throw new ApiError("UNSUPPORTED_TYPE", undefined, 415);
      if (file.size > DEFAULT_LIMITS.maxFileBytes) throw new ApiError("FILE_TOO_LARGE", undefined, 413);
      if (s.files.length >= DEFAULT_LIMITS.maxFiles) throw new ApiError("FILE_LIMIT_REACHED", undefined, 409);
      const used = s.files.reduce((n, f) => n + f.size, 0);
      if (used + file.size > DEFAULT_LIMITS.maxSessionBytes) throw new ApiError("STORAGE_LIMIT_REACHED", undefined, 409);

      // Simulated transfer: speed scales with size so large files show visible progress.
      const steps = 12;
      const stepMs = Math.min(220, 60 + file.size / 80_000);
      for (let i = 1; i <= steps; i++) {
        await sleep(stepMs, handlers?.signal);
        handlers?.onProgress?.(Math.round((i / steps) * 100));
      }

      const failProcessing = mockControls.failNextProcessing;
      mockControls.failNextProcessing = false;
      const record: MockFile = {
        id: uuid(),
        name: file.name,
        size: file.size,
        kind,
        status: "processing",
        createdAt: new Date().toISOString(),
        processingUntil: Date.now() + 2500 + Math.min(4000, file.size / 2000),
        attempts: 1,
        ...(failProcessing ? { errorCode: "PROCESSING_FAILED" as const } : {}),
      };
      const latest = requireSession();
      latest.files.push(record);
      write(latest);
      return publicFile(record);
    },

    async retryFile(fileId: string) {
      await sleep(200);
      const s = requireSession();
      const f = s.files.find((x) => x.id === fileId);
      if (!f) throw new ApiError("NOT_FOUND", undefined, 404);
      f.attempts += 1;
      f.status = "processing";
      delete f.errorCode;
      delete f.errorMessage;
      f.processingUntil = Date.now() + 2500;
      write(s);
      return publicFile(f);
    },

    async removeFile(fileId: string) {
      await sleep(250);
      const s = requireSession();
      if (!s.files.some((f) => f.id === fileId)) throw new ApiError("NOT_FOUND", undefined, 404);
      s.files = s.files.filter((f) => f.id !== fileId);
      s.messages = s.messages.map((m) =>
        m.citations
          ? { ...m, citations: m.citations.map((c) => (c.fileId === fileId ? { ...c, removed: true, excerpt: undefined } : c)) }
          : m,
      );
      write(s);
    },

    async getSourcePreview(citation: Citation): Promise<SourcePreview> {
      await sleep(300);
      const s = requireSession();
      const f = s.files.find((x) => x.id === citation.fileId);
      if (!f) throw new ApiError("NOT_FOUND", undefined, 404);
      return {
        fileName: f.name,
        kind: f.kind,
        page: citation.page,
        section: citation.section,
        excerpt: citation.excerpt ?? "",
      };
    },

    async sendMessage(input: SendMessageInput, handlers?: SendMessageHandlers) {
      const s = requireSession();
      if (input.message.length > DEFAULT_LIMITS.maxQuestionChars) throw new ApiError("QUESTION_TOO_LONG", undefined, 413);
      const ready = s.files.filter((f) => f.status === "ready");
      if (ready.length === 0) throw new ApiError("NO_READY_FILES", undefined, 409);

      // Idempotency: a retried request with the same clientMsgId returns the stored answer.
      const prior = s.messages.findIndex((m) => m.clientMsgId === input.clientMsgId && m.role === "user");
      if (prior >= 0 && s.messages[prior + 1]?.role === "assistant") return s.messages[prior + 1];

      const mode = mockControls.nextAnswer;
      mockControls.nextAnswer = "auto";

      await sleep(900, handlers?.signal); // retrieval + model latency

      if (mode === "error") throw new ApiError("NETWORK", undefined, 503);

      const notFound = mode === "not_found" || OUT_OF_SCOPE.test(input.message);
      const { text, citations } = notFound
        ? { text: NOT_FOUND_TEXT, citations: [] as Citation[] }
        : compose(input.message, ready);

      // Stream word by word
      const tokens = text.split(/(\s+)/);
      for (const t of tokens) {
        await sleep(t.trim() ? 28 : 0, handlers?.signal);
        handlers?.onToken?.(t);
      }

      const now = new Date().toISOString();
      const user: ChatMessage = { id: uuid(), clientMsgId: input.clientMsgId, role: "user", content: input.message, createdAt: now };
      const answer: ChatMessage = {
        id: uuid(),
        role: "assistant",
        content: text,
        kind: notFound ? "not_found" : "answer",
        citations,
        createdAt: now,
      };
      const latest = requireSession();
      latest.messages.push(user, answer);
      write(latest);
      return answer;
    },

    async clearChat() {
      await sleep(200);
      const s = requireSession();
      s.messages = [];
      write(s);
    },

    async endSession() {
      await sleep(350);
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
      const s = fresh();
      write(s);
      return snapshot(s);
    },
  };
}

/**
 * Data contracts shared by the frontend and the Phase 3 backend.
 * See docs/API.md for the HTTP shape of each call.
 */

export type FileKind = "pdf" | "docx";

/** PRD 4.3 — the file lifecycle. "selected" exists only in the browser before upload starts. */
export type FileStatus = "selected" | "uploading" | "processing" | "ready" | "failed";

export interface FileRecord {
  id: string; // UUID, never sequential
  name: string;
  size: number; // bytes
  kind: FileKind;
  status: FileStatus;
  /** 0–100 while uploading */
  progress?: number;
  /** Stable code when status is "failed" */
  errorCode?: FileErrorCode;
  /** Human-readable reason shown under a failed file */
  errorMessage?: string;
  createdAt: string; // ISO
}

export type FileErrorCode =
  | "EMPTY_OR_UNREADABLE"
  | "PASSWORD_PROTECTED"
  | "NO_EXTRACTABLE_TEXT"
  | "UPLOAD_INTERRUPTED"
  | "PROCESSING_FAILED";

export interface Citation {
  fileId: string;
  fileName: string;
  kind: FileKind;
  /** PDF page number, only when the extractor reported one */
  page?: number;
  /** DOCX heading/section, used when no page number exists */
  section?: string;
  /** Short excerpt of the retrieved chunk, shown in the source preview */
  excerpt?: string;
  /** True when the cited file has since been removed from the session */
  removed?: boolean;
}

export type MessageRole = "user" | "assistant";

/** "answer" = grounded answer, "not_found" = honest refusal, "error" = request failed */
export type AssistantKind = "answer" | "not_found" | "error";

export interface ChatMessage {
  id: string;
  clientMsgId?: string;
  role: MessageRole;
  content: string;
  kind?: AssistantKind;
  citations?: Citation[];
  createdAt: string;
}

export interface SessionLimits {
  maxFileBytes: number;
  maxFiles: number;
  maxSessionBytes: number;
  maxQuestionChars: number;
  acceptedKinds: FileKind[];
}

export interface SessionSnapshot {
  /** ISO time the session expires if the visitor stays inactive */
  expiresAt: string;
  limits: SessionLimits;
  files: FileRecord[];
  messages: ChatMessage[];
  /** True when the previous session had expired and a fresh one was issued (S16) */
  previousSessionExpired?: boolean;
}

export interface SourcePreview {
  fileName: string;
  kind: FileKind;
  page?: number;
  section?: string;
  excerpt: string;
}

export interface SendMessageInput {
  message: string;
  clientMsgId: string;
}

export interface SendMessageHandlers {
  /** Called with each streamed text delta */
  onToken?: (delta: string) => void;
  signal?: AbortSignal;
}

export interface UploadHandlers {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

/**
 * The single seam between UI and backend. Phase 2 ships a mock implementation;
 * Phase 3 implements the same interface over HTTP (live.ts).
 */
export interface DocumentApi {
  getSession(): Promise<SessionSnapshot>;
  listFiles(): Promise<FileRecord[]>;
  uploadFile(file: File, handlers?: UploadHandlers): Promise<FileRecord>;
  retryFile(fileId: string): Promise<FileRecord>;
  removeFile(fileId: string): Promise<void>;
  getSourcePreview(citation: Citation): Promise<SourcePreview>;
  sendMessage(input: SendMessageInput, handlers?: SendMessageHandlers): Promise<ChatMessage>;
  clearChat(): Promise<void>;
  endSession(): Promise<SessionSnapshot>;
}

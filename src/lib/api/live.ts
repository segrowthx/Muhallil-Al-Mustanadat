/**
 * HTTP implementation of DocumentApi against the contract in docs/API.md.
 * Phase 3 implements those routes; this client needs no changes when it does.
 *
 * The session cookie is HttpOnly and sent automatically (same-origin). This code
 * never reads, stores or transmits a session identifier itself (PRD 6.2).
 */
import { ApiError, toApiError, type ApiErrorCode } from "./errors";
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

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as { error?: { code?: ApiErrorCode; message?: string } };
    if (body.error?.code) return new ApiError(body.error.code, body.error.message, res.status);
  } catch {
    /* non-JSON body */
  }
  if (res.status === 429) return new ApiError("RATE_LIMITED", undefined, 429);
  if (res.status === 401 || res.status === 440) return new ApiError("SESSION_EXPIRED", undefined, res.status);
  if (res.status === 404) return new ApiError("NOT_FOUND", undefined, 404);
  return new ApiError(res.status >= 500 ? "AI_UNAVAILABLE" : "UNKNOWN", undefined, res.status);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      credentials: "same-origin",
      ...init,
      headers: { Accept: "application/json", ...(init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...init?.headers },
    });
  } catch (e) {
    throw toApiError(e);
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** XHR is used for uploads because fetch() has no upload-progress events. */
function uploadWithProgress(file: File, handlers?: UploadHandlers): Promise<FileRecord> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/files");
    xhr.withCredentials = true;
    xhr.responseType = "json";
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) handlers?.onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve((xhr.response as { file: FileRecord }).file);
        return;
      }
      const body = xhr.response as { error?: { code?: ApiErrorCode; message?: string } } | null;
      reject(
        body?.error?.code
          ? new ApiError(body.error.code, body.error.message, xhr.status)
          : new ApiError(xhr.status === 429 ? "RATE_LIMITED" : "UNKNOWN", undefined, xhr.status),
      );
    };
    xhr.onerror = () => reject(new ApiError("NETWORK"));
    xhr.onabort = () => reject(new ApiError("NETWORK", "Upload was cancelled."));
    handlers?.signal?.addEventListener("abort", () => xhr.abort());

    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

/**
 * Reads the chat stream. The server sends Server-Sent Events:
 *   event: token   data: {"delta":"..."}
 *   event: done    data: {"message": ChatMessage}
 *   event: error   data: {"code":"...","message":"..."}
 */
async function readChatStream(res: Response, handlers?: SendMessageHandlers): Promise<ChatMessage> {
  if (!res.body) throw new ApiError("AI_UNAVAILABLE");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const raw = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      let event = "message";
      let data = "";
      for (const line of raw.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (!data) continue;
      const payload = JSON.parse(data);
      if (event === "token") handlers?.onToken?.(payload.delta as string);
      else if (event === "done") return payload.message as ChatMessage;
      else if (event === "error") throw new ApiError(payload.code as ApiErrorCode, payload.message);
    }
  }
  throw new ApiError("NETWORK");
}

export function createLiveApi(): DocumentApi {
  return {
    getSession: () => request<SessionSnapshot>("/api/session"),

    listFiles: async () => (await request<{ files: FileRecord[] }>("/api/files")).files,

    uploadFile: (file, handlers) => uploadWithProgress(file, handlers),

    retryFile: async (fileId) =>
      (await request<{ file: FileRecord }>(`/api/files/${encodeURIComponent(fileId)}/retry`, { method: "POST" })).file,

    removeFile: (fileId) => request<void>(`/api/files/${encodeURIComponent(fileId)}`, { method: "DELETE" }),

    getSourcePreview: (c: Citation) => {
      const ref = typeof c.page === "number" ? `page=${c.page}` : c.section ? `section=${encodeURIComponent(c.section)}` : "";
      return request<SourcePreview>(`/api/files/${encodeURIComponent(c.fileId)}/preview${ref ? `?${ref}` : ""}`);
    },

    async sendMessage(input: SendMessageInput, handlers?: SendMessageHandlers) {
      let res: Response;
      try {
        res = await fetch("/api/chat", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          body: JSON.stringify(input),
          signal: handlers?.signal,
        });
      } catch (e) {
        throw toApiError(e);
      }
      if (!res.ok) throw await parseError(res);
      try {
        return await readChatStream(res, handlers);
      } catch (e) {
        throw toApiError(e);
      }
    },

    clearChat: () => request<void>("/api/messages", { method: "DELETE" }),

    endSession: () => request<SessionSnapshot>("/api/session", { method: "DELETE" }),
  };
}

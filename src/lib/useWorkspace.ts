"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  defaultMessage,
  getApi,
  toApiError,
  type ApiError,
  type ChatMessage,
  type Citation,
  type FileRecord,
  type SessionLimits,
} from "./api";
import { DEFAULT_LIMITS, kindFromFile, STORAGE_WARNING_RATIO } from "./limits";
import { formatBytes, uuid } from "./format";
import { validateSelection } from "./validation";

export type NoticeTone = "info" | "warning" | "error";

export interface Notice {
  id: string;
  tone: NoticeTone;
  text: string;
}

export interface PendingAnswer {
  clientMsgId: string;
  question: string;
  text: string;
  phase: "thinking" | "streaming" | "error";
  errorText?: string;
}

/** Codes that mean "this file was refused" rather than "the transfer broke". */
const REJECTION_CODES = new Set([
  "UNSUPPORTED_TYPE",
  "FILE_TOO_LARGE",
  "EMPTY_FILE",
  "DUPLICATE",
  "FILE_LIMIT_REACHED",
  "STORAGE_LIMIT_REACHED",
  "RATE_LIMITED",
]);

const POLL_MS = 1500;

export function useWorkspace() {
  const api = useMemo(() => getApi(), []);

  const [loading, setLoading] = useState(true);
  const [limits, setLimits] = useState<SessionLimits>(DEFAULT_LIMITS);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<PendingAnswer | null>(null);
  const [uploadNotices, setUploadNotices] = useState<Notice[]>([]);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);

  /** Browser File objects for uploads that can be retried locally (interrupted transfers). */
  const localFiles = useRef(new Map<string, File>());
  const abortRefs = useRef(new Map<string, AbortController>());
  const chatAbort = useRef<AbortController | null>(null);

  /* ---------- session ---------- */

  const applySnapshot = useCallback(
    (snap: Awaited<ReturnType<typeof api.getSession>>, expiredNotice: boolean) => {
      setLimits(snap.limits);
      setFiles(snap.files);
      setMessages(snap.messages);
      setPending(null);
      setUploadNotices([]);
      localFiles.current.clear();
      setSessionNotice(
        expiredNotice || snap.previousSessionExpired
          ? "This session has ended. You're in a new, empty workspace. Previous files and chats can't be recovered."
          : null,
      );
    },
    [api],
  );

  const loadSession = useCallback(
    async (expiredNotice = false) => {
      try {
        const snap = await api.getSession();
        applySnapshot(snap, expiredNotice);
        setFatal(null);
      } catch (e) {
        setFatal(toApiError(e).message);
      } finally {
        setLoading(false);
      }
    },
    [api, applySnapshot],
  );

  useEffect(() => {
    // Initial session bootstrap: a server/mock round-trip that then populates state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSession();
  }, [loadSession]);

  /** Every failed call goes through here so an expired session always resets cleanly (PRD 7.3). */
  const handleError = useCallback(
    (e: unknown): ApiError => {
      const err = toApiError(e);
      if (err.code === "SESSION_EXPIRED") {
        abortRefs.current.forEach((c) => c.abort());
        chatAbort.current?.abort();
        void loadSession(true);
      }
      return err;
    },
    [loadSession],
  );

  /* ---------- notices ---------- */

  const pushNotice = useCallback((tone: NoticeTone, text: string) => {
    setUploadNotices((list) => {
      if (list.some((n) => n.text === text)) return list;
      return [...list.slice(-2), { id: uuid(), tone, text }];
    });
  }, []);

  const dismissNotice = useCallback((id: string) => {
    setUploadNotices((list) => list.filter((n) => n.id !== id));
  }, []);

  /* ---------- files ---------- */

  const patchFile = useCallback((id: string, patch: Partial<FileRecord> | ((f: FileRecord) => FileRecord)) => {
    setFiles((list) => list.map((f) => (f.id === id ? (typeof patch === "function" ? patch(f) : { ...f, ...patch }) : f)));
  }, []);

  const startUpload = useCallback(
    async (tempId: string, file: File) => {
      const ctrl = new AbortController();
      abortRefs.current.set(tempId, ctrl);
      patchFile(tempId, { status: "uploading", progress: 0, errorCode: undefined, errorMessage: undefined });
      try {
        const record = await api.uploadFile(file, {
          signal: ctrl.signal,
          onProgress: (p) => patchFile(tempId, { progress: p }),
        });
        localFiles.current.delete(tempId);
        setFiles((list) => list.map((f) => (f.id === tempId ? record : f)));
      } catch (e) {
        const err = handleError(e);
        if (err.code === "SESSION_EXPIRED") return;
        if (REJECTION_CODES.has(err.code)) {
          localFiles.current.delete(tempId);
          setFiles((list) => list.filter((f) => f.id !== tempId));
          pushNotice(err.code === "FILE_LIMIT_REACHED" || err.code === "RATE_LIMITED" ? "warning" : "error", err.message);
        } else {
          patchFile(tempId, {
            status: "failed",
            progress: undefined,
            errorCode: "UPLOAD_INTERRUPTED",
            errorMessage: "Upload was interrupted. Retry or remove it.",
          });
        }
      } finally {
        abortRefs.current.delete(tempId);
      }
    },
    [api, handleError, patchFile, pushNotice],
  );

  const addFiles = useCallback(
    (incoming: File[]) => {
      if (incoming.length === 0) return;
      const { accepted, rejected } = validateSelection(incoming, files, limits);
      for (const r of rejected) {
        const prefix = incoming.length > 1 ? `${r.fileName}: ` : "";
        const tone: NoticeTone = r.code === "FILE_LIMIT_REACHED" ? "warning" : "error";
        const text =
          r.code === "FILE_TOO_LARGE"
            ? `This file is larger than ${formatBytes(limits.maxFileBytes)}. Choose a smaller file.`
            : r.code === "FILE_LIMIT_REACHED"
              ? `You've reached the ${limits.maxFiles}-file limit for this session. Remove a file to add another.`
              : defaultMessage(r.code);
        pushNotice(tone, r.code === "FILE_LIMIT_REACHED" ? text : prefix + text);
      }
      if (accepted.length === 0) return;

      // "Selected" state (S05) is shown while each upload is queued, then the upload starts.
      const queued = accepted.map((file) => {
        const id = `local-${uuid()}`;
        localFiles.current.set(id, file);
        const record: FileRecord = {
          id,
          name: file.name,
          size: file.size,
          kind: kindFromFile(file) ?? "pdf",
          status: "selected",
          createdAt: new Date().toISOString(),
        };
        return { record, file };
      });
      setFiles((list) => [...list, ...queued.map((q) => q.record)]);
      queued.forEach(({ record, file }, i) => {
        setTimeout(() => void startUpload(record.id, file), 350 + i * 150);
      });
    },
    [files, limits, pushNotice, startUpload],
  );

  const retryFile = useCallback(
    async (id: string) => {
      const local = localFiles.current.get(id);
      if (local) {
        void startUpload(id, local);
        return;
      }
      patchFile(id, { status: "processing", errorCode: undefined, errorMessage: undefined });
      try {
        const record = await api.retryFile(id);
        patchFile(id, record);
      } catch (e) {
        const err = handleError(e);
        if (err.code !== "SESSION_EXPIRED")
          patchFile(id, { status: "failed", errorMessage: `${err.message}` });
      }
    },
    [api, handleError, patchFile, startUpload],
  );

  const removeFile = useCallback(
    async (id: string) => {
      const markRemoved = () => {
        setFiles((list) => list.filter((f) => f.id !== id));
        setMessages((list) =>
          list.map((m) =>
            m.citations?.some((c) => c.fileId === id)
              ? { ...m, citations: m.citations.map((c) => (c.fileId === id ? { ...c, removed: true, excerpt: undefined } : c)) }
              : m,
          ),
        );
      };
      if (id.startsWith("local-")) {
        abortRefs.current.get(id)?.abort();
        localFiles.current.delete(id);
        markRemoved();
        return true;
      }
      try {
        await api.removeFile(id);
        markRemoved();
        return true;
      } catch (e) {
        const err = handleError(e);
        if (err.code === "NOT_FOUND") {
          markRemoved();
          return true;
        }
        if (err.code !== "SESSION_EXPIRED") pushNotice("error", `Couldn't remove the file. ${err.message}`);
        return false;
      }
    },
    [api, handleError, pushNotice],
  );

  // Poll file statuses while anything is processing on the server.
  const hasProcessing = files.some((f) => f.status === "processing");
  useEffect(() => {
    if (!hasProcessing) return;
    const timer = setInterval(async () => {
      try {
        const server = await api.listFiles();
        setFiles((list) => {
          const byId = new Map(server.map((f) => [f.id, f]));
          // Keep local-only entries (selected/uploading); refresh server-backed ones.
          return list
            .filter((f) => f.id.startsWith("local-") || byId.has(f.id))
            .map((f) => byId.get(f.id) ?? f);
        });
      } catch (e) {
        handleError(e);
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [api, handleError, hasProcessing]);

  /* ---------- chat ---------- */

  const runQuestion = useCallback(
    async (question: string, clientMsgId: string) => {
      const ctrl = new AbortController();
      chatAbort.current = ctrl;
      setPending({ clientMsgId, question, text: "", phase: "thinking" });
      try {
        const answer = await api.sendMessage(
          { message: question, clientMsgId },
          {
            signal: ctrl.signal,
            onToken: (delta) =>
              setPending((p) => (p && p.clientMsgId === clientMsgId ? { ...p, phase: "streaming", text: p.text + delta } : p)),
          },
        );
        const user: ChatMessage = {
          id: `u-${clientMsgId}`,
          clientMsgId,
          role: "user",
          content: question,
          createdAt: new Date().toISOString(),
        };
        setMessages((list) => [...list, user, answer]);
        setPending(null);
      } catch (e) {
        const err = handleError(e);
        if (err.code === "SESSION_EXPIRED") return;
        setPending({ clientMsgId, question, text: "", phase: "error", errorText: err.message });
      } finally {
        if (chatAbort.current === ctrl) chatAbort.current = null;
      }
    },
    [api, handleError],
  );

  const ask = useCallback(
    (question: string) => {
      const q = question.trim();
      if (!q || (pending && pending.phase !== "error")) return false;
      void runQuestion(q, uuid());
      return true;
    },
    [pending, runQuestion],
  );

  const retryQuestion = useCallback(() => {
    if (pending?.phase === "error") void runQuestion(pending.question, pending.clientMsgId);
  }, [pending, runQuestion]);

  const clearChat = useCallback(async () => {
    chatAbort.current?.abort();
    try {
      await api.clearChat();
      setMessages([]);
      setPending(null);
      return true;
    } catch (e) {
      const err = handleError(e);
      if (err.code !== "SESSION_EXPIRED") pushNotice("error", `Couldn't clear the chat. ${err.message}`);
      return false;
    }
  }, [api, handleError, pushNotice]);

  const endSession = useCallback(async () => {
    abortRefs.current.forEach((c) => c.abort());
    chatAbort.current?.abort();
    try {
      const snap = await api.endSession();
      applySnapshot(snap, false);
      return true;
    } catch (e) {
      const err = handleError(e);
      if (err.code !== "SESSION_EXPIRED") pushNotice("error", `Couldn't end the session. ${err.message}`);
      return false;
    }
  }, [api, applySnapshot, handleError, pushNotice]);

  const getSourcePreview = useCallback(
    async (c: Citation) => {
      try {
        return await api.getSourcePreview(c);
      } catch (e) {
        throw handleError(e);
      }
    },
    [api, handleError],
  );

  /* ---------- derived ---------- */

  const readyFiles = files.filter((f) => f.status === "ready");
  const processingFiles = files.filter((f) => f.status === "processing" || f.status === "uploading" || f.status === "selected");
  const usedBytes = files.reduce((n, f) => n + f.size, 0);
  const fileLimitReached = files.length >= limits.maxFiles;
  const storageNearlyFull = usedBytes >= limits.maxSessionBytes * STORAGE_WARNING_RATIO;

  return {
    loading,
    fatal,
    limits,
    files,
    readyFiles,
    processingFiles,
    usedBytes,
    fileLimitReached,
    storageNearlyFull,
    messages,
    pending,
    uploadNotices,
    sessionNotice,
    dismissSessionNotice: () => setSessionNotice(null),
    dismissNotice,
    addFiles,
    retryFile,
    removeFile,
    ask,
    retryQuestion,
    clearChat,
    endSession,
    getSourcePreview,
    reload: () => loadSession(),
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;

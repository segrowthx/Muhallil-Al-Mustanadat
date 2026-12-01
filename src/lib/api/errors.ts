/** Stable error codes returned by every API route as { error: { code, message } }. */
export type ApiErrorCode =
  | "UNSUPPORTED_TYPE"
  | "FILE_TOO_LARGE"
  | "EMPTY_FILE"
  | "DUPLICATE"
  | "FILE_LIMIT_REACHED"
  | "STORAGE_LIMIT_REACHED"
  | "QUESTION_TOO_LONG"
  | "NO_READY_FILES"
  | "RATE_LIMITED"
  | "SESSION_EXPIRED"
  | "NOT_FOUND"
  | "AI_UNAVAILABLE"
  | "NETWORK"
  | "UNKNOWN";

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status?: number;

  constructor(code: ApiErrorCode, message?: string, status?: number) {
    super(message ?? defaultMessage(code));
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

export function toApiError(e: unknown): ApiError {
  if (isApiError(e)) return e;
  if (e instanceof DOMException && e.name === "AbortError") return new ApiError("NETWORK", "Request was cancelled.");
  if (e instanceof TypeError) return new ApiError("NETWORK");
  return new ApiError("UNKNOWN");
}

/** User-facing copy. Wording follows the Figma screens S07, S17 and S18. */
export function defaultMessage(code: ApiErrorCode): string {
  switch (code) {
    case "UNSUPPORTED_TYPE":
      return "Unsupported file type. Upload a PDF or DOCX file.";
    case "FILE_TOO_LARGE":
      return "This file is larger than 10 MB. Choose a smaller file.";
    case "EMPTY_FILE":
      return "This file is empty. Choose a file with content.";
    case "DUPLICATE":
      return "This file is already in your session.";
    case "FILE_LIMIT_REACHED":
      return "You've reached the 5-file limit for this session. Remove a file to add another.";
    case "STORAGE_LIMIT_REACHED":
      return "There isn't enough storage left in this session. Remove a file to free space.";
    case "QUESTION_TOO_LONG":
      return "Your question is too long. Shorten it and try again.";
    case "NO_READY_FILES":
      return "Upload a document and wait until it's ready before asking a question.";
    case "RATE_LIMITED":
      return "You're sending requests too quickly. Wait a moment, then try again.";
    case "SESSION_EXPIRED":
      return "This session has ended. You're in a new, empty workspace. Previous files and chats can't be recovered.";
    case "NOT_FOUND":
      return "That item no longer exists in this session.";
    case "AI_UNAVAILABLE":
      return "The assistant is unavailable right now. Try again in a moment.";
    case "NETWORK":
      return "Couldn't get an answer just now. Check your connection, then try again.";
    default:
      return "Something went wrong. Try again.";
  }
}

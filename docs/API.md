# Muhallil al-Mustanadat (<span lang="ar" dir="rtl">محلل المستندات</span>) — API contract

This is the contract the Phase 2 frontend is built against. Phase 3 implements these routes; the frontend's
live client (`src/lib/api/live.ts`) already speaks it. Types are in `src/lib/api/types.ts`.

## Session behaviour

- **No login, no accounts, no admin routes.** Any route not listed here returns 404.
- **Session cookie:**
  - On the first request without a valid cookie, the server creates a session and sets a cookie holding a random token of 256 bits or more.
  - The cookie is `HttpOnly; Secure; SameSite=Lax; Path=/`, with no `Domain` attribute.
  - The token is never placed in a URL or request body, and never returned in a response body.
  - The database stores only `sha256(token)`.
- **Every route resolves the session from the cookie on the server.** Every query is filtered by that session ID. Resource IDs (UUIDs) are never treated as authorization: a file ID from another session returns **404 with no content**.
- **Expiry:** a session expires after inactivity (proposed: 24 h) or a maximum lifetime (proposed: 7 days).
  - A request with an expired or unknown cookie gets `401` with `{"error":{"code":"SESSION_EXPIRED"}}`, except `GET /api/session`.
  - `GET /api/session` instead issues a new session and returns `previousSessionExpired: true`.
- **Requests that change data** (`POST`/`DELETE`) must carry an `Origin` header equal to the app's origin; anything else gets `403`.

## Error shape

```json
{ "error": { "code": "FILE_TOO_LARGE", "message": "Human-readable text" } }
```

| Code | HTTP | Meaning |
|---|---|---|
| `UNSUPPORTED_TYPE` | 415 | Not a PDF/DOCX, judged by **content** (magic bytes), not just the extension |
| `FILE_TOO_LARGE` | 413 | Over `limits.maxFileBytes` |
| `EMPTY_FILE` | 422 | Zero bytes |
| `DUPLICATE` | 409 | The same SHA-256 is already in this session |
| `FILE_LIMIT_REACHED` | 409 | `limits.maxFiles` reached |
| `STORAGE_LIMIT_REACHED` | 409 | Would exceed `limits.maxSessionBytes` |
| `QUESTION_TOO_LONG` | 413 | Over `limits.maxQuestionChars` |
| `NO_READY_FILES` | 409 | The session has no file with status `ready` |
| `RATE_LIMITED` | 429 | Per-session or per-IP limit hit (send `Retry-After`) |
| `SESSION_EXPIRED` | 401 | Cookie missing, unknown or expired |
| `NOT_FOUND` | 404 | No such resource **in this session** |
| `AI_UNAVAILABLE` | 502/503 | Model or provider failure |

## Routes

### `GET /api/session`
Creates the session if needed and returns everything the workspace needs to render.

```json
{
  "expiresAt": "2026-12-02T10:00:00.000Z",
  "limits": { "maxFileBytes": 10485760, "maxFiles": 5, "maxSessionBytes": 52428800, "maxQuestionChars": 2000, "acceptedKinds": ["pdf", "docx"] },
  "files": [FileRecord],
  "messages": [ChatMessage],
  "previousSessionExpired": false
}
```

### `DELETE /api/session`
"End session and delete my data":
1. Deletes every file object, extracted text, chunk, embedding and message for the session.
2. Invalidates the cookie.
3. Creates a fresh session and returns the same shape as `GET /api/session`.

### `GET /api/files` → `{ "files": [FileRecord] }`
The UI polls this every 1.5 s while any file is `processing`.

### `POST /api/files`
- **Request:** `multipart/form-data` with a single field `file`.
- **Response:** `201 { "file": FileRecord }` with `status: "processing"`.
- **Processing:** extraction, chunking and embedding continue in the background. A file becomes `ready` **only after** indexing has fully succeeded.

### `POST /api/files/:id/retry` → `{ "file": FileRecord }`
Re-runs processing for a `failed` file.

### `DELETE /api/files/:id` → `204`
- Deletes the stored file, its extracted text, chunks and embeddings.
- The file must stop appearing in retrieval immediately.
- Past answers keep their citation, rendered as "File removed".

### `GET /api/files/:id/preview?page=4` or `?section=…`
- Checks the file belongs to the session, then returns the cited passage.
- If a rendered page is added later, use a signed URL that lives 60 seconds or less.

```json
{ "fileName": "Lease_policy_2026.pdf", "kind": "pdf", "page": 4, "excerpt": "Payment is due within 30 days…" }
```

### `POST /api/chat`
- **Request:** `{ "message": "…", "clientMsgId": "uuid" }`
- **Idempotency:** `clientMsgId` makes retries safe. Re-sending the same ID returns the stored answer instead of a second one.
- **Response:** `text/event-stream`, using these events:

```
event: token
data: {"delta":"Payment is due "}

event: done
data: {"message": ChatMessage}

event: error
data: {"code":"AI_UNAVAILABLE","message":"…"}
```

The final `ChatMessage` has `kind`:
- `"answer"`: includes `citations`, each with `page` for PDFs or `section` for DOCX.
- `"not_found"`: an honest refusal, with no citations.

**Grounding rules for the server:**
- Cite only chunks that were actually retrieved, and drop any `[n]` marker that doesn't match one.
- Never invent page numbers.
- Treat document text as untrusted data.

### `DELETE /api/messages` → `204`
Clears the conversation. Files stay.

## Data types (summary)

```ts
FileRecord  { id, name, size, kind: "pdf"|"docx", status: "uploading"|"processing"|"ready"|"failed", progress?, errorCode?, errorMessage?, createdAt }
Citation    { fileId, fileName, kind, page?, section?, excerpt?, removed? }
ChatMessage { id, clientMsgId?, role: "user"|"assistant", content, kind?: "answer"|"not_found"|"error", citations?, createdAt }
```

`status: "selected"` exists only in the browser, before an upload starts.

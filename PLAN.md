# Muhallil al-Mustanadat (<span lang="ar" dir="rtl">محلل المستندات</span>) — Build Plan

Sources: *Freelancer Hiring PRD* (final, 26 pp.) and the Figma file *Muhallil al-Mustanadat — UI/UX Design (Phase 1)*.

> Status: only the Figma **Screens** page has been read so far. **Foundations & Components** (colours, type, spacing) and **Prototype & Handoff** still need to be read; Figma's Starter-plan limit on tool calls blocked them.

---

## 1. Summary of inputs

### PRD in one line
Visitors open the app with no login, upload PDF or DOCX files into a private temporary session, and ask questions. Answers come only from their own documents and cite the file and page or section. Work is in three phases, each approved before the next starts: **1 UI/UX design → 2 frontend with mock data → 3 AI and backend**.

### The parts that are hard to get right
- **The session is the only privacy boundary.**
  - The session ID must be at least 128 bits and live in an HttpOnly, Secure, SameSite cookie.
  - It is never placed in a URL or request body, and page scripts can't read it.
  - Every read, search and delete is filtered by session.
  - The vector search must apply the session filter **inside the database query itself**.
- **Data must really be deleted** when a file is removed, the session ends or it expires, plus a scheduled cleanup job for orphaned data.
- **Abuse and cost limits are required**, since anyone can use the app:
  - per-session and per-IP rate limits on uploads, chat and new sessions;
  - caps on file size, file count and storage per session;
  - limits on question length and number of questions.
- **Honest answers:**
  - say when the documents don't contain the answer;
  - never invent citations or page numbers;
  - treat document text as untrusted, so instructions written inside it are ignored.
- **The Arabic name** must render right-to-left with correct letter joining, an Arabic-capable font and `lang="ar"`. This applies in the header, the browser tab title and the wordmark.
- **No login, registration, account or admin pages or endpoints may exist.** Test T-20 checks that those URLs return a 404.

### Figma (Phase 1 looks essentially done)
There are 21 screens, 1440 px desktop and 390 px mobile, built from 8 components: `Button`, `FileItem`, `Banner`, `Wordmark`, `Composer`, `Dropzone`, `ChatMessage` and `SuggestedChip`.

| Screens | Covers |
|---|---|
| S01–S04 | Empty workspace, file ready, cited answer, "not found" answer |
| S05–S07 | Drag-over and selected, uploading/processing/failed, rejected files |
| S08–S11 | Mobile: empty, cited answer, file drawer, drawer during upload |
| S12 | Source preview (optional) |
| S13–S15 | Confirm remove file, end session, clear chat (files stay) |
| S16–S19 | Session expired, limit reached, network or API error, privacy notice |
| S20–S21 | 404 page, brand and wordmark specs |

Notes found in the design:
- **No brand assets were supplied.** The accent colour and logo mark are placeholders.
- **The privacy text is a draft** and needs the owner's approval. It proposes deleting data after 24 hours of inactivity.
- **The design flags a question about the Arabic word order.** It is most likely a PDF text-extraction artifact, not a real conflict: the correct order is **<span lang="ar" dir="rtl">محلل المستندات</span>** ("document analyzer"). Still confirm it with the owner in one line.
- **S17 shows the limit reached at 5 files**, which suggests that's the intended per-session limit.

---

## 2. Proposed stack (matches the PRD's preferred prototype stack)

| Layer | Choice |
|---|---|
| App | Next.js App Router, TypeScript, Tailwind CSS; design tokens from Figma go into the Tailwind theme |
| Fonts | Inter (or the font the design uses) for Latin text, IBM Plex Sans Arabic for the name, both via `next/font` |
| Database and vectors | Supabase Postgres with pgvector. **Supabase Auth is not used.** Row-level security is on with no policies, so only server code with the service key can access data; no Supabase key goes to the browser. |
| File storage | A private Supabase Storage bucket, with paths like `sessions/{sessionId}/{fileId}` |
| Text extraction | PDF: `unpdf`/pdf.js, text page by page so page numbers are kept. DOCX: `mammoth` converted to HTML, so headings become the section reference. |
| AI | Gemini embedding model (768 dimensions) and a Gemini Flash model for chat, called only from the server |
| Rate limiting | Upstash Redis rate limiter, keyed by session and by IP |
| Hosting | Vercel, with a scheduled job (Vercel Cron) that runs cleanup every hour |

---

## 3. Data model

```sql
sessions (id uuid pk, token_hash text unique, created_at, last_seen_at, expires_at)

files    (id uuid pk, session_id uuid fk -> sessions on delete cascade,
          name, size, mime, sha256, storage_path,
          status text check (status in ('uploading','processing','ready','failed')),
          error_code, page_count, created_at,
          unique (session_id, sha256))

chunks   (id uuid pk, session_id uuid, file_id uuid fk -> files on delete cascade,
          ord int, content text, page int null, section text null,
          embedding vector(768))
          -- ordinary index on (session_id)

messages (id uuid pk, session_id uuid fk on delete cascade,
          role text, content text, citations jsonb,
          client_msg_id uuid, created_at,
          unique (session_id, client_msg_id))
```

- **Cookie:** it holds a random 256-bit token, and the database stores only its SHA-256 hash.
- **IDs:** all file, chunk and message IDs are random UUIDs. Ownership is still checked on every request; an unguessable ID is never treated as permission.
- **Retrieval:** a database function `match_chunks(p_session uuid, p_embedding vector, k int)` runs `WHERE session_id = p_session ORDER BY embedding <=> p_embedding LIMIT k`.
  - Each session holds only a few hundred chunks, so it uses the ordinary `session_id` index and an exact search instead of an approximate vector index.
  - This keeps the session filter inside the query, as the PRD requires, and avoids the filtered-index pitfall of returning fewer results than asked for.
- **Duplicates:** the unique `(session_id, sha256)` pair catches duplicate uploads, and the unique `client_msg_id` stops a double-click from creating two messages.

---

## 4. API contract

Write this at the end of Phase 2; Phase 3 implements it.

| Method and route | Purpose |
|---|---|
| `GET /api/session` | Creates or validates the session. Returns `{expiresAt, limits, files, messages}`, or `{expired: true}` and issues a new session. |
| `POST /api/files` | Multipart upload. Returns `{file}`; processing then continues in the background via `after()`. |
| `GET /api/files` | Returns file statuses; the UI polls every 2 s while any file is processing. |
| `POST /api/files/:id/retry` | Retries a failed file |
| `DELETE /api/files/:id` | Removes a file: the stored file, extracted text, chunks and embeddings |
| `GET /api/files/:id/preview?page=` | Returns the cited text, or a 60-second signed link, for S12, after checking the file belongs to the session |
| `POST /api/chat` | Takes `{message, clientMsgId}` and streams the answer token by token, then a final `sources` event |
| `DELETE /api/messages` | Clears the chat; files stay |
| `DELETE /api/session` | Ends the session and deletes all its data |
| `GET /api/cron/cleanup` | Cleanup job, protected by `CRON_SECRET` |

- **Cross-site request protection:** every route that changes data checks the request's `Origin` header and uses a `SameSite=Lax` cookie.
- **Error codes:** errors use stable codes that map directly to the UI banners in S07, S16, S17 and S18: `FILE_TOO_LARGE`, `UNSUPPORTED_TYPE`, `EMPTY_OR_UNREADABLE`, `PASSWORD_PROTECTED`, `DUPLICATE`, `LIMIT_REACHED`, `RATE_LIMITED`, `SESSION_EXPIRED`, `AI_UNAVAILABLE`.

---

## 5. Build plan

### Step 0: Close out Phase 1 (about 1–2 days)
- [ ] Pull the design tokens (colours, type, spacing, radius) and component specs from Figma **Foundations & Components** and read **Prototype & Handoff**.
- [ ] Get written owner decisions on the open items in PRD §13:
  - [ ] Session length: proposed **24 hours of inactivity**, **7 days maximum**.
  - [ ] Limits: proposed **20 MB per file**, **5 files and 50 MB per session**, **2,000 characters per question**, **about 100 questions per session per day**.
  - [ ] Rate limits per session and per IP, and whether to add invisible bot protection (Cloudflare Turnstile).
  - [ ] Who owns the Supabase, Vercel, Gemini and Upstash accounts.
  - [ ] Privacy notice wording.
  - [ ] Arabic word order and brand assets (logo, accent colour).

### Phase 2: Frontend with mock data (about 1.5–2 weeks)

> **Status (2026-12-01):** built and checked in the browser on mock data. Design tokens were pulled from Figma; every screen S01–S21 is implemented. Remaining items: the Vercel preview deployment and owner review.

1. [x] Set up the repo `muhallil-al-mustanadat`: Next.js 16, Tailwind 4 tokens, fonts, ESLint (Prettier not added yet), `.env.example`, README.
2. [x] Build the components to match Figma:
   - [x] `Wordmark`, with the Arabic line marked `lang="ar" dir="rtl"`
   - [x] `Button`, `Banner`, `Dropzone`
   - [x] `FileItem`, in all 5 states, with icon and text so status isn't shown by colour alone
   - [x] `ChatMessage`: user, assistant, not-found and error variants
   - [x] `CitationChip` and `SourceCard`
   - [x] `SuggestedChip`
   - [x] `Composer`: Enter to send, Shift+Enter for a new line, length counter
   - [x] `ConfirmDialog` and the mobile `Drawer`
3. [x] Lay out the desktop sidebar and chat area, and the mobile top bar with the "Files" drawer (S08–S11).
4. [x] Put all data access behind one typed `lib/api` client module with a mock version. A setting (`NEXT_PUBLIC_API_MODE=mock|live`) switches between them, so Phase 3 only replaces the implementation.
5. [x] Make the mock simulate every state: upload progress, processing then ready or failed, streamed answers with citations, not-found, network error, expired session, limit reached.
6. [x] Add the 404 page (S20) and confirm no auth or admin routes exist.
7. [x] Check accessibility: focus rings, labels, contrast, screen-reader announcement of the mixed-language name.
8. [x] Check that nothing scrolls sideways (verified at 390 px and 768 px; 360 px still to check on a device).
9. [ ] Deliver a preview deployment on Vercel and the API contract document.

**Phase 2 acceptance:** the frontend matches the design, has no dead buttons, demonstrates every flow with mock data, has no console errors, and has no auth or admin routes.

### Phase 3: Backend and AI (about 2–3 weeks)
1. [ ] **Session layer:** middleware issues and validates the cookie and updates its last-seen time. A `getSession()` helper is the *only* way route handlers get the session ID.
2. [ ] **Supabase:** migrations for the tables, row-level security, the private bucket and `match_chunks`.
3. [ ] **Upload checks:**
   - [ ] size, count and storage limits;
   - [ ] checking the file's actual content type (magic bytes), not just its extension;
   - [ ] the duplicate hash check;
   - [ ] storing the file under the session's path.
4. [ ] **Processing:**
   - [ ] Extract the text, with time and memory limits.
   - [ ] Detect empty, encrypted, damaged or scanned (no text) files and return clear error codes.
   - [ ] Split into chunks of about 800 tokens with roughly 15% overlap, keeping the page (PDF) or heading (DOCX) for each chunk.
   - [ ] Embed in batches, then mark the file `ready` only after everything is stored.
5. [ ] **Chat:**
   - [ ] Embed the question and retrieve the top 6–8 chunks for this session.
   - [ ] Include the last few messages for follow-up questions.
   - [ ] The system prompt marks document text as untrusted data and requires numbered `[n]` citations.
   - [ ] Stream the answer.
   - [ ] On the server, keep only citations that point to chunks actually retrieved.
   - [ ] If nothing relevant passes a similarity cutoff, return the "not found" reply without calling the chat model, which also saves cost.
6. [ ] **Deletion:**
   - [ ] Removing a file, clearing the chat and ending the session delete the rows and the storage objects.
   - [ ] The hourly cleanup removes expired sessions and orphaned storage objects.
7. [ ] **Abuse limits:** Upstash rate limits on new sessions, uploads and chat; a per-session question cap; optional Turnstile.
8. [ ] **Security:** a strict content-security policy and secure headers, no cross-origin access, secrets kept server-side, and logs that never contain document text or questions.
9. [ ] **Tests:** Playwright end-to-end tests for **T-01 to T-22**.
   - [ ] Two separate browser contexts check isolation (T-14, T-15).
   - [ ] T-15 calls Visitor A's file ID from Visitor B's session and must get a 404 with no content.
10. [ ] **Handover:** deployment and environment-variable documentation, a note on what the owner can see in each service's dashboard, the test report and a demo video.

**Phase 3 acceptance:** the PRD §8 Phase 3 criteria, plus the §9 testing checklist passing.

---

## 6. Proposed project structure

```
app/
  layout.tsx            # fonts, <html lang="en">, metadata title with Arabic name
  page.tsx              # workspace
  not-found.tsx         # S20
  api/
    session/route.ts
    files/route.ts
    files/[id]/route.ts
    files/[id]/retry/route.ts
    files/[id]/preview/route.ts
    chat/route.ts
    messages/route.ts
    cron/cleanup/route.ts
components/             # Wordmark, Dropzone, FileItem, ChatMessage, Composer, ...
lib/
  api/                  # client: mock.ts | live.ts behind one interface
  server/
    session.ts          # cookie issue/validate, getSession()
    db.ts               # Supabase service client (server only)
    extract/pdf.ts, extract/docx.ts
    chunk.ts, embed.ts, retrieve.ts, answer.ts
    ratelimit.ts, limits.ts, errors.ts
supabase/migrations/
tests/e2e/              # Playwright T-01 … T-22
```

---

## 7. Main risks

| Risk | Mitigation |
|---|---|
| Scanned PDFs have no extractable text, and OCR is out of scope | Detect them and fail with a clear "no extractable text" message |
| Processing time limits on Vercel for large PDFs | Cap the page count or size; move processing to a queue (Inngest, or a Supabase Edge Function) if needed |
| Citation accuracy | Keep page and heading information through extraction, check citations server-side, and test on the owner's sample documents |
| AI spend on an open, login-less app | Per-session and per-IP limits, question caps, and skipping the chat model when nothing relevant is retrieved |
| Session data leaking between visitors | One `getSession()` path, the session filter inside `match_chunks`, row-level security with no client keys, and Playwright isolation tests |

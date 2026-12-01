# Muhallil al-Mustanadat (<span lang="ar" dir="rtl">محلل المستندات</span>)

A login-less, session-isolated document Q&A workspace. Visitors upload PDF or DOCX files and ask questions; answers are grounded in their own files and cite the page or section.

**Status: Phase 2 (frontend), running on mock data.** It's built from the approved Figma file *Muhallil al-Mustanadat — UI/UX Design (Phase 1)*. Phase 3 connects the real backend (see [`PLAN.md`](PLAN.md) and [`docs/API.md`](docs/API.md)).

## Run it

Requires Node.js 20.9+ (developed on Node 24).

```bash
npm install
cp .env.example .env.local   # optional; mock mode is the default
npm run dev                  # http://localhost:3000
```

| Script | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build and serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |

## Reviewing the Phase 2 demo

Everything runs in the browser against a mock backend (`src/lib/api/mock.ts`). The mock keeps state in `localStorage`, so the workspace survives a refresh the way a real session will.

The **Demo** button (mock mode only) can:
- add sample files, including one that fails processing, one that's oversized and one with an unsupported type;
- make the next answer "not found" or a network error;
- fail the next upload's processing;
- expire the session.

| Figma screen | How to see it |
|---|---|
| Intro splash (3 slides) | First visit in a browser tab session; replay via Demo → Replay the intro |
| S01 Empty workspace | After the intro (or Skip) |
| S02 Welcome and suggested prompts | Add sample files and wait for **Ready** |
| S03 Cited answer, S12 source preview | Ask a question, then click a source card |
| S04 Not found | Ask "What is the notice period for termination?" or use the Demo toggle |
| S05/S06 Upload states | Drag files in, or add sample files |
| S07 Rejected files | Add the oversized or unsupported sample |
| S13 / S14 / S15 Confirmations | × on a file / End session / New chat |
| S16 Session expired | Demo → Expire the session now, then do anything |
| S17 Limits | Upload 5 files (the dropzone disables) or approach 50 MB |
| S18 Network error | Demo → Network or API error, then ask |
| S19 Privacy notice | "How your files are handled" in the sidebar |
| S08–S11 Mobile | Any width under 1024px: top bar plus Files drawer |
| S20 404 | Any unknown URL, e.g. `/login` or `/admin` |

## Structure

```
src/app/                 layout (fonts, title), page, not-found, icon
src/components/          Wordmark, Dropzone, FileItem, CitationCard, ChatMessage,
                         Composer, FilePanel, SourcePanel, PrivacyDialog, Workspace,
                         DemoControls, ui/ (Button, Banner, StatusPill, Dialog, Icon)
src/lib/api/             types (contract), errors, mock, live (HTTP), index (selector)
src/lib/useWorkspace.ts  state: uploads, polling, streaming chat, session recovery
src/lib/limits.ts        placeholder limits (owner approval pending)
src/app/globals.css      design tokens mirrored from Figma variables
docs/API.md              backend contract for Phase 3
```

**Switching to the real backend:** set `NEXT_PUBLIC_API_MODE=live`. The UI then calls the routes in `docs/API.md` through `src/lib/api/live.ts`; no component changes are needed.

## Design fidelity notes

- **Tokens:** colours, type scale (IBM Plex Sans, Noto Sans Arabic), radii and shadows come straight from the Figma variables and styles.
- **Placeholders:** the logo mark and accent blue are placeholders until the owner supplies brand assets.
- **Additions not drawn in Figma** (required by the PRD):
  - Retry and Remove buttons on file cards.
  - Dismissible upload notices.
  - A "thinking" indicator and streamed answer text.
  - A tablet layout: tablets use the mobile layout with the drawer below 1024px.
- **Pending owner decisions:** 10 MB per file, 5 files, 50 MB per session, 24 h inactivity, the privacy wording and the Arabic word order are placeholders awaiting written approval (PRD §13).

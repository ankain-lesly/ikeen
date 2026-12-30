# iKeen Chat Agent: Multimodal Ingestion Spec (Images, Files & Voice Messages)

> **Status**: Architecture & Implementation Review Document  
> **Scope**: `packages/types`, `apps/api/src/modules/agent`, `apps/api/src/modules/media`, `apps/mobile/src/app/agent`, `apps/mobile/src/components/chat`  
> **Design Principles**: Reuse existing iKeen primitives first, optimize for TTFT and token cost, respect Vercel serverless limits, zero overkill.

---

## 1. Executive Summary & Best Picks

iKeen already has **80% of the building blocks** in production:
- **Mobile pickers**: `pickImagesFromLibrary`, `takePhotoWithCamera`, `pickDocumentFile` (`apps/mobile/src/lib/media/pickers.ts`).
- **Mobile audio recorder**: `AudioRecordingSheet` backed by `expo-audio` (`apps/mobile/src/components/notes/audio-recording-sheet.tsx`).
- **Cloud storage**: `POST /api/v1/media/upload` → **Mediadock** (`apps/api/src/modules/media/media.controller.ts`), already supporting user-scoped folders (`ikeen/${userId}/chat`).
- **Multimodal LLM**: `google/gemini-2.5-flash` via OpenRouter (`apps/api/src/config/env.schema.ts`), which natively understands **images, PDFs, text/code, and audio**.
- **AI SDK v7**: Native `FileUIPart` (`{ type: 'file', mediaType, filename, url }`) in `UIMessage.parts` on both client (`useChat().sendMessage`) and server (`pipeAgentUIStreamToResponse`).

### Best Picks Summary

| Layer | Best Pick | Why It Wins (Performance, Cost & Simplicity) |
|---|---|---|
| **Transport & Storage** | **Upload-first to Mediadock (`POST /api/v1/media/upload`, `folder="chat"`)**, then send compact HTTPS `FileUIPart` URLs in `POST /api/v1/agent/chat` | Avoids Vercel's **4.5 MB** serverless JSON body cap and Postgres `MAX_PARTS_JSON_CHARS` (200 KB) cap. Reuses existing auth + Mediadock infra. Gives the agent a permanent URL immediately so *"attach this to my note"* works with `attachImage` at zero extra cost. |
| **Image Ingestion** | **Client-side quality/dimension cap** (`quality: 0.75`, max 1600px) → pass **HTTPS URL directly** to Gemini 2.5 Flash | Zero API download/re-encoding latency. 60–80% smaller uploads and lower vision token cost. |
| **Text / Code / CSV / MD Files** | **Server-side UTF-8 inline** (bounded ≤ 200 KB) as `<attached_file name="...">...</attached_file>` | ~10× cheaper in tokens than binary/PDF encoding, works identically on OpenRouter and OpenAI, zero extra packages. |
| **PDF Ingestion** | **Native Gemini 2.5 Flash PDF input** (server fetches Mediadock URL → `Uint8Array` `file` part, ≤ 10 MB) | Preserves tables, charts, and layout without building an OCR, chunking, or vector-DB pipeline. |
| **Voice / Audio Messages** | **Voice-optimized mono AAC** (16–24 kHz, 32–48 kbps, ~250 KB/min, max 3 min) → **Native Gemini 2.5 Flash audio input** (optional `gpt-4o-mini-transcribe` fallback only when `AI_PROVIDER=openai`) | **4× smaller** than `RecordingPresets.HIGH_QUALITY` (~1 MB/min). Zero separate Whisper/Deepgram subscription or extra network hop before LLM streaming. |
| **Multi-Turn Cost Control** | **Turn-windowed binary dehydration** in `AgentService.prepareCall` (hydrate binaries for current turn only; replace older turns' file parts with 1-line text refs containing filename + URL) | Cuts multi-turn multimodal token costs by **80–90%** while keeping full UI rendering from Postgres `ChatMessage.parts` and preserving URLs for follow-up `attachImage` calls. |
| **Upload UX** | **Direct upload on attach (or on send)** with inline chip progress — **NOT** `media_sync_outbox` | Agent chat is online-only and needs the URL synchronously before calling `/agent/chat`. Bypassing the SQLite outbox avoids unnecessary Drizzle schema migrations and race conditions. |

---

## 2. Current Codebase Chokepoints (What Blocks Multimodal Today)

1. **API strips all non-text parts (`apps/api/src/modules/agent/chat-messages.ts:58-72`)**:
   - `latestUserTextMessage()` discards everything except `{ type: 'text', text }`, so any `file` part sent by mobile is silently dropped before DB persistence and LLM execution.
2. **Persistence fallback (`apps/api/src/modules/agent/chat-messages.ts:118-132`)**:
   - `persistableParts()` caps serialized `parts` at `200_000` chars. Base64 data URIs would overflow this limit and fall back to text-only, wiping attachments from history. URL-based `FileUIPart` objects are ~200 bytes each and persist safely.
3. **No server-side attachment validation or binary hydration (`apps/api/src/modules/agent/agent.service.ts`)**:
   - `AgentService` passes `stored.messages` straight to `pipeAgentUIStreamToResponse` without validating attachment origins (SSRF risk if arbitrary URLs are trusted), enforcing size/count caps, inlining text files, or dehydrating historical binary parts.
4. **Mobile composer is text-only (`apps/mobile/src/components/chat/chat-input-bar.tsx`)**:
   - No attach trigger (camera, gallery, document), no mic/voice recording trigger, no pending attachment preview tray, and `sendMessage({ text })` in `apps/mobile/src/app/agent/index.tsx:136` sends text only.
5. **Mobile user bubble renders text only (`apps/mobile/src/components/chat/chat-message-list.tsx:28-34`)**:
   - `getUserMessageText()` ignores `part.type === 'file'`, so sent images, documents, and voice notes wouldn't render in the user's bubble.

---

## 3. End-to-End Architecture & Data Flow

```mermaid
sequenceDiagram
  autonumber
  participant U as Mobile UI (ChatInputBar)
  participant M as POST /api/v1/media/upload
  participant D as Mediadock Storage
  participant A as POST /api/v1/agent/chat
  participant H as AttachmentHydrator (API)
  participant L as Gemini 2.5 Flash (OpenRouter)

  U->>U: Pick image / file / record voice (compress & validate size)
  U->>M: multipart/form-data (file, folder="chat")
  M->>D: Upload to ikeen/{userId}/chat
  D-->>M: Permanent HTTPS URL + mime_type + size
  M-->>U: { id, url, mime_type, original_filename, size }
  U->>A: UIMessage { role: "user", parts: [text?, file(url, mediaType, filename)...] }
  A->>A: Persist compact URL-only parts in Postgres ChatMessage
  A->>H: Prepare model messages (latest turn vs historical turns)
  Note over H: Latest turn:<br/>- image/* -> pass HTTPS URL<br/>- text/* -> fetch & inline UTF-8<br/>- pdf/audio -> fetch Mediadock bytes<br/>Older turns:<br/>- Dehydrate to 1-line text reference
  H->>L: Stream ToolLoopAgent (multimodal prompt)
  L-->>U: SSE stream (AgentStepTrace + Markdown + Image Artifacts)
```

---

## 4. Phase-by-Phase Implementation Plan

### Phase 1: Shared Contract & Attachment Guardrails (`packages/types`, `packages/utils`)

1. **Extend `ChatUIMessagePart` in `packages/types/src/chat.ts`**:
   - Add explicit optional fields for AI SDK v7 `FileUIPart`: `url?: string`, `mediaType?: string`, `filename?: string`.
2. **Define shared constants in `packages/utils/src/constants.ts`**:
   - `CHAT_ATTACHMENT_LIMITS`:
     - `MAX_ATTACHMENTS_PER_MESSAGE = 4`
     - `MAX_IMAGE_BYTES = 8 * 1024 * 1024` (8 MB)
     - `MAX_PDF_BYTES = 10 * 1024 * 1024` (10 MB)
     - `MAX_AUDIO_BYTES = 8 * 1024 * 1024` (8 MB, ~3 min at 48 kbps mono AAC)
     - `MAX_TEXT_BYTES = 200 * 1024` (200 KB)
     - `MAX_AUDIO_DURATION_SEC = 180` (3 minutes)
   - `ALLOWED_CHAT_MIME_PREFIXES / TYPES`:
     - Images: `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/heic`
     - Audio: `audio/mp4`, `audio/m4a`, `audio/mpeg`, `audio/wav`, `audio/ogg`, `audio/aac`
     - Documents: `application/pdf`, `text/plain`, `text/markdown`, `text/csv`, `application/json`

---

### Phase 2: Backend Ingestion, SSRF-Safe Hydrator & Cost-Aware Pruning (`apps/api`)

1. **Upgrade `latestUserTextMessage` → `latestUserMessage` in `apps/api/src/modules/agent/chat-messages.ts`**:
   - Preserve valid `{ type: 'text', text }` parts **and** up to `MAX_ATTACHMENTS_PER_MESSAGE` valid `{ type: 'file', url, mediaType, filename }` parts.
   - **Strict Origin Allowlist (SSRF protection)**: Reject any `file.url` whose origin does not match `env.MEDIADOCK_URL` (prevents clients from making the API fetch internal IPs or arbitrary third-party URLs).
   - Allow attachment-only turns (e.g., user sends a voice note or photo with empty text — synthesize fallback `content` preview like `"[Audio message]"` or `"[Image: photo.jpg]"` for `ChatConversation.lastMessage` and title generation).
2. **Add `chat-attachments.ts` (~90 lines) in `apps/api/src/modules/agent/`**:
   - Runs inside `AgentService` right before `pipeAgentUIStreamToResponse` (or inside `prepareCall`):
     - **Older turns (all user messages except the latest)**: Replace `file` parts with a compact text part: `[Previously attached <kind>: "<filename>" (url: <url>)]`. Zero binary re-fetching, zero repeated multimodal token billing, while keeping the URL available if the user later says *"attach that photo to my note"*.
     - **Latest user turn**:
       - `image/*`: Keep as `{ type: 'file', mediaType, url }` (OpenRouter/Gemini fetches directly; zero API RAM/bandwidth).
       - `text/*` / `application/json`: Fetch from Mediadock with timeout (5s) + byte cap (200 KB), decode UTF-8, and replace with `<attached_file name="...">\n...\n</attached_file>` text part.
       - `application/pdf` & `audio/*`: Fetch from Mediadock with timeout (10s) + byte cap (10 MB / 8 MB), pass as `{ type: 'file', mediaType, data: Uint8Array }` (base64-encoded by AI SDK provider).
       - *(Provider fallback)*: If `AI_PROVIDER === 'openai'` and an `audio/*` part is present, call OpenAI `/audio/transcriptions` (`gpt-4o-mini-transcribe`) once and inline the transcript as text.
3. **Update `apps/api/src/modules/media/media.controller.ts`**:
   - Add explicit `FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } })` so oversized files fail fast with `413` before buffering in memory.
   - Keep existing `folder="chat"` support (`ikeen/${req.user.id}/chat`) — no new endpoint needed.
4. **Update `apps/api/src/modules/agent/prompts/segments.ts`**:
   - Add 2 concise lines under `PROMPT_SEGMENT_TOOL_ROUTING`:
     - *"When the user attaches an image/file/audio, respond directly to its content without narrating that you received an attachment."*
     - *"If the user asks to save an attached image to a note, pass its Mediadock URL directly to `attachImage`."*
5. **Title Generation (`chat-persistence.service.ts`)**:
   - When a new conversation starts with only a voice note or image, trigger `generateTitleFromPrompt` using the fallback label or defer title generation until `onEnd` using the first assistant reply snippet (better title for voice-only first turns!).

---

### Phase 3: Mobile Attachment Picker, Direct Chat Upload & Composer UI (`apps/mobile`)

1. **Create lightweight `uploadChatAttachment` helper (`apps/mobile/src/lib/api/agent.api.ts` or `lib/media/chat-upload.ts`, ~45 lines)**:
   - Sends `FormData` (`file: { uri, name, type }`, `folder: "chat"`) directly to `POST ${API_BASE_URL}/media/upload` with `Authorization: Bearer ${token}` and `AbortController` support.
   - Validates MIME type & byte size *before* upload (instant user feedback via `toast.error`, zero wasted bandwidth).
   - Compresses picked photos via existing `ImagePicker` `quality: 0.75` (and if width/height > 1600px, optionally resize with `expo-image-manipulator` if installed; otherwise `quality: 0.75` already keeps mobile photos ~300–600 KB).
2. **Add pending attachment state to `ChatSessionContent` (`apps/mobile/src/app/agent/index.tsx`)**:
   - Local state: `attachments: PendingChatAttachment[]` (`{ id, localUri, mediaType, filename, kind, status: 'uploading' | 'ready' | 'error', remoteUrl?, durationSec? }`).
   - **Upload on attach** (immediately when picked/recorded, in parallel with the user typing their message!) so by the time the user taps **Send**, the Mediadock URL is already ready → **0ms extra send latency**!
   - Disable Send while any attachment has `status === 'uploading'`, allow removing any chip with `×`, and allow retrying failed uploads.
   - Send via AI SDK v7 `sendMessage({ text, files })` (mapping ready attachments to `FileUIPart[]`), and update `prepareSendMessagesRequest` so it preserves the full latest user message (`parts` with both `text` and `file`).
3. **Upgrade `ChatInputBar` (`apps/mobile/src/components/chat/chat-input-bar.tsx`)**:
   - **Horizontal attachment preview strip** (only visible when `attachments.length > 0`):
     - Images: compact 56×56 rounded thumbnail (`expo-image`) with subtle upload spinner overlay and `×` remove badge.
     - Files: compact pill (`FileText` + truncated filename + `×`).
     - Audio: compact pill (`Mic` + duration `0:24` + `×`).
   - **Action row**: Clean `+` button on the left (opens native `OptionSheet`: *Camera*, *Photo Library*, *Document* — reusing `takePhotoWithCamera`, `pickImagesFromLibrary`, `pickDocumentFile` from `pickers.ts`) + `Mic` button next to Send when input is empty (or always accessible on left/right).

---

### Phase 4: Voice Recording & Audio Message Flow (`apps/mobile`)

1. **Voice-optimized recording preset**:
   - Reuse `useAudioRecorder` (`expo-audio`) with a speech-tuned preset instead of `RecordingPresets.HIGH_QUALITY`:
     - Mono (`numberOfChannels: 1`), `sampleRate: 22050` (or `16000`), `bitRate: 48000`, `.m4a` (`MPEG4` / `AAC`).
     - Result: **~360 KB/min** (vs ~1.1 MB/min stereo high quality), crystal-clear speech recognition, instant upload even on 3G/4G networks.
   - Auto-stop at `MAX_AUDIO_DURATION_SEC = 180` (3 minutes) with haptic feedback.
2. **Minimal Recording UX (Zero Overkill)**:
   - **Option A (Inline Composer Bar — Recommended for chat)**: Tapping `Mic` swaps the composer input row into a clean inline recording bar (`Cancel ×` | red pulsing dot + live `0:14` timer | `Send ↑` button). Tapping `Send ↑` stops recording, uploads `.m4a` to Mediadock (`folder="chat"`), and immediately dispatches the voice message (or attaches it as a chip if the user already typed text).
   - **Option B (Zero new UI)**: Reuse `AudioRecordingSheet` directly as-is for v1 (fastest to ship, ~10 lines of wiring), then upgrade to inline bar in v2.
   - *Recommendation*: Start with **inline recording bar** (~60 lines inside `ChatInputBar` or a tiny `ChatVoiceRecorder` component) — feels native to chat (WhatsApp/ChatGPT style) without modal friction, while still reusing `ensureAudioRecordingPermission` and `formatDuration`.

---

### Phase 5: User Message Media Rendering & Verification (`apps/mobile`)

1. **Render `file` parts in user bubbles (`apps/mobile/src/components/chat/chat-message-list.tsx`)**:
   - Images: Clean rounded `expo-image` grid/thumbnail above the user's text bubble; tapping opens the existing shared **`MediaPreviewModal`** already mounted in `ChatMessageList`!
   - Files: Clean compact inline row (`FileText` + filename; tap opens via `Linking.openURL` or `openExternalUrl`).
   - Audio: Clean compact inline player row (`Play`/`Pause` + duration using existing `useAudioPlayerState` from `apps/mobile/src/lib/media/use-audio-player.ts`!).
2. **Verification & Tests**:
   - API unit tests: `chat-messages.spec.ts` (preserves `FileUIPart`, rejects non-Mediadock URLs, enforces max 4 attachments), `chat-attachments.spec.ts` (dehydrates older turns, inlines `text/*`, fetches PDF/audio with size caps, passes image URLs untouched).
   - Mobile checks: `bun run check-types`, `eslint`, and on-device smoke tests (photo + question, PDF summary, `.csv`/`.md` analysis, 15s voice note, *"attach this image to my note"*).

---

## 5. Performance & Cost Optimization Summary

| Optimization | Impact |
|---|---|
| **Upload-on-attach to Mediadock** (while user types) | Hides upload latency behind typing time → near-0ms added send latency. |
| **Vercel 4.5 MB safety** (URL references instead of base64 JSON) | Prevents `413 Payload Too Large` failures on serverless deploys and keeps Postgres `ChatMessage.parts` < 2 KB. |
| **Turn-windowed binary dehydration** (hydrate latest turn only) | **80–90% lower token cost** on multi-turn chats with PDFs/images/audio. |
| **Voice mono AAC @ 48 kbps** (instead of stereo 128 kbps) | **3–4× smaller** audio uploads and faster mobile delivery. |
| **Text/CSV/MD UTF-8 inlining** (≤ 200 KB) | **~10× fewer tokens** than binary encoding; works across every LLM provider. |
| **Image URL passthrough** (no API download/base64 for images) | Zero extra API memory/CPU/egress for the most common attachment type. |
| **Native Gemini 2.5 Flash multimodality** | Eliminates 3 separate paid APIs (Vision, OCR/PDF parser, Whisper STT) and removes 1–2 serial network hops before streaming starts. |

---

## 6. Summary of Rejected Options & Why

| Rejected Option | Why It Was Rejected (Overkill / Cost / Risk) |
|---|---|
| **Base64-encoding files inside `POST /api/v1/agent/chat` JSON** | Blows past Vercel's 4.5 MB serverless body limit, balloons mobile upload payload by +33%, overflows Postgres `MAX_PARTS_JSON_CHARS` (200 KB), and prevents reusing the uploaded URL with `attachImage`. |
| **Dedicated Speech-to-Text service (Whisper / Deepgram / AssemblyAI)** | Adds a new vendor key, billing surface, and serial pre-stream latency hop when `google/gemini-2.5-flash` already understands audio natively at lower cost. Only worth adding as a fallback if switching `AI_PROVIDER` to a text-only model. |
| **RAG / Vector DB / PDF Chunking pipeline (`pgvector`, embeddings, background workers)** | Massive overkill for conversational chat attachments (1–4 files per turn). Gemini 2.5 Flash has a 1M-token context window and native PDF understanding — direct ingestion gives higher accuracy on tables/charts with zero indexing infra. |
| **Routing chat uploads through SQLite `media_sync_outbox`** | Designed for offline-first Note blocks with background eventual consistency. Agent chat is online-only and needs the remote URL immediately before calling `/agent/chat`. Using the outbox adds Drizzle migrations and race conditions for zero benefit. |
| **Server-side OCR / PDF-to-image conversion (`pdf2pic`, `tesseract`, `sharp`)** | Heavy native binaries that break/bloat Vercel serverless bundles and add seconds of cold-start + CPU latency. Gemini 2.5 Flash natively reads PDFs and images out of the box. |
| **New S3 / Cloudflare R2 bucket for chat files** | Duplicates Mediadock, which is already wired, authenticated, and user-scoped (`ikeen/${userId}/chat`). |
| **Streaming raw WebSocket audio / Realtime Voice API** | Completely different product (live phone-call mode), 10× higher cost per minute, incompatible with Vercel serverless HTTP functions, and unnecessary for asynchronous recorded voice messages. |

---

## 7. Verified Provider Behavior & Tradeoffs

### Verified Against Installed `@openrouter/ai-sdk-provider` (`dist/index.js`)
Inspected directly in `node_modules/@openrouter/ai-sdk-provider/dist/index.js` (lines 3611–3788) for `google/gemini-2.5-flash`:
- **`image/*` (JPEG, PNG, WebP, GIF, HEIC)**: Maps to `{ type: "image_url", image_url: { url } }`. **Accepts Mediadock HTTPS URLs directly** (zero server download).
- **`application/pdf`**: Maps to `{ type: "file", file: { filename, file_data } }`. **Accepts both HTTPS URLs and binary `Uint8Array`/base64**.
- **`audio/*` (`m4a`, `mp4`, `mp3`, `wav`, `ogg`, `aac`, `flac`, `aiff`, `pcm16/24`)**: Maps to `{ type: "input_audio", input_audio: { data: base64, format } }`. **Explicitly throws if given an HTTP/HTTPS URL** — server-side Mediadock fetch → `Uint8Array` is strictly required, and `expo-audio`'s `.m4a` (`audio/mp4` / `audio/m4a`) is natively mapped to `format: "m4a"`.
- **`text/*` / `.md` / `.csv` / `.json`**: Not handled natively as text by the file converter (falls through to generic `file`); **server-side UTF-8 inlining** is required.

### Known Tradeoffs (For Future Review)

1. **Multimodal Model Dependency**:
   - Relying directly on Gemini 2.5 Flash (no separate STT/OCR service) couples audio & PDF support to multimodal-capable models. If `AI_CHAT_MODEL` is ever switched to a text-only or vision-only model (e.g. a Claude or OpenAI model without `input_audio`), audio messages will require adding the optional `gpt-4o-mini-transcribe` fallback.
2. **Server-Side Fetch Overhead for Audio & Large Files**:
   - Because OpenRouter rejects audio URLs, the API must fetch the Mediadock audio buffer (`≤ 8 MB`) into serverless RAM and base64-encode it before the first token streams (~200–600ms added to TTFT on voice turns, and bounded by Vercel function memory/timeout).
3. **No Automatic Stored Transcript for Voice Messages**:
   - Native audio ingestion lets the model answer a voice message directly without generating a separate user-visible transcript. If users later want searchable text transcripts of their own voice messages in chat history, a lightweight post-turn or on-demand transcription step will be needed.
4. **No Cross-Conversation Semantic Search / Large-Document Indexing**:
   - Direct context ingestion works great for 1–4 files (≤ 10 MB PDFs) within a single chat, and older turns are dehydrated to 1-line refs to save tokens. If users later ask follow-up questions about page 47 of a 100-page PDF from 10 turns ago (or search across all uploaded PDFs), a dedicated document extraction / RAG index would be needed.
5. **Mediadock Availability & Public URL Reachability**:
   - Passing Mediadock HTTPS URLs directly to OpenRouter (`image/*`, `application/pdf`) requires Mediadock URLs to be publicly reachable from OpenRouter's servers. If Mediadock ever switches to private signed URLs with short expirations, historical images in chat UI and `attachImage` follow-ups will need URL re-signing.
6. **Unsupported Binary Office Formats (`.docx`, `.xlsx`, `.pptx`)**:
   - Gemini 2.5 Flash does not natively parse OOXML binaries (`.docx`/`.xlsx`). Users must export to PDF/CSV/MD or a lightweight server-side extractor (`mammoth` / `xlsx`) must be added later if Office files become a priority.


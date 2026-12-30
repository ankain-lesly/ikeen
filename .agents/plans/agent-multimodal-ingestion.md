# Plan: iKeen Chat Agent Multimodal Ingestion (Images, Files & Voice)

> **Spec Reference**: [`docs/architecture/AGENT_MULTIMODAL_INGESTION_SPEC.md`](../../docs/architecture/AGENT_MULTIMODAL_INGESTION_SPEC.md)  
> **Status**: Completed  
> **Goal**: Enable iKeen chat agent to accept attached images, documents/text files, and recorded voice messages end to end — reusing existing Mediadock upload, mobile pickers, `expo-audio`, `MediaPreviewModal`, and AI SDK v7 `FileUIPart` + Gemini 2.5 Flash multimodality with zero overkill.

---

## Phase 1: Shared Contract & Attachment Guardrails (`packages/types`, `packages/utils`)

- [x] **1.1** Extend `ChatUIMessagePart` in `packages/types/src/chat.ts` with AI SDK v7 `FileUIPart` fields (`url?: string`, `mediaType?: string`, `filename?: string`).
- [x] **1.2** Add `CHAT_ATTACHMENT_LIMITS` and MIME allowlists (`ALLOWED_CHAT_IMAGE_TYPES`, `ALLOWED_CHAT_AUDIO_TYPES`, `ALLOWED_CHAT_DOCUMENT_TYPES`, `isAllowedChatMimeType`, `classifyChatAttachmentKind`) in `packages/utils/src/constants.ts`.

---

## Phase 2: Backend Ingestion, SSRF-Safe Hydrator & Cost-Aware Pruning (`apps/api`)

- [x] **2.1** Add `limits: { fileSize: 10 * 1024 * 1024 }` to `FileInterceptor('file', ...)` in `apps/api/src/modules/media/media.controller.ts` so oversized uploads fail fast with `413`.
- [x] **2.2** Upgrade `latestUserTextMessage` → `latestUserMessage` in `apps/api/src/modules/agent/chat-messages.ts`:
  - Preserve valid `{ type: 'text', text }` and up to `MAX_ATTACHMENTS_PER_MESSAGE` (4) valid `{ type: 'file', url, mediaType, filename }` parts.
  - Enforce strict SSRF origin check (`url` origin must match `allowedMediaOrigin` / `env.MEDIADOCK_URL`).
  - Support attachment-only messages (e.g. voice note or image with empty text) with a clean fallback `textFromMessage` preview (`"[Audio message]"`, `"[Image]"`, `"[File: name]"`).
- [x] **2.3** Create `apps/api/src/modules/agent/chat-attachments.ts`:
  - `prepareMessagesForModel(messages, { allowedOrigin, logger })`:
    - **Older turns (all user messages except the latest)**: Dehydrate `file` parts into compact 1-line text refs (`[Previously attached <kind>: "<filename>" (url: <url>)]`) to save 80–90% of multi-turn multimodal tokens while preserving URLs for `attachImage`.
    - **Latest user turn**:
      - `image/*`: Pass Mediadock HTTPS URL directly (zero API download).
      - `text/*` / `application/json`: Fetch from Mediadock (5s timeout, ≤ 200 KB), decode UTF-8, inline as `<attached_file name="...">\n...\n</attached_file>`.
      - `application/pdf` & `audio/*`: Fetch from Mediadock (10s timeout, ≤ 10 MB / 8 MB), convert to `data:<mediaType>;base64,...` `FileUIPart` (strictly required by `@openrouter/ai-sdk-provider` for `audio/*`).
- [x] **2.4** Wire `latestUserMessage` + `prepareMessagesForModel` into `apps/api/src/modules/agent/agent.service.ts` (persisting compact URL-only `parts` in Postgres while passing hydrated messages to `pipeAgentUIStreamToResponse`).
- [x] **2.5** Add 2 concise multimodal rules in `apps/api/src/modules/agent/prompts/segments.ts` (answer attached media directly without meta-narration; pass attached image Mediadock URLs directly to `attachImage` if user asks to save to a note).
- [x] **2.6** Add unit tests in `apps/api/src/modules/agent/chat-messages.spec.ts` and `apps/api/src/modules/agent/chat-attachments.spec.ts`.

---

## Phase 3: Mobile Direct Chat Upload, Picker & Composer UI (`apps/mobile`)

- [x] **3.1** Add `uploadChatAttachment` in `apps/mobile/src/lib/api/agent.api.ts` (direct `FormData` upload to `POST /media/upload` with `folder="chat"`, `AbortSignal`, pre-upload MIME & size validation).
- [x] **3.2** Create `PendingChatAttachment` state & upload-on-attach orchestration in `apps/mobile/src/app/agent/index.tsx`:
  - Start uploading immediately on pick/record while the user types.
  - Send ready attachments via AI SDK v7 `sendMessage({ text, files })` (allowing attachment-only sends when `text` is empty).
  - Keep `prepareSendMessagesRequest` sending the full latest user message (`parts` including `file` parts).
- [x] **3.3** Upgrade `apps/mobile/src/components/chat/chat-input-bar.tsx`:
  - Add horizontal attachment preview tray above the input (image thumbnail with upload spinner + `×`, file pill + `×`, audio duration pill + `×`).
  - Add `+` attach button opening native `OptionSheet` (*Take Photo*, *Photo Library*, *Choose Document* — reusing `takePhotoWithCamera`, `pickImagesFromLibrary`, `pickDocumentFile` from `src/lib/media/pickers.ts`).

---

## Phase 4: Inline Voice Recording (`apps/mobile`)

- [x] **4.1** Add voice-optimized mono AAC recording (`expo-audio` `useAudioRecorder`, mono 22.05 kHz / 48 kbps `.m4a`, auto-stop at 180s) directly inside `ChatInputBar` (inline recording bar: `Cancel ×` | pulsing indicator + live `0:14` timer | `Send ↑` button).
- [x] **4.2** On stop, save via `saveAssetToSandbox`, upload immediately via `uploadChatAttachment`, and attach or auto-send when text input is empty.

---

## Phase 5: User Message Media Rendering & Verification (`apps/mobile` + Full Monorepo)

- [x] **5.1** Update user bubble in `apps/mobile/src/components/chat/chat-message-list.tsx` using `isFileUIPart`:
  - `image/*`: Rounded `expo-image` thumbnail(s) tapping into the existing shared `MediaPreviewModal`.
  - `audio/*`: Compact inline play/pause + duration row reusing `useAudioPlayerState`.
  - Other files: Compact tappable row (`FileText` + filename) opening via `openExternalUrl`.
- [x] **5.2** Run full verification:
  - `bun run check-types` (all 6 workspace packages)
  - `bun --filter=@repo/api run test` (including new `chat-messages` & `chat-attachments` specs)
  - `bun --filter=@repo/api run lint`
  - `bun x eslint` on all modified/new `apps/mobile` chat files.
- [x] **5.3** Update `.agents/plans/agent-multimodal-ingestion.md` checkboxes and create/update walkthrough artifact.

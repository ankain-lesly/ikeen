import type { UIMessage } from "@ai-sdk/react";

export type StepIconKey =
  | "search"
  | "globe"
  | "file"
  | "folder"
  | "bell"
  | "brain"
  | "image"
  | "wrench";

export type StepTarget =
  | { kind: "note"; id: string; label: string }
  | { kind: "folder"; id: string; label: string }
  | { kind: "reminder"; id: string; label: string }
  | { kind: "url"; url: string; label: string };

export interface StepSourceLink {
  key: string;
  title: string;
  subtitle?: string;
  noteId?: string;
  url?: string;
}

export interface AgentStepItem {
  id: string;
  icon: StepIconKey;
  label: string;
  target?: StepTarget;
  isRunning: boolean;
  sources?: StepSourceLink[];
}

export type ChatArtifact =
  | {
      kind: "image";
      id: string;
      url?: string;
      description: string;
      isRunning: boolean;
      error?: string;
    }
  | {
      kind: "schedule";
      id: string;
      jobId: string;
      title: string;
      subtitle: string;
      status: string;
    };

export type ImageArtifact = Extract<ChatArtifact, { kind: "image" }>;
export type ScheduleArtifact = Extract<ChatArtifact, { kind: "schedule" }>;

export interface ParsedAssistantMessage {
  steps: AgentStepItem[];
  summary: string;
  text: string;
  artifacts: ChatArtifact[];
}

const STEP_META: Record<string, [StepIconKey, string, string]> = {
  listRecentNotes: ["file", "Checking recent notes", "Checked recent notes"],
  listFolders: ["folder", "Checking folders", "Checked folders"],
  addBlock: ["file", "Updating note", "Updated note"],
  updateBlock: ["file", "Updating note", "Updated note"],
  deleteBlock: ["file", "Updating note", "Updated note"],
  pinNote: ["file", "Updating note", "Updated note"],
  archiveNote: ["file", "Updating note", "Updated note"],
  listReminders: ["bell", "Checking reminders", "Checked reminders"],
  completeReminder: ["bell", "Completing reminder", "Completed reminder"],
  cancelReminder: ["bell", "Cancelling reminder", "Cancelled reminder"],
  generateImageKeen: ["image", "Generating image", "Generated image"],
  attachImage: ["image", "Attaching image", "Attached image"],
  recordMemory: ["brain", "Saving context", "Saved context"],
  summarizeKnowledge: ["file", "Summarizing notes", "Summarized notes"],
  askUserQuestions: ["wrench", "Asking clarifying questions", "Clarified requirements"],
  createScheduledJob: ["bell", "Scheduling task", "Scheduled task"],
  updateScheduledJob: ["bell", "Updating schedule", "Updated schedule"],
  listScheduledJobs: ["bell", "Checking schedules", "Checked schedules"],
  getScheduledRun: ["bell", "Reading scheduled update", "Read scheduled update"],
  toggleScheduledJob: ["bell", "Updating schedule", "Updated schedule"],
};

function isToolRunning(state: string | undefined, output: unknown): boolean {
  if (state === "input-streaming" || state === "input-available") return true;
  if (state === "output-available" || state === "output-error") return false;
  return output === undefined;
}

function humanizeToolName(toolName: string): string {
  const cleaned = toolName
    .replace(/^COMPOSIO_/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim()
    .toLowerCase();
  return cleaned ? cleaned[0].toUpperCase() + cleaned.slice(1) : "Action";
}

function formatStepSummary(step: AgentStepItem): string {
  return step.target ? `${step.label} ${step.target.label}` : step.label;
}

function buildStep(
  id: string,
  toolName: string,
  args: Record<string, any>,
  r: Record<string, any>,
  isRunning: boolean,
  failed: boolean,
): AgentStepItem {
  const ready = !isRunning && !failed;
  const noteId: string | undefined = ready ? r.note?.id || r.noteId || args.noteId : undefined;
  const noteTitle: string | undefined = r.note?.title || r.title || args.title;

  if (toolName === "searchNotes") {
    const query = typeof args.query === "string" ? args.query : "";
    const notes = (r.notes || []) as { id: string; title: string; folderName?: string }[];
    return {
      id,
      icon: "search",
      isRunning,
      label: isRunning
        ? query
          ? `Searching notes for "${query}"`
          : "Searching notes"
        : `Searched notes · ${r.count ?? notes.length} found`,
      sources: notes.map((n, idx) => ({
        key: `${n.id}-${idx}`,
        title: n.title || "Untitled Note",
        subtitle: n.folderName,
        noteId: n.id,
      })),
    };
  }

  if (toolName === "webSearch") {
    const query = typeof args.query === "string" ? args.query : "";
    const hits = (r.results || []) as { title: string; url: string }[];
    return {
      id,
      icon: "globe",
      isRunning,
      label: isRunning
        ? query
          ? `Searching web for "${query}"`
          : "Searching web"
        : `Searched web · ${hits.length} source${hits.length === 1 ? "" : "s"}`,
      sources: hits.map((hit, idx) => ({
        key: `${hit.url}-${idx}`,
        title: hit.title || hit.url,
        url: hit.url,
      })),
    };
  }

  if (toolName === "readWebPage") {
    const url = typeof (r.url || args.url) === "string" ? String(r.url || args.url) : undefined;
    const title = r.title || url;
    return {
      id,
      icon: "globe",
      isRunning,
      label: isRunning ? "Reading web page" : "Read",
      target: ready && url ? { kind: "url", url, label: title || url } : undefined,
    };
  }

  if (toolName === "getNoteDetails") {
    return {
      id,
      icon: "file",
      isRunning,
      label: isRunning ? "Reading note" : "Read",
      target: noteId ? { kind: "note", id: noteId, label: noteTitle || "note" } : undefined,
    };
  }

  if (toolName === "createNote" || toolName === "updateNote" || toolName === "organizeNote") {
    const verb =
      toolName === "createNote"
        ? ["Creating note", "Created note"]
        : toolName === "organizeNote"
          ? ["Organizing note", "Organized note"]
          : ["Updating note", "Updated note"];
    return {
      id,
      icon: toolName === "organizeNote" ? "folder" : "file",
      isRunning,
      label: isRunning ? verb[0] : failed ? "Failed to update note" : verb[1],
      target: noteId && noteTitle ? { kind: "note", id: noteId, label: noteTitle } : undefined,
    };
  }

  if (toolName === "createFolder" || toolName === "updateFolder") {
    const folderId: string | undefined = ready ? r.folder?.id || r.folderId || args.folderId : undefined;
    const name: string | undefined = r.folder?.name || r.name || args.name;
    const verb = toolName === "createFolder" ? ["Creating folder", "Created folder"] : ["Updating folder", "Updated folder"];
    return {
      id,
      icon: "folder",
      isRunning,
      label: isRunning ? verb[0] : verb[1],
      target: folderId && name ? { kind: "folder", id: folderId, label: name } : undefined,
    };
  }

  if (toolName === "setReminder") {
    const first = Array.isArray(r.reminders) ? r.reminders[0] : r.reminder;
    const reminderId: string | undefined = ready ? first?.id || r.reminderId : undefined;
    const title: string | undefined =
      first?.title || args.reminders?.[0]?.title || args.title;
    return {
      id,
      icon: "bell",
      isRunning,
      label: isRunning ? "Setting reminder" : "Set reminder",
      target: reminderId ? { kind: "reminder", id: reminderId, label: title || "reminder" } : undefined,
    };
  }

  const meta = STEP_META[toolName];
  if (meta) {
    return {
      id,
      icon: meta[0],
      isRunning,
      label: isRunning ? meta[1] : meta[2],
      target:
        (meta[0] === "file" || toolName === "attachImage") && noteId && noteTitle
          ? { kind: "note", id: noteId, label: noteTitle }
          : undefined,
    };
  }

  const readable = humanizeToolName(toolName);
  return {
    id,
    icon: "wrench",
    isRunning,
    label: isRunning ? `Running ${readable}` : readable,
  };
}

export function parseAssistantMessage(message: UIMessage): ParsedAssistantMessage {
  const parts = Array.isArray(message.parts) ? message.parts : [];
  const textChunks: string[] = [];
  const steps: AgentStepItem[] = [];
  const artifacts: ChatArtifact[] = [];

  parts.forEach((rawPart, idx) => {
    const part = rawPart as Record<string, unknown>;
    if (part.type === "text" && typeof part.text === "string" && part.text) {
      textChunks.push(part.text);
      return;
    }

    if (typeof part.type !== "string") return;
    const isDynamic = part.type === "dynamic-tool";
    if (!isDynamic && !part.type.startsWith("tool-")) return;

    const toolName = isDynamic
      ? (part.toolName as string) || "externalTool"
      : part.type.slice("tool-".length);
    const id = (part.toolCallId as string) || `${message.id}-tool-${idx}`;
    const args = (part.input ?? {}) as Record<string, any>;
    const r = (part.output ?? {}) as Record<string, any>;
    const state = part.state as string | undefined;
    const isRunning = isToolRunning(state, part.output);
    const failed = state === "output-error" || r.ok === false;

    steps.push(buildStep(id, toolName, args, r, isRunning, failed));

    if (toolName === "generateImageKeen") {
      artifacts.push({
        kind: "image",
        id,
        url: typeof r.url === "string" ? r.url : undefined,
        description: String(r.description || args.description || "Generated image"),
        isRunning,
        error: failed ? String(r.error || "Failed to generate image") : undefined,
      });
    }

    if (
      (toolName === "createScheduledJob" ||
        toolName === "updateScheduledJob" ||
        (toolName === "toggleScheduledJob" &&
          (r.action === "pause" || r.action === "resume"))) &&
      !isRunning &&
      !failed &&
      r.job?.id
    ) {
      const status = String(r.job.status || "active");
      artifacts.push({
        kind: "schedule",
        id,
        jobId: String(r.job.id),
        title: String(r.job.title || args.title || "Scheduled task"),
        subtitle:
          status === "paused" ? "Paused" : String(r.subtitle || ""),
        status,
      });
    }
  });

  const running = [...steps].reverse().find((s) => s.isRunning);
  const summary =
    steps.length === 0
      ? ""
      : running
        ? `${running.label}…`
        : steps.length === 1
          ? formatStepSummary(steps[0])
          : `${formatStepSummary(steps[steps.length - 1])} · ${steps.length} steps`;

  return {
    steps,
    summary,
    text: textChunks.join("\n\n").trim(),
    artifacts,
  };
}

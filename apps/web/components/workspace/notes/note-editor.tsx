"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Archive, ArrowLeft, Pin, Plus, Trash2, X } from "lucide-react";

import { useFolders } from "@/lib/api/folders.api";
import { useDeleteNote, useUpdateNote } from "@/lib/api/notes.api";
import {
  useUpdateUserSettings,
  useUserSettings,
} from "@/lib/api/user-settings.api";
import type { NoteDetail } from "@/lib/api/schemas";
import {
  resolveEffectiveBackground,
  type BackgroundSettings,
  type NoteSettings,
} from "@repo/types";
import { BlockCanvas } from "./blocks/block-canvas";
import { ShareNoteSheet } from "./share-note-sheet";
import {
  NoteBackgroundLayer,
  NoteBackgroundPicker,
} from "./note-background-picker";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface NoteEditorProps {
  note: NoteDetail;
  backHref?: string;
  backLabel?: string;
  extraActions?: React.ReactNode;
}

export function NoteEditor({
  note,
  backHref = "/app/notes",
  backLabel = "All Notes",
  extraActions,
}: NoteEditorProps) {
  const router = useRouter();
  const { data: folders = [] } = useFolders();
  const { data: userSettingsRecord } = useUserSettings();
  const updateUserSettings = useUpdateUserSettings();
  const updateNote = useUpdateNote();
  const deleteNote = useDeleteNote();

  const [titleDraft, setTitleDraft] = React.useState<string | null>(null);
  const [contentDraft, setContentDraft] = React.useState<string | null>(null);
  const [tagDraft, setTagDraft] = React.useState("");
  const contentRef = React.useRef<HTMLTextAreaElement | null>(null);
  const title = titleDraft ?? note.title;
  const content = contentDraft ?? note.content;
  const effectiveBackground = resolveEffectiveBackground(
    note.settings,
    userSettingsRecord,
  );

  React.useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(120, el.scrollHeight)}px`;
  }, [content]);

  function commitTitle() {
    if (titleDraft === null) return;
    const trimmed = titleDraft.trim() || "Untitled";
    setTitleDraft(null);
    if (trimmed !== note.title) {
      updateNote.mutate(
        { id: note.id, dto: { title: trimmed } },
        { onError: () => toast.error("Failed to update title") },
      );
    }
  }

  function commitContent() {
    if (contentDraft === null) return;
    const next = contentDraft;
    setContentDraft(null);
    if (next !== note.content) {
      updateNote.mutate(
        { id: note.id, dto: { content: next } },
        { onError: () => toast.error("Failed to update content") },
      );
    }
  }

  function handleFolderChange(folderId: string) {
    updateNote.mutate(
      { id: note.id, dto: { folderId: folderId || null } },
      {
        onSuccess: () => toast.success("Folder updated"),
        onError: () => toast.error("Failed to move note"),
      },
    );
  }

  function handleAddTag(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = tagDraft.trim().replace(/^#/, "").toLowerCase();
    if (!cleaned || note.tags.includes(cleaned)) {
      setTagDraft("");
      return;
    }
    updateNote.mutate(
      { id: note.id, dto: { tags: [...note.tags, cleaned] } },
      {
        onSuccess: () => setTagDraft(""),
        onError: () => toast.error("Failed to add tag"),
      },
    );
  }

  function handleRemoveTag(tag: string) {
    updateNote.mutate(
      { id: note.id, dto: { tags: note.tags.filter((t) => t !== tag) } },
      { onError: () => toast.error("Failed to remove tag") },
    );
  }

  function handleUpdateNoteBackground(nextBackground: BackgroundSettings | null) {
    const nextSettings: NoteSettings | null = nextBackground
      ? { ...(note.settings ?? {}), background: nextBackground }
      : (() => {
          if (!note.settings) return null;
          const { background: _removed, ...rest } = note.settings;
          return Object.keys(rest).length > 0 ? rest : null;
        })();
    updateNote.mutate(
      {
        id: note.id,
        dto: { settings: nextSettings as Record<string, unknown> | null },
      },
      { onError: () => toast.error("Failed to update background") },
    );
  }

  function handleUpdateAppBackground(nextBackground: BackgroundSettings) {
    updateUserSettings.mutate(
      { background: nextBackground },
      { onError: () => toast.error("Failed to update app background") },
    );
  }

  async function handleDelete() {
    try {
      await deleteNote.mutateAsync(note.id);
      toast.success("Note deleted");
      router.push(backHref);
    } catch {
      toast.error("Failed to delete note");
    }
  }

  return (
    <div className="relative flex-1 min-h-full w-full">
      <NoteBackgroundLayer background={effectiveBackground} />
      <div className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-8 sm:py-8 space-y-6">
        {/* Top toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            <span>{backLabel}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted-foreground">
              {updateNote.isPending ? "Saving…" : "Saved"}
            </span>

            <Select
              value={note.folderId ?? "__none__"}
              onValueChange={(val) =>
                handleFolderChange(!val || val === "__none__" ? "" : val)
              }
            >
              <SelectTrigger size="sm" aria-label="Assign folder" className="text-xs min-w-[120px]">
                <SelectValue>
                  {folders.find((f) => f.id === note.folderId)?.name ?? "No folder"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="__none__">No folder</SelectItem>
                {folders.map((folder) => (
                  <SelectItem key={folder.id} value={folder.id}>
                    {folder.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                const nextPinned = !note.isPinned;
                updateNote.mutate(
                  { id: note.id, dto: { isPinned: nextPinned } },
                  {
                    onSuccess: () =>
                      toast.success(nextPinned ? "Note pinned" : "Note unpinned"),
                    onError: () => toast.error("Failed to update pin"),
                  },
                );
              }}
              aria-label={note.isPinned ? "Unpin note" : "Pin note"}
              className={`size-8 ${note.isPinned ? "text-primary" : "text-muted-foreground"}`}
            >
              <Pin className="size-3.5" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                const nextArchived = !note.isArchived;
                updateNote.mutate(
                  { id: note.id, dto: { isArchived: nextArchived } },
                  {
                    onSuccess: () =>
                      toast.success(
                        nextArchived ? "Note archived" : "Note unarchived",
                      ),
                    onError: () => toast.error("Failed to update archive status"),
                  },
                );
              }}
              aria-label={note.isArchived ? "Unarchive note" : "Archive note"}
              className={`size-8 ${note.isArchived ? "text-primary" : "text-muted-foreground"}`}
            >
              <Archive className="size-3.5" />
            </Button>

            <NoteBackgroundPicker
              noteSettings={note.settings}
              userSettings={userSettingsRecord}
              onUpdateNoteBackground={handleUpdateNoteBackground}
              onUpdateAppBackground={handleUpdateAppBackground}
            />

            <ShareNoteSheet
              noteId={note.id}
              isLockedFolder={Boolean(
                folders.find((f) => f.id === note.folderId)?.isLocked,
              )}
            />

            {extraActions}

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void handleDelete()}
              disabled={deleteNote.isPending}
              aria-label="Delete note"
              className="size-8 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        </div>

      {/* Title & Clean Inline Tags */}
      <div className="space-y-3">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
            }
          }}
          placeholder="Untitled"
          maxLength={255}
          className="w-full bg-transparent font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground outline-none placeholder:text-muted-foreground/40"
        />

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
          {note.tags.map((tag) => (
            <span
              key={tag}
              className="group/tag inline-flex items-center gap-1 font-mono text-muted-foreground"
            >
              <span>#{tag}</span>
              <button
                type="button"
                onClick={() => handleRemoveTag(tag)}
                aria-label={`Remove tag ${tag}`}
                className="opacity-0 group-hover/tag:opacity-100 hover:text-destructive transition-opacity cursor-pointer"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}

          <form onSubmit={handleAddTag} className="inline-flex items-center">
            <input
              type="text"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              placeholder="+ add tag"
              className="w-24 bg-transparent font-mono text-xs text-foreground outline-none placeholder:text-muted-foreground/50"
            />
            {tagDraft.trim() && (
              <button
                type="submit"
                aria-label="Add tag"
                className="text-primary hover:opacity-80 cursor-pointer"
              >
                <Plus className="size-3" />
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Always-visible primary note content */}
      <div>
        <textarea
          ref={contentRef}
          value={content}
          onChange={(e) => setContentDraft(e.target.value)}
          onBlur={commitContent}
          placeholder="Start writing..."
          rows={5}
          aria-label="Note content"
          className="w-full min-h-[120px] resize-none overflow-hidden bg-transparent text-[15px] leading-relaxed text-foreground/95 outline-none placeholder:text-muted-foreground/45"
        />
      </div>

        {/* Block Canvas */}
        <BlockCanvas
          noteId={note.id}
          blocks={note.blocks}
        />
      </div>
    </div>
  );
}

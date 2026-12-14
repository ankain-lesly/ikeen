"use client";

import * as React from "react";
import toast from "react-hot-toast";
import {
  Copy,
  ExternalLink,
  FileText,
  Headphones,
  Image as ImageIcon,
  Images,
  Loader2,
  Search,
  Upload,
  X,
} from "lucide-react";
import {
  classifyMediaKind,
  formatFileSize,
  type LibraryFilter,
  type UserMediaItem,
} from "@repo/types";
import { formatDate } from "@repo/utils";

import { useInfiniteUserMedia, useUploadMedia } from "@/lib/api/media.api";
import { useUpdateUserSettings } from "@/lib/api/user-settings.api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

const FILTER_TABS: { key: LibraryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "image", label: "Images" },
  { key: "audio", label: "Audio" },
  { key: "file", label: "Files" },
];

export default function LibraryPage() {
  const [filter, setFilter] = React.useState<LibraryFilter>("all");
  const [search, setSearch] = React.useState("");
  const [selected, setSelected] = React.useState<UserMediaItem | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteUserMedia();
  const uploadMedia = useUploadMedia();
  const updateUserSettings = useUpdateUserSettings();

  const allItems = React.useMemo(
    () => data?.pages.flatMap((p) => p.data ?? []) ?? [],
    [data],
  );
  const totalCount = data?.pages[0]?.meta?.total ?? allItems.length;

  const filteredItems = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      const kind = classifyMediaKind(item.mimeType);
      if (filter !== "all" && kind !== filter) return false;
      if (!q) return true;
      const name = (item.originalFilename || item.filename || "").toLowerCase();
      return name.includes(q);
    });
  }, [allItems, filter, search]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await uploadMedia.mutateAsync({ file, folder: "library" });
      toast.success("Uploaded to Library");
    } catch {
      toast.error("Failed to upload file");
    }
  }

  async function handleCopyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Failed to copy link");
    }
  }

  function handleSetAsBackground(item: UserMediaItem) {
    updateUserSettings.mutate(
      { background: { type: "image", value: item.url, opacity: 0.55 } },
      {
        onSuccess: () => toast.success("App background updated"),
        onError: () => toast.error("Failed to set background"),
      },
    );
  }

  const selectedKind = selected ? classifyMediaKind(selected.mimeType) : null;
  const isGridMode = filter === "all" || filter === "image";

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Library
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {totalCount} {totalCount === 1 ? "asset" : "assets"} across your
            notes, uploads, and AI creations
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={uploadMedia.isPending}
            onClick={() => fileInputRef.current?.click()}
            className="gap-1.5"
          >
            {uploadMedia.isPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Upload className="size-3.5" />
            )}
            <span>{uploadMedia.isPending ? "Uploading…" : "Upload"}</span>
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,audio/*,.pdf,.txt,.md,.doc,.docx,.csv,.json"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by filename..."
            className="h-8 pl-8 pr-8 text-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
          <p className="text-sm text-muted-foreground">
            Failed to load your Library.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-20 text-center">
          <Images className="size-8 text-muted-foreground/50" />
          <p className="text-sm font-medium text-foreground">No assets found</p>
          <p className="text-xs text-muted-foreground">
            Upload photos, audio, or files to populate your Library.
          </p>
        </div>
      ) : isGridMode ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filteredItems.map((item) => {
            const kind = classifyMediaKind(item.mimeType);
            const displayName = item.originalFilename || item.filename;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item)}
                className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-muted/30 text-left transition-colors hover:border-primary/60 cursor-pointer"
              >
                {kind === "image" ? (
                  <img
                    src={item.url}
                    alt={displayName}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-3">
                    {kind === "audio" ? (
                      <Headphones className="size-6 text-primary" />
                    ) : (
                      <FileText className="size-6 text-muted-foreground" />
                    )}
                    <span className="line-clamp-2 text-center text-[11px] font-medium text-muted-foreground">
                      {displayName}
                    </span>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2.5 py-2 opacity-0 transition-opacity group-hover:opacity-100">
                  <p className="truncate text-[11px] font-medium text-white">
                    {displayName}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="divide-y divide-border/70 rounded-xl border border-border bg-card">
          {filteredItems.map((item) => {
            const kind = classifyMediaKind(item.mimeType);
            const displayName = item.originalFilename || item.filename;
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <button
                  type="button"
                  onClick={() => setSelected(item)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                >
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40">
                    {kind === "audio" ? (
                      <Headphones className="size-4 text-primary" />
                    ) : (
                      <FileText className="size-4 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {displayName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatFileSize(item.size)} · {formatDate(item.createdAt)}
                    </p>
                  </div>
                </button>

                {kind === "audio" ? (
                  <audio
                    controls
                    preload="none"
                    src={item.url}
                    className="h-8 max-w-xs"
                  />
                ) : (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => void handleCopyUrl(item.url)}
                      aria-label="Copy link"
                      className="size-8"
                    >
                      <Copy className="size-3.5" />
                    </Button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                      aria-label="Open file"
                    >
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {hasNextPage && (
        <div className="flex justify-center pt-2">
          <Button
            variant="outline"
            size="sm"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {isFetchingNextPage ? "Loading…" : "Load More"}
          </Button>
        </div>
      )}

      {/* Asset Preview Sheet */}
      <Sheet
        open={Boolean(selected)}
        onOpenChange={(open: boolean) => {
          if (!open) setSelected(null);
        }}
      >
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="truncate text-sm pr-6">
              {selected?.originalFilename || selected?.filename}
            </SheetTitle>
            {selected && (
              <SheetDescription className="text-xs">
                {selected.mimeType} · {formatFileSize(selected.size)} ·{" "}
                {formatDate(selected.createdAt)}
              </SheetDescription>
            )}
          </SheetHeader>

          {selected && (
            <div className="space-y-4 px-4 pb-6">
              {selectedKind === "image" ? (
                <div className="flex max-h-[60vh] items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/20">
                  <img
                    src={selected.url}
                    alt={selected.originalFilename || selected.filename}
                    className="max-h-[60vh] w-auto object-contain"
                  />
                </div>
              ) : selectedKind === "audio" ? (
                <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-muted/20 p-6">
                  <Headphones className="size-8 text-primary" />
                  <audio controls src={selected.url} className="w-full" />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-muted/20 p-8">
                  <FileText className="size-10 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    {selected.mimeType}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopyUrl(selected.url)}
                  className="gap-1.5 text-xs"
                >
                  <Copy className="size-3.5" />
                  Copy URL
                </Button>

                {selectedKind === "image" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={updateUserSettings.isPending}
                    onClick={() => handleSetAsBackground(selected)}
                    className="gap-1.5 text-xs"
                  >
                    <ImageIcon className="size-3.5" />
                    Set as App Background
                  </Button>
                )}

                <a
                  href={selected.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <ExternalLink className="size-3.5" />
                  Open
                </a>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

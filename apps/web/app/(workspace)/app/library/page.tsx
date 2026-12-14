"use client";

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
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
import { toast } from "sonner";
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
import { MasonryGrid } from "@/components/ui/masonry-grid";

const FILTER_TABS: { key: LibraryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "image", label: "Images" },
  { key: "audio", label: "Audio" },
  { key: "file", label: "Files" },
];

export default function LibraryPage() {
  const [filter, setFilter] = React.useState<LibraryFilter>("all");
  const [search, setSearch] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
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

  const selectedIndex = React.useMemo(
    () => (selectedId ? filteredItems.findIndex((i) => i.id === selectedId) : -1),
    [filteredItems, selectedId],
  );
  const selected = selectedIndex >= 0 ? filteredItems[selectedIndex] : null;
  const selectedKind = selected ? classifyMediaKind(selected.mimeType) : null;

  // Keyboard navigation for Lightbox
  React.useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedId(null);
      } else if (e.key === "ArrowRight" && selectedIndex < filteredItems.length - 1) {
        setSelectedId(filteredItems[selectedIndex + 1].id);
      } else if (e.key === "ArrowLeft" && selectedIndex > 0) {
        setSelectedId(filteredItems[selectedIndex - 1].id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, selectedIndex, filteredItems]);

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

  const isMasonryMode = filter === "all" || filter === "image";

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-8 space-y-6">
      {/* Single Quiet Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-3">
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-baseline gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              Library
            </h1>
            {totalCount > 0 && (
              <span className="text-xs font-mono text-muted-foreground">
                {totalCount}
              </span>
            )}
          </div>

          <nav className="flex items-center gap-4" aria-label="Filter library">
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`relative pb-1 text-xs transition-colors cursor-pointer ${
                    active
                      ? "font-medium text-foreground after:absolute after:inset-x-0 after:-bottom-[13px] after:h-[1.5px] after:bg-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="h-8 pl-8 pr-7 text-xs bg-transparent border-transparent hover:border-border/60 focus-visible:border-border"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploadMedia.isPending}
            onClick={() => fileInputRef.current?.click()}
            className="h-8 gap-1.5 text-xs"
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
      </header>

      {/* Content */}
      {isLoading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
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
        <div className="flex flex-col items-center justify-center gap-2 py-24 text-center">
          <Images className="size-7 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">No assets found</p>
        </div>
      ) : isMasonryMode ? (
        <MasonryGrid
          items={filteredItems}
          keyExtractor={(item) => item.id}
          className="columns-2 gap-2.5 sm:columns-3 lg:columns-4 xl:columns-5"
          itemClassName="mb-2.5"
          renderItem={(item) => {
            const kind = classifyMediaKind(item.mimeType);
            const displayName = item.originalFilename || item.filename;
            return (
              <div
                role="button"
                tabIndex={0}
                onClick={() => setSelectedId(item.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(item.id);
                  }
                }}
                className="group relative overflow-hidden rounded-lg bg-muted/30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {kind === "image" ? (
                  <img
                    src={item.url}
                    alt={displayName}
                    loading="lazy"
                    className="block w-full h-auto transition-opacity duration-200 group-hover:opacity-95"
                  />
                ) : (
                  <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 p-4">
                    {kind === "audio" ? (
                      <Headphones className="size-5 text-primary" />
                    ) : (
                      <FileText className="size-5 text-muted-foreground" />
                    )}
                    <span className="line-clamp-2 text-center text-xs text-muted-foreground">
                      {displayName}
                    </span>
                  </div>
                )}

                {/* Subtle hover bar */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-2.5 py-2 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="truncate text-[11px] font-medium text-white">
                    {displayName}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleCopyUrl(item.url);
                    }}
                    title="Copy URL"
                    className="pointer-events-auto shrink-0 rounded p-1 text-white/80 hover:bg-white/15 hover:text-white"
                  >
                    <Copy className="size-3" />
                  </button>
                </div>
              </div>
            );
          }}
        />
      ) : (
        <div className="divide-y divide-border/50">
          {filteredItems.map((item) => {
            const kind = classifyMediaKind(item.mimeType);
            const displayName = item.originalFilename || item.filename;
            return (
              <div
                key={item.id}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between hover:bg-muted/20 px-2 -mx-2 rounded-md transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                >
                  {kind === "audio" ? (
                    <Headphones className="size-4 shrink-0 text-primary" />
                  ) : (
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-foreground">
                      {displayName}
                    </p>
                    <p className="text-xs font-mono text-muted-foreground">
                      {formatFileSize(item.size)} · {formatDate(item.createdAt)}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {kind === "audio" && (
                    <audio controls src={item.url} className="h-8 max-w-[220px]" />
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleCopyUrl(item.url)}
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <Copy className="size-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasNextPage && (
        <div className="flex justify-center pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            {isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        </div>
      )}

      {/* Centered Backdrop Lightbox */}
      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedId(null)}
          className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur-sm"
        >
          {/* Quiet Top Action Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-4 px-5 py-3.5 text-white"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {selected.originalFilename || selected.filename}
              </p>
              <p className="text-xs font-mono text-white/60">
                {selected.mimeType} · {formatFileSize(selected.size)} ·{" "}
                {formatDate(selected.createdAt)}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {selectedKind === "image" && (
                <button
                  type="button"
                  disabled={updateUserSettings.isPending}
                  onClick={() => handleSetAsBackground(selected)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <ImageIcon className="size-3.5" />
                  <span className="hidden sm:inline">Set Background</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleCopyUrl(selected.url)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <Copy className="size-3.5" />
                <span className="hidden sm:inline">Copy Link</span>
              </button>

              <a
                href={selected.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs text-white/80 hover:bg-white/10 hover:text-white"
              >
                <ExternalLink className="size-3.5" />
                <span className="hidden sm:inline">Open</span>
              </a>

              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close"
                className="inline-flex size-8 items-center justify-center rounded-md text-white/80 hover:bg-white/10 hover:text-white cursor-pointer ml-1"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* Stage */}
          <div className="relative flex-1 flex items-center justify-center px-12 pb-8 min-h-0">
            {selectedIndex > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId(filteredItems[selectedIndex - 1].id);
                }}
                aria-label="Previous asset"
                className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex size-9 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <ChevronLeft className="size-5" />
              </button>
            )}

            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-full max-w-full flex items-center justify-center"
            >
              {selectedKind === "image" ? (
                <img
                  src={selected.url}
                  alt={selected.originalFilename || selected.filename}
                  className="max-h-[82vh] max-w-[88vw] rounded object-contain"
                />
              ) : selectedKind === "audio" ? (
                <div className="flex w-80 sm:w-96 flex-col items-center gap-4 rounded-xl bg-white/10 p-8 text-white">
                  <Headphones className="size-10 text-white/90" />
                  <audio controls src={selected.url} className="w-full" />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 rounded-xl bg-white/10 px-10 py-8 text-white">
                  <FileText className="size-10 text-white/80" />
                  <p className="text-sm font-medium">
                    {selected.originalFilename || selected.filename}
                  </p>
                  <p className="text-xs font-mono text-white/60">
                    {selected.mimeType}
                  </p>
                </div>
              )}
            </div>

            {selectedIndex < filteredItems.length - 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId(filteredItems[selectedIndex + 1].id);
                }}
                aria-label="Next asset"
                className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex size-9 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <ChevronRight className="size-5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

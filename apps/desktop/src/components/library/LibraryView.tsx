import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  ExternalLink,
  File,
  FileText,
  Headphones,
  Image as ImageIcon,
  Images,
  Loader2,
  Play,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { isTauri } from "@tauri-apps/api/core";
import {
  classifyMediaKind,
  formatFileSize,
  getAvailableMediaFilters,
  groupMediaByDate,
  type LibraryFilter,
  type UserMediaItem,
} from "@repo/types";
import { formatDate } from "@repo/utils";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AppSidebarTrigger } from "@/components/layout/AppSidebar";
import { useAuthStore } from "@/stores/use-auth-store";
import { updateUserSettings } from "@/lib/queries/user-settings";
import { fetchUserMediaPage, uploadLibraryFile } from "@/lib/api/media-api";
import { cn } from "@/lib/utils";

interface LibraryViewProps {
  onOpenAuth?: () => void;
}

export function LibraryView({ onOpenAuth }: LibraryViewProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [items, setItems] = useState<UserMediaItem[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const flashStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage((prev) => (prev === msg ? null : prev)), 2500);
  }, []);

  const loadPage = useCallback(
    async (targetPage: number, append: boolean) => {
      if (!isAuthenticated) return;
      if (append) setIsLoadingMore(true);
      else setIsLoading(true);
      setError(null);

      try {
        const res = await fetchUserMediaPage(targetPage);
        setItems((prev) => (append ? [...prev, ...(res.data ?? [])] : (res.data ?? [])));
        setPage(res.meta?.currentPage ?? targetPage);
        setLastPage(res.meta?.lastPage ?? targetPage);
        setTotal(res.meta?.total ?? (res.data?.length ?? 0));
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load Library");
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [isAuthenticated],
  );

  useEffect(() => {
    if (isAuthenticated) {
      void loadPage(1, false);
    } else {
      setItems([]);
      setTotal(0);
      setSelectedId(null);
    }
  }, [isAuthenticated, loadPage]);

  // Automatic infinite scroll via IntersectionObserver
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || page >= lastPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && page < lastPage && !isLoadingMore && !isLoading) {
          void loadPage(page + 1, true);
        }
      },
      { rootMargin: "280px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [page, lastPage, isLoadingMore, isLoading, loadPage]);

  const availableFilters = useMemo(
    () => getAvailableMediaFilters(items),
    [items],
  );

  const activeFilter: LibraryFilter =
    availableFilters.some((tab) => tab.key === filter) ? filter : "all";

  const filteredItems = useMemo(() => {
    if (activeFilter === "all") return items;
    return items.filter(
      (item) => classifyMediaKind(item.mimeType) === activeFilter,
    );
  }, [items, activeFilter]);

  const dateSections = useMemo(
    () => groupMediaByDate(filteredItems),
    [filteredItems],
  );

  const selectedIndex = useMemo(
    () => (selectedId ? filteredItems.findIndex((i) => i.id === selectedId) : -1),
    [filteredItems, selectedId],
  );
  const selected = selectedIndex >= 0 ? filteredItems[selectedIndex] : null;
  const selectedKind = selected ? classifyMediaKind(selected.mimeType) : null;

  const handleCopyUrl = useCallback(
    async (url: string) => {
      try {
        await navigator.clipboard.writeText(url);
        flashStatus("Link copied");
      } catch {
        flashStatus("Failed to copy link");
      }
    },
    [flashStatus],
  );

  // Keyboard-first navigation for Split Inspector
  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      if (e.key === "Escape") {
        setSelectedId(null);
      } else if ((e.key === "ArrowRight" || e.key === "ArrowDown") && selectedIndex < filteredItems.length - 1) {
        e.preventDefault();
        setSelectedId(filteredItems[selectedIndex + 1].id);
      } else if ((e.key === "ArrowLeft" || e.key === "ArrowUp") && selectedIndex > 0) {
        e.preventDefault();
        setSelectedId(filteredItems[selectedIndex - 1].id);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c") {
        const selection = window.getSelection()?.toString();
        if (!selection) {
          e.preventDefault();
          void handleCopyUrl(selected.url);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, selectedIndex, filteredItems, handleCopyUrl]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setIsUploading(true);
      await uploadLibraryFile(file);
      flashStatus("Uploaded");
      await loadPage(1, false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  const handleOpenExternal = async (url: string) => {
    if (isTauri()) {
      await openUrl(url).catch(() => {});
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const handleSetAsBackground = async (item: UserMediaItem) => {
    await updateUserSettings({
      background: { type: "image", value: item.url, opacity: 0.55 },
    });
    flashStatus("App background updated");
  };

  const isMasonryMode =
    activeFilter === "all" ||
    activeFilter === "image" ||
    activeFilter === "video";

  return (
    <main className="h-full w-full flex flex-col bg-background overflow-hidden min-h-0">
      {/* Single h-14 Toolbar */}
      <header className="h-14 px-5 border-b border-border flex items-center justify-between gap-4 shrink-0 select-none">
        <div className="flex items-center gap-5 min-w-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <AppSidebarTrigger />
            <h1 className="text-sm font-semibold text-foreground leading-none">
              Library
            </h1>
            {isAuthenticated && total > 0 && (
              <span className="text-[11px] font-mono text-muted-foreground">
                {total}
              </span>
            )}
          </div>

          {isAuthenticated && availableFilters.length > 0 && (
            <nav className="flex items-center gap-3.5" aria-label="Filter library">
              {availableFilters.map((tab) => {
                const active = activeFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilter(tab.key)}
                    className={cn(
                      "text-xs transition-colors cursor-pointer",
                      active
                        ? "text-foreground font-medium"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {statusMessage && (
            <span className="text-xs text-muted-foreground font-mono">
              {statusMessage}
            </span>
          )}
          {isAuthenticated && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => void loadPage(1, false)}
                disabled={isLoading}
                title="Refresh"
                className="text-muted-foreground hover:text-foreground"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", isLoading && "animate-spin")} />
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="h-7 text-xs gap-1.5"
              >
                {isUploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {isUploading ? "Uploading..." : "Upload"}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                onChange={(e) => void handleUpload(e)}
                className="hidden"
              />
            </>
          )}
        </div>
      </header>

      {!isAuthenticated ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
          <Images className="w-7 h-7 text-muted-foreground/40" />
          <p className="text-sm font-medium text-foreground">
            Sign in to view your Library
          </p>
          {onOpenAuth && (
            <Button size="sm" variant="outline" onClick={onOpenAuth} className="h-7 text-xs">
              Sign In
            </Button>
          )}
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Canvas: Asset Browser */}
          <ScrollArea className="flex-1 min-h-0">
            <div className="p-5">
              {isLoading && items.length === 0 ? (
                <div className="flex items-center justify-center py-24">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              ) : error ? (
                <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
                  <p className="text-xs text-muted-foreground">{error}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void loadPage(1, false)}
                    className="h-7 text-xs"
                  >
                    Retry
                  </Button>
                </div>
              ) : dateSections.length === 0 && !isLoadingMore ? (
                <div className="flex flex-col items-center justify-center gap-2 py-24 text-center">
                  <Images className="w-7 h-7 text-muted-foreground/40" />
                  <p className="text-xs text-muted-foreground">No assets found</p>
                </div>
              ) : (
                <div className="space-y-7">
                  {dateSections.map((section) => (
                    <section key={section.key} className="space-y-2.5">
                      <h2 className="text-[11px] font-medium tracking-wide text-muted-foreground">
                        {section.label}
                      </h2>

                      {isMasonryMode ? (
                        <div
                          className={cn(
                            "gap-2.5",
                            selected
                              ? "columns-2 lg:columns-3 xl:columns-4"
                              : "columns-2 md:columns-3 lg:columns-4 xl:columns-5",
                          )}
                        >
                          {section.items.map((item) => {
                            const kind = classifyMediaKind(item.mimeType);
                            const displayName = item.originalFilename || item.filename;
                            const isSelected = selected?.id === item.id;

                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setSelectedId(item.id)}
                                className={cn(
                                  "group relative mb-2.5 block w-full break-inside-avoid overflow-hidden rounded-md border border-border/60 bg-muted/25 text-left transition-all cursor-pointer",
                                  isSelected && "ring-2 ring-foreground/80 border-transparent",
                                )}
                              >
                                {kind === "image" ? (
                                  <img
                                    src={item.url}
                                    alt={displayName}
                                    loading="lazy"
                                    className="block w-full h-auto"
                                  />
                                ) : kind === "video" ? (
                                  <div className="relative bg-black/80">
                                    <video
                                      src={item.url}
                                      muted
                                      playsInline
                                      preload="metadata"
                                      className="block w-full h-auto"
                                    />
                                    <span className="pointer-events-none absolute top-2 right-2 inline-flex size-6 items-center justify-center rounded-full bg-black/60 text-white">
                                      <Play className="w-3 h-3 fill-current" />
                                    </span>
                                  </div>
                                ) : (
                                  <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 p-3">
                                    {kind === "audio" ? (
                                      <Headphones className="w-5 h-5 text-muted-foreground" />
                                    ) : kind === "document" ? (
                                      <FileText className="w-5 h-5 text-muted-foreground" />
                                    ) : (
                                      <File className="w-5 h-5 text-muted-foreground" />
                                    )}
                                    <span className="line-clamp-2 text-center text-[11px] text-muted-foreground">
                                      {displayName}
                                    </span>
                                  </div>
                                )}
                                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 py-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                                  <p className="truncate text-[11px] font-medium text-white">
                                    {displayName}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="divide-y divide-border/50 rounded-md border border-border/60 bg-card/30">
                          {section.items.map((item) => {
                            const kind = classifyMediaKind(item.mimeType);
                            const displayName = item.originalFilename || item.filename;
                            const isSelected = selected?.id === item.id;

                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setSelectedId(item.id)}
                                className={cn(
                                  "w-full flex items-center justify-between gap-4 px-3 py-2.5 text-left transition-colors cursor-pointer",
                                  isSelected ? "bg-muted/60" : "hover:bg-muted/25",
                                )}
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  {kind === "audio" ? (
                                    <Headphones className="w-4 h-4 shrink-0 text-muted-foreground" />
                                  ) : kind === "document" ? (
                                    <FileText className="w-4 h-4 shrink-0 text-muted-foreground" />
                                  ) : (
                                    <File className="w-4 h-4 shrink-0 text-muted-foreground" />
                                  )}
                                  <span className="truncate text-xs text-foreground">
                                    {displayName}
                                  </span>
                                </div>
                                <div className="flex items-center gap-4 shrink-0 text-[11px] font-mono text-muted-foreground">
                                  <span>{formatFileSize(item.size)}</span>
                                  <span>{formatDate(item.createdAt)}</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  ))}
                </div>
              )}

              <div ref={loadMoreRef} className="flex justify-center py-5">
                {isLoadingMore && (
                  <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                )}
              </div>
            </div>
          </ScrollArea>

          {/* Right Pane: Finder/Obsidian Split Inspector */}
          {selected && (
            <aside className="w-80 lg:w-96 border-l border-border bg-card/40 flex flex-col shrink-0 min-h-0">
              <div className="h-11 px-4 border-b border-border/60 flex items-center justify-between gap-2 shrink-0">
                <p className="truncate text-xs font-medium text-foreground">
                  {selected.originalFilename || selected.filename}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSelectedId(null)}
                  title="Close inspector (Esc)"
                  className="text-muted-foreground hover:text-foreground shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              </div>

              <ScrollArea className="flex-1 min-h-0">
                <div className="p-4 space-y-5">
                  {/* Preview Stage */}
                  {selectedKind === "image" ? (
                    <div className="flex max-h-72 items-center justify-center overflow-hidden rounded-md bg-muted/20">
                      <img
                        src={selected.url}
                        alt={selected.originalFilename || selected.filename}
                        className="max-h-72 w-full object-contain"
                      />
                    </div>
                  ) : selectedKind === "video" ? (
                    <div className="flex max-h-72 items-center justify-center overflow-hidden rounded-md bg-black">
                      <video
                        controls
                        playsInline
                        src={selected.url}
                        className="max-h-72 w-full"
                      />
                    </div>
                  ) : selectedKind === "audio" ? (
                    <div className="flex flex-col items-center gap-3 rounded-md bg-muted/20 p-5">
                      <Headphones className="w-7 h-7 text-muted-foreground" />
                      <audio controls src={selected.url} className="w-full h-9" />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 rounded-md bg-muted/20 p-8">
                      {selectedKind === "document" ? (
                        <FileText className="w-8 h-8 text-muted-foreground" />
                      ) : (
                        <File className="w-8 h-8 text-muted-foreground" />
                      )}
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {selected.mimeType}
                      </span>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-col gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleCopyUrl(selected.url)}
                      className="h-8 justify-between text-xs font-normal"
                    >
                      <span className="flex items-center gap-2">
                        <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                        Copy URL
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        ⌘C
                      </span>
                    </Button>

                    {selectedKind === "image" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleSetAsBackground(selected)}
                        className="h-8 justify-start gap-2 text-xs font-normal"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-muted-foreground" />
                        Set as App Background
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleOpenExternal(selected.url)}
                      className="h-8 justify-start gap-2 text-xs font-normal text-muted-foreground hover:text-foreground"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open in Browser
                    </Button>
                  </div>

                  {/* Quiet Monospace Metadata */}
                  <dl className="space-y-2.5 border-t border-border/60 pt-4 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Type</dt>
                      <dd className="font-mono text-[11px] text-foreground truncate">
                        {selected.mimeType}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Size</dt>
                      <dd className="font-mono text-[11px] text-foreground">
                        {formatFileSize(selected.size)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Added</dt>
                      <dd className="font-mono text-[11px] text-foreground">
                        {formatDate(selected.createdAt)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </ScrollArea>
            </aside>
          )}
        </div>
      )}
    </main>
  );
}

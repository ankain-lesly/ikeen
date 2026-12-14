import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  ExternalLink,
  FileText,
  Headphones,
  Image as ImageIcon,
  Images,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  X,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { isTauri } from "@tauri-apps/api/core";
import {
  classifyMediaKind,
  formatFileSize,
  type LibraryFilter,
  type UserMediaItem,
} from "@repo/types";
import { formatDate } from "@repo/utils";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AppSidebarTrigger } from "@/components/layout/AppSidebar";
import { useAuthStore } from "@/stores/use-auth-store";
import { updateUserSettings } from "@/lib/queries/user-settings";
import { fetchUserMediaPage, uploadLibraryFile } from "@/lib/api/media-api";

const FILTER_TABS: { key: LibraryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "image", label: "Images" },
  { key: "audio", label: "Audio" },
  { key: "file", label: "Files" },
];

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
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<UserMediaItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const flashStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage((prev) => (prev === msg ? null : prev)), 2500);
  }, []);

  const loadPage = useCallback(async (targetPage: number, append: boolean) => {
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
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      void loadPage(1, false);
    } else {
      setItems([]);
      setTotal(0);
    }
  }, [isAuthenticated, loadPage]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const kind = classifyMediaKind(item.mimeType);
      if (filter !== "all" && kind !== filter) return false;
      if (!q) return true;
      const name = (item.originalFilename || item.filename || "").toLowerCase();
      return name.includes(q);
    });
  }, [items, filter, search]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setIsUploading(true);
      await uploadLibraryFile(file);
      flashStatus("Uploaded to Library");
      await loadPage(1, false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      flashStatus("Link copied");
    } catch {
      flashStatus("Failed to copy link");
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

  const isGridMode = filter === "all" || filter === "image";
  const selectedKind = selected ? classifyMediaKind(selected.mimeType) : null;

  return (
    <main className="h-full w-full flex flex-col bg-background overflow-hidden min-h-0">
      {/* Header */}
      <header className="h-14 px-6 border-b border-border flex items-center justify-between gap-3 shrink-0 select-none">
        <div className="flex items-center gap-2.5">
          <AppSidebarTrigger />
          <div>
            <h1 className="text-sm font-semibold text-foreground leading-none">
              Library
            </h1>
            {isAuthenticated && (
              <p className="text-[11px] text-muted-foreground mt-1">
                {total} {total === 1 ? "asset" : "assets"}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {statusMessage && (
            <span className="text-xs text-[#39ff14]">{statusMessage}</span>
          )}
          {isAuthenticated && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => void loadPage(1, false)}
                disabled={isLoading}
                title="Refresh Library"
                className="text-muted-foreground hover:text-foreground"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="h-7 text-xs gap-1.5 bg-[#39ff14] text-black hover:bg-[#32e012] font-medium"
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
                accept="image/*,audio/*,.pdf,.txt,.md,.doc,.docx,.csv,.json"
                onChange={(e) => void handleUpload(e)}
                className="hidden"
              />
            </>
          )}
        </div>
      </header>

      {!isAuthenticated ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
          <Images className="w-8 h-8 text-muted-foreground/50" />
          <p className="text-sm font-medium text-foreground">
            Sign in to view your Library
          </p>
          <p className="text-xs text-muted-foreground max-w-xs">
            Your uploaded photos, voice recordings, files, and AI-generated images appear here.
          </p>
          {onOpenAuth && (
            <Button size="sm" variant="outline" onClick={onOpenAuth} className="h-7 text-xs">
              Sign In
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* Filter + Search Bar */}
          <div className="px-6 py-3 border-b border-border/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              {FILTER_TABS.map((tab) => {
                const active = filter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilter(tab.key)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                      active
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 w-3.5 h-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search filename..."
                className="h-7 pl-8 pr-7 text-xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <ScrollArea className="flex-1">
            <div className="p-6 space-y-4">
              {isLoading ? (
                <div className="flex items-center justify-center py-20">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              ) : error ? (
                <div className="flex flex-col items-center justify-center gap-2 py-20 text-center">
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
              ) : filteredItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-20 text-center">
                  <Images className="w-7 h-7 text-muted-foreground/40" />
                  <p className="text-xs font-medium text-foreground">
                    No assets found
                  </p>
                </div>
              ) : isGridMode ? (
                <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                  {filteredItems.map((item) => {
                    const kind = classifyMediaKind(item.mimeType);
                    const displayName = item.originalFilename || item.filename;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelected(item)}
                        className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-muted/20 text-left hover:border-primary/60 transition-colors"
                      >
                        {kind === "image" ? (
                          <img
                            src={item.url}
                            alt={displayName}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="h-full w-full flex flex-col items-center justify-center gap-1.5 p-2">
                            {kind === "audio" ? (
                              <Headphones className="w-5 h-5 text-[#39ff14]" />
                            ) : (
                              <FileText className="w-5 h-5 text-muted-foreground" />
                            )}
                            <span className="line-clamp-2 text-[10px] text-center text-muted-foreground">
                              {displayName}
                            </span>
                          </div>
                        )}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 py-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <p className="truncate text-[10px] text-white">
                            {displayName}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border bg-card">
                  {filteredItems.map((item) => {
                    const kind = classifyMediaKind(item.mimeType);
                    const displayName = item.originalFilename || item.filename;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => setSelected(item)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                        >
                          {kind === "audio" ? (
                            <Headphones className="w-4 h-4 text-[#39ff14] shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-foreground">
                              {displayName}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatFileSize(item.size)} · {formatDate(item.createdAt)}
                            </p>
                          </div>
                        </button>

                        {kind === "audio" ? (
                          <audio
                            controls
                            preload="none"
                            src={item.url}
                            className="h-7 max-w-[220px]"
                          />
                        ) : (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => void handleCopyUrl(item.url)}
                              title="Copy URL"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => void handleOpenExternal(item.url)}
                              title="Open externally"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {page < lastPage && (
                <div className="flex justify-center pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isLoadingMore}
                    onClick={() => void loadPage(page + 1, true)}
                    className="h-7 text-xs"
                  >
                    {isLoadingMore ? "Loading..." : "Load More"}
                  </Button>
                </div>
              )}
            </div>
          </ScrollArea>
        </>
      )}

      {/* Asset Preview Dialog */}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="max-w-xl bg-card text-card-foreground border-border">
          <DialogHeader>
            <DialogTitle className="truncate text-sm">
              {selected?.originalFilename || selected?.filename}
            </DialogTitle>
            {selected && (
              <DialogDescription className="text-xs">
                {selected.mimeType} · {formatFileSize(selected.size)} ·{" "}
                {formatDate(selected.createdAt)}
              </DialogDescription>
            )}
          </DialogHeader>

          {selected && (
            <div className="space-y-4">
              {selectedKind === "image" ? (
                <div className="flex max-h-[55vh] items-center justify-center overflow-hidden rounded border border-border bg-muted/20">
                  <img
                    src={selected.url}
                    alt={selected.originalFilename || selected.filename}
                    className="max-h-[55vh] w-auto object-contain"
                  />
                </div>
              ) : selectedKind === "audio" ? (
                <div className="flex flex-col items-center gap-3 rounded border border-border bg-muted/20 p-5">
                  <Headphones className="w-7 h-7 text-[#39ff14]" />
                  <audio controls src={selected.url} className="w-full" />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 rounded border border-border bg-muted/20 p-6">
                  <FileText className="w-8 h-8 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">{selected.mimeType}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopyUrl(selected.url)}
                  className="h-7 text-xs gap-1.5"
                >
                  <Copy className="w-3 h-3" />
                  Copy URL
                </Button>

                {selectedKind === "image" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleSetAsBackground(selected)}
                    className="h-7 text-xs gap-1.5"
                  >
                    <ImageIcon className="w-3 h-3" />
                    Set as App Background
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleOpenExternal(selected.url)}
                  className="h-7 text-xs gap-1.5 bg-[#39ff14] text-black hover:bg-[#32e012]"
                >
                  <ExternalLink className="w-3 h-3" />
                  Open
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}

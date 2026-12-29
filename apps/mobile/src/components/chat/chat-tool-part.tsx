import React, { memo, useState } from "react";
import { View, Text, Pressable, Linking, ActivityIndicator } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import {
  FileText,
  Search,
  Sparkles,
  Folder,
  Brain,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  CheckCircle2,
  Pin,
  Archive,
  Globe,
  type LucideIcon,
} from "lucide-react-native";
import { useTheme } from "@/hooks/use-theme";

export interface ToolPartProps {
  toolName: string;
  args?: Record<string, unknown>;
  result?: unknown;
  state?: string;
}

function isToolRunning(state: string | undefined, result: unknown): boolean {
  if (state === "input-streaming" || state === "input-available") return true;
  if (state === "output-available" || state === "output-error") return false;
  return result === undefined;
}

function ToolSpinner({ size, color }: { size: number; color: string }) {
  return <ActivityIndicator size={size >= 16 ? "small" : size} color={color} />;
}

interface ToolActionCardProps {
  isRunning: boolean;
  icon: LucideIcon;
  tintColor?: string;
  label: string;
  title: string;
  titleLines?: number;
  subtitleItalic?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  children?: React.ReactNode;
}

function ToolActionCard({
  isRunning,
  icon: Icon,
  tintColor,
  label,
  title,
  titleLines = 1,
  subtitleItalic = false,
  actionLabel = "Open",
  onAction,
  children,
}: ToolActionCardProps) {
  const colors = useTheme();
  const iconColor = tintColor || colors.primary;

  return (
    <View className="my-1.5 p-3 rounded-2xl bg-background-element border border-border/80">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2.5 flex-1 min-w-0 mr-2">
          <View className="w-7 h-7 rounded-lg items-center justify-center">
            {isRunning ? (
              <ToolSpinner size={14} color={iconColor} />
            ) : (
              <Icon size={14} color={iconColor} />
            )}
          </View>
          <View className="flex-1 min-w-0">
            <Text className="text-[10px] font-medium uppercase tracking-wider text-text-secondary">
              {label}
            </Text>
            <Text
              className={
                subtitleItalic
                  ? "text-xs text-text-secondary"
                  : "text-xs font-semibold text-text"
              }
              numberOfLines={titleLines}
              ellipsizeMode="tail">
              {title}
            </Text>
          </View>
        </View>

        {onAction && !isRunning && (
          <Pressable
            onPress={onAction}
            className="px-2.5 py-1.5 rounded-lg bg-primary/15 border border-primary/25 flex-row items-center gap-1 active:opacity-75">
            <Text className="text-xs font-medium text-primary">
              {actionLabel}
            </Text>
            <ExternalLink size={11} color={colors.primary} />
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

function ToolCompactRow({
  isRunning,
  icon: Icon,
  text,
  onOpen,
}: {
  isRunning: boolean;
  icon: LucideIcon;
  text: React.ReactNode;
  onOpen?: () => void;
}) {
  const colors = useTheme();
  return (
    <View className="my-1.5 px-3 py-2 rounded-xl bg-background-element border border-border/80 flex-row items-center justify-between">
      <View className="flex-row items-center gap-2 flex-1 min-w-0 mr-2">
        {isRunning ? (
          <ToolSpinner size={13} color={colors.primary} />
        ) : (
          <Icon size={13} color={colors.primary} />
        )}
        <Text className="text-xs text-text flex-1 min-w-0" numberOfLines={2}>
          {text}
        </Text>
      </View>
      {onOpen && !isRunning && (
        <Pressable
          onPress={onOpen}
          className="px-2 py-1 rounded-md bg-primary/15 border border-primary/25 flex-row items-center gap-1 active:opacity-75">
          <Text className="text-[11px] font-medium text-primary">Open</Text>
          <ExternalLink size={10} color={colors.primary} />
        </Pressable>
      )}
    </View>
  );
}

function SearchToolCard({
  isWeb,
  isRunning,
  query,
  items,
  count,
}: {
  isWeb: boolean;
  isRunning: boolean;
  query: string;
  items: { key: string; title: string; rightText?: string; onPress: () => void }[];
  count: number;
}) {
  const colors = useTheme();
  const [isExpanded, setIsExpanded] = useState(false);

  const headerLabel = isWeb
    ? isRunning
      ? "Searching the web..."
      : `Searched the web${count > 0 ? ` · ${count}` : ""}`
    : isRunning
      ? "Searching Notes..."
      : `Found ${count} Note${count === 1 ? "" : "s"}`;
  const HeaderIcon = isWeb ? Globe : Search;
  const RowIcon = isWeb ? Globe : FileText;

  return (
    <View className="my-1.5 p-3 rounded-2xl bg-background-element border border-border/80">
      <Pressable
        onPress={() => items.length > 0 && setIsExpanded((v) => !v)}
        className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2.5 flex-1 min-w-0 mr-2">
          <View className="w-7 h-7 rounded-lg items-center justify-center">
            {isRunning ? (
              <ToolSpinner size={14} color={colors.primary} />
            ) : (
              <HeaderIcon size={14} color={colors.textSecondary} />
            )}
          </View>
          <View className="flex-1 min-w-0">
            <Text className="text-[10px] font-medium uppercase tracking-wider text-text-secondary">
              {headerLabel}
            </Text>
            {query ? (
              <Text
                className="text-xs text-text-secondary italic"
                numberOfLines={1}>
                &quot;{query}&quot;
              </Text>
            ) : null}
          </View>
        </View>
        {items.length > 0 && (
          <View className="p-1">
            {isExpanded ? (
              <ChevronUp size={15} color={colors.textSecondary} />
            ) : (
              <ChevronDown size={15} color={colors.textSecondary} />
            )}
          </View>
        )}
      </Pressable>

      {isExpanded && items.length > 0 && (
        <View className="mt-2.5 pt-2 border-t border-border/60 gap-1.5">
          {items.map((item) => (
            <Pressable
              key={item.key}
              onPress={item.onPress}
              className="flex-row items-center justify-between p-2 rounded-xl bg-background border border-border/40 active:bg-background-selected">
              <View className="flex-row items-center gap-2 flex-1 min-w-0 mr-2">
                <RowIcon size={13} color={colors.textSecondary} />
                <Text
                  className="text-xs font-medium text-text flex-1 min-w-0"
                  numberOfLines={1}>
                  {item.title}
                </Text>
              </View>
              {isWeb ? (
                <ExternalLink size={11} color={colors.primary} />
              ) : item.rightText ? (
                <Text className="text-[10px] text-text-secondary">
                  {item.rightText}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

interface ToolRenderCtx {
  args: Record<string, any>;
  r: Record<string, any>;
  isRunning: boolean;
  colors: ReturnType<typeof useTheme>;
  openNote: (id: string) => void;
  openUrl: (url: string) => void;
}

const TOOL_RENDERERS: Record<string, (ctx: ToolRenderCtx) => React.ReactNode> = {
  createNote: ({ args, r, isRunning, openNote }) => {
    const noteId: string | undefined = r.note?.id || r.noteId || args.noteId;
    return (
      <ToolActionCard
        isRunning={isRunning}
        icon={CheckCircle2}
        label="Note Created"
        title={r.note?.title || r.title || args.title || "Untitled Note"}
        onAction={noteId ? () => openNote(noteId) : undefined}
      />
    );
  },

  updateNote: ({ args, r, isRunning, openNote }) => {
    const noteId: string | undefined = r.note?.id || r.noteId || args.noteId;
    return (
      <ToolActionCard
        isRunning={isRunning}
        icon={CheckCircle2}
        label="Note Updated"
        title={r.note?.title || r.title || args.title || "Note"}
        onAction={noteId ? () => openNote(noteId) : undefined}
      />
    );
  },

  pinNote: ({ args, r, isRunning, openNote }) => {
    const noteId: string | undefined = r.note?.id || r.noteId || args.noteId;
    const isPinned = r.note?.isPinned ?? r.isPinned ?? args.isPinned !== false;
    return (
      <ToolActionCard
        isRunning={isRunning}
        icon={Pin}
        label={isPinned ? "Note Pinned" : "Note Unpinned"}
        title={r.note?.title || r.title || args.title || "Note"}
        onAction={noteId ? () => openNote(noteId) : undefined}
      />
    );
  },

  archiveNote: ({ args, r, isRunning, openNote }) => {
    const noteId: string | undefined = r.note?.id || r.noteId || args.noteId;
    const isArchived = r.note?.isArchived ?? r.isArchived ?? args.isArchived !== false;
    return (
      <ToolActionCard
        isRunning={isRunning}
        icon={Archive}
        label={isArchived ? "Note Archived" : "Note Restored"}
        title={r.note?.title || r.title || args.title || "Note"}
        onAction={noteId ? () => openNote(noteId) : undefined}
      />
    );
  },

  searchNotes: ({ args, r, isRunning, openNote }) => {
    const notes = (r.notes || []) as { id: string; title: string; folderName?: string }[];
    return (
      <SearchToolCard
        isWeb={false}
        isRunning={isRunning}
        query={(args.query as string) || ""}
        count={r.count ?? notes.length}
        items={notes.map((n, idx) => ({
          key: `${n.id}-${idx}`,
          title: n.title,
          rightText: n.folderName,
          onPress: () => openNote(n.id),
        }))}
      />
    );
  },

  webSearch: ({ args, r, isRunning, openUrl }) => {
    const hits = (r.results || []) as { title: string; url: string }[];
    return (
      <SearchToolCard
        isWeb
        isRunning={isRunning}
        query={(args.query as string) || ""}
        count={hits.length}
        items={hits.map((hit, idx) => ({
          key: `${hit.url}-${idx}`,
          title: hit.title,
          onPress: () => openUrl(hit.url),
        }))}
      />
    );
  },

  recordMemory: ({ args, isRunning }) => {
    const memory = (args.description as string) || (args.content as string) || "";
    return (
      <ToolCompactRow
        isRunning={isRunning}
        icon={Brain}
        text={
          <>
            <Text className="text-text-secondary">
              {isRunning ? "Saving context: " : "Saved context: "}
            </Text>
            <Text className="text-text font-medium">{memory}</Text>
          </>
        }
      />
    );
  },

  listFolders: ({ args, r, isRunning }) => {
    const count = r.count ?? r.folders?.length ?? 0;
    const query = (args.query as string) || "";
    return (
      <ToolCompactRow
        isRunning={isRunning}
        icon={Folder}
        text={
          isRunning
            ? "Checking workspace folders..."
            : query
              ? `Found ${count} folder${count === 1 ? "" : "s"} matching "${query}"`
              : `Loaded ${count} workspace folder${count === 1 ? "" : "s"}`
        }
      />
    );
  },

  listRecentNotes: ({ args, r, isRunning }) => {
    const count = r.count ?? r.notes?.length ?? 0;
    const pinnedOnly = Boolean(args.pinnedOnly);
    return (
      <ToolCompactRow
        isRunning={isRunning}
        icon={FileText}
        text={
          isRunning
            ? "Reading recent workspace notes..."
            : pinnedOnly
              ? `Loaded ${count} pinned note${count === 1 ? "" : "s"}`
              : `Loaded ${count} recent note${count === 1 ? "" : "s"}`
        }
      />
    );
  },

  getNoteDetails: ({ args, r, isRunning, openNote }) => {
    const noteId: string | undefined = r.note?.id || args.noteId;
    const title: string = r.note?.title || "Note details";
    return (
      <ToolCompactRow
        isRunning={isRunning}
        icon={FileText}
        text={isRunning ? "Reading note..." : `Inspected "${title}"`}
        onOpen={noteId ? () => openNote(noteId) : undefined}
      />
    );
  },

  organizeNote: ({ args, r, isRunning, openNote }) => {
    const noteId: string | undefined = r.noteId || args.noteId;
    const title: string | undefined = r.title || args.title;
    const folderName: string | null | undefined = r.folderName;
    const isUnfiled = args.folderId === null || r.folderId === null;
    const label = isUnfiled
      ? "Folder Unassigned"
      : folderName
        ? "Organized into Folder"
        : "Note Organized";
    const description = isUnfiled
      ? title
        ? `Moved "${title}" to general workspace`
        : "Moved note to general workspace"
      : folderName
        ? title
          ? `Moved "${title}" into ${folderName}`
          : `Organized note into ${folderName}`
        : title
          ? `Organized "${title}"`
          : "Organized note";
    return (
      <ToolActionCard
        isRunning={isRunning}
        icon={Folder}
        label={label}
        title={description}
        onAction={noteId ? () => openNote(noteId) : undefined}
      />
    );
  },

  createFolder: ({ args, r, isRunning, colors }) => (
    <ToolActionCard
      isRunning={isRunning}
      icon={Folder}
      tintColor={r.folder?.color || args.color || colors.primary}
      label={r.alreadyExisted ? "Existing Folder Linked" : "Folder Created"}
      title={r.folder?.name || r.name || args.name || "New Folder"}
    />
  ),

  updateFolder: ({ args, r, isRunning, colors }) => (
    <ToolActionCard
      isRunning={isRunning}
      icon={Folder}
      tintColor={r.folder?.color || args.color || colors.primary}
      label="Folder Updated"
      title={r.folder?.name || r.name || args.name || "Folder"}
    />
  ),

  readWebPage: ({ args, r, isRunning, openUrl }) => {
    const url: string = r.url || args.url || "";
    return (
      <ToolActionCard
        isRunning={isRunning}
        icon={Globe}
        label={isRunning ? "Reading page..." : "Read page"}
        title={r.title || url || "Web page"}
        onAction={url ? () => openUrl(url) : undefined}
      />
    );
  },

  generateImageKeen: ({ args, r, isRunning, colors, openUrl }) => {
    const description: string =
      r.description || args.description || "Generating image...";
    const imageUrl: string | undefined = r.url;
    const isError = r.ok === false || Boolean(r.error);
    return (
      <ToolActionCard
        isRunning={isRunning}
        icon={Sparkles}
        label={
          isRunning
            ? "Generating Image..."
            : isError
              ? "Generation Failed"
              : "Image Generated"
        }
        title={description}
        titleLines={2}
        actionLabel="View"
        onAction={imageUrl ? () => openUrl(imageUrl) : undefined}>
        <View className="mt-3 rounded-xl overflow-hidden aspect-video w-full bg-background">
          {imageUrl && !isRunning ? (
            <Image
              source={{ uri: imageUrl }}
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
            />
          ) : (
            <View className="w-full h-full items-center justify-center">
              <ActivityIndicator size="small" color={colors.textSecondary} />
            </View>
          )}
        </View>
        {isError && (
          <Text className="mt-1.5 text-xs text-red-500">
            {r.error || "Failed to generate image"}
          </Text>
        )}
      </ToolActionCard>
    );
  },

  attachImage: ({ args, r, isRunning, openNote }) => {
    const noteId: string | undefined = r.noteId || args.noteId;
    const inputImages = Array.isArray(args.images)
      ? (args.images as { caption?: string; name?: string }[])
      : [];
    const attachedCount: number =
      r.stats?.attached ?? r.imagesCount ?? inputImages.length;
    const firstCaption = inputImages[0]?.caption || inputImages[0]?.name;
    const subtitle =
      attachedCount > 1
        ? `${attachedCount} images attached${firstCaption ? ` · ${firstCaption}` : ""}`
        : firstCaption || "Image attached to note";
    return (
      <ToolActionCard
        isRunning={isRunning}
        icon={CheckCircle2}
        label={
          isRunning
            ? "Attaching Images..."
            : attachedCount > 1
              ? `${attachedCount} Images Attached`
              : "Image Attached"
        }
        title={subtitle}
        onAction={noteId ? () => openNote(noteId) : undefined}
      />
    );
  },
};

function extractShallowHttpsUrl(value: unknown, depth = 0): string | null {
  if (depth > 2 || value == null) return null;
  if (typeof value === "string") {
    return value.match(/https:\/\/[^\s"'<>]+/)?.[0] ?? null;
  }
  if (typeof value !== "object") return null;
  const entries = Array.isArray(value)
    ? value.slice(0, 6)
    : Object.values(value as Record<string, unknown>);
  for (const item of entries) {
    const found = extractShallowHttpsUrl(item, depth + 1);
    if (found) return found;
  }
  return null;
}

export const ChatToolPart = memo(function ChatToolPart({
  toolName,
  args = {},
  result,
  state,
}: ToolPartProps) {
  const colors = useTheme();
  const router = useRouter();
  const isRunning = isToolRunning(state, result);
  const r = (result ?? {}) as Record<string, any>;

  const openNote = (noteId: string) => {
    Haptics.selectionAsync();
    router.push({ pathname: "/notes/[id]", params: { id: noteId } });
  };

  const openUrl = (url: string) => {
    if (!url.startsWith("https://") && !url.startsWith("http://")) return;
    Haptics.selectionAsync();
    Linking.openURL(url);
  };

  const renderer = TOOL_RENDERERS[toolName];
  if (renderer) {
    return <>{renderer({ args, r, isRunning, colors, openNote, openUrl })}</>;
  }

  const connectUrl = extractShallowHttpsUrl(result) ?? extractShallowHttpsUrl(args);
  if (connectUrl) {
    const isConnectLink =
      /composio\.dev/i.test(connectUrl) || /COMPOSIO_/i.test(toolName);
    return (
      <ToolActionCard
        isRunning={isRunning}
        icon={ExternalLink}
        label={
          isRunning ? "Working…" : isConnectLink ? "Connect app" : "Open link"
        }
        title={
          isConnectLink
            ? "Open the link to authorize this app"
            : connectUrl
        }
        subtitleItalic
        onAction={() => openUrl(connectUrl)}
      />
    );
  }

  return (
    <View className="my-1 px-3 py-1.5 rounded-xl bg-background-element border border-border/60 flex-row items-center gap-2">
      {isRunning ? (
        <ToolSpinner size={12} color={colors.primary} />
      ) : (
        <Sparkles size={12} color={colors.primary} />
      )}
      <Text className="text-[11px] text-text-secondary flex-1 min-w-0">
        {isRunning ? "Working…" : "Done"}
      </Text>
    </View>
  );
});

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { RecordingPresets, useAudioRecorder } from "expo-audio";
import {
  ArrowUp,
  Camera,
  FileText,
  Image as ImageIcon,
  Mic,
  Plus,
  RotateCcw,
  Square,
  X,
} from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CHAT_ATTACHMENT_LIMITS,
  type ChatAttachmentKind,
} from "@repo/utils";
import { useTheme } from "@/hooks/use-theme";
import { ThemeColor } from "@/constants/theme";
import { useKeyboardGradualAnimation } from "@/hooks/use-gradual-animation";
import { OptionSheet, type SheetAction } from "@/components/ui/option-sheet";
import {
  pickDocumentFile,
  pickImagesFromLibrary,
  takePhotoWithCamera,
} from "@/lib/media/pickers";
import { ensureAudioRecordingPermission } from "@/lib/media/permissions";
import { saveAssetToSandbox } from "@/lib/media/file-system";
import { formatDuration } from "@/lib/media/use-audio-player";
import { toast } from "@/lib/toast";
import type { MediaItem } from "@/lib/types/notes";

export const ICON_BTN_SIZE = 44;
export const BAR_RADIUS = 14;

export interface PendingChatAttachment {
  id: string;
  localUri: string;
  mediaType: string;
  filename: string;
  kind: ChatAttachmentKind;
  size?: number;
  durationSec?: number;
  status: "uploading" | "ready" | "error";
  remoteUrl?: string;
  error?: string;
}

export interface NewChatAttachmentInput {
  localUri: string;
  mediaType: string;
  filename: string;
  size?: number;
  durationSec?: number;
}

const VOICE_RECORDING_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: 22050,
  numberOfChannels: 1,
  bitRate: 48000,
};

function resolvePickedMimeType(item: MediaItem): string {
  const meta = item.metadata as { mimeType?: string } | undefined;
  const existing = meta?.mimeType?.trim();
  if (existing) return existing;
  if (item.mediaType === "image") return "image/jpeg";
  if (item.mediaType === "audio") return "audio/mp4";

  const ext = (item.name ?? item.localUri ?? "").split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "md") return "text/markdown";
  if (ext === "csv") return "text/csv";
  if (ext === "json") return "application/json";
  if (ext === "txt") return "text/plain";
  return "application/octet-stream";
}

function toAttachmentInput(item: MediaItem): NewChatAttachmentInput | null {
  if (!item.localUri) return null;
  const meta = item.metadata as { size?: number; duration?: number } | undefined;
  return {
    localUri: item.localUri,
    mediaType: resolvePickedMimeType(item),
    filename: item.name || "attachment",
    size: meta?.size,
    durationSec: meta?.duration,
  };
}

interface InputBarProps {
  input: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  isLoading: boolean;
  onStop: () => void;
  attachments: PendingChatAttachment[];
  onAttachItems: (items: NewChatAttachmentInput[]) => void;
  onRemoveAttachment: (id: string) => void;
  onRetryAttachment: (id: string) => void;
  onVoiceRecorded: (item: NewChatAttachmentInput) => void;
  placeholder?: string;
}

export function ChatInputBar({
  input,
  onChangeText,
  onSubmit,
  isLoading,
  onStop,
  attachments,
  onAttachItems,
  onRemoveAttachment,
  onRetryAttachment,
  onVoiceRecorded,
  placeholder = "Ask iKeen or capture a thought...",
}: InputBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isVisible } = useKeyboardGradualAnimation();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [isAttachSheetOpen, setIsAttachSheetOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const recorder = useAudioRecorder(VOICE_RECORDING_OPTIONS);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secondsRef = useRef(0);
  const stoppingRef = useRef(false);
  const finishRecordingRef = useRef<() => Promise<void>>(async () => {});

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const finishRecording = useCallback(async () => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    clearTimer();
    const durationSec = Math.max(1, secondsRef.current);

    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await recorder.stop();
      const recordingUri = recorder.uri;
      if (recordingUri) {
        const saved = await saveAssetToSandbox(
          recordingUri,
          "audio",
          `Voice_${Date.now()}.m4a`,
        );
        onVoiceRecorded({
          localUri: saved.localUri,
          mediaType: "audio/mp4",
          filename: saved.name,
          size: saved.size,
          durationSec,
        });
      }
    } catch {
      toast.error("Could not save voice recording");
    } finally {
      secondsRef.current = 0;
      setIsRecording(false);
      setRecordSeconds(0);
      stoppingRef.current = false;
    }
  }, [clearTimer, onVoiceRecorded, recorder]);

  useEffect(() => {
    finishRecordingRef.current = finishRecording;
  }, [finishRecording]);

  useEffect(() => {
    return () => {
      clearTimer();
      try {
        if (recorder.isRecording) {
          void recorder.stop();
        }
      } catch {
        // ignore cleanup failure
      }
    };
  }, [clearTimer, recorder]);

  const startRecording = useCallback(async () => {
    if (isLoading || isRecording) return;
    if (attachments.length >= CHAT_ATTACHMENT_LIMITS.MAX_ATTACHMENTS_PER_MESSAGE) {
      toast.error(
        `Maximum ${CHAT_ATTACHMENT_LIMITS.MAX_ATTACHMENTS_PER_MESSAGE} attachments per message`,
      );
      return;
    }

    const granted = await ensureAudioRecordingPermission();
    if (!granted) return;

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      await recorder.prepareToRecordAsync();
      recorder.record();
      secondsRef.current = 0;
      setRecordSeconds(0);
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        secondsRef.current += 1;
        setRecordSeconds(secondsRef.current);
        if (secondsRef.current >= CHAT_ATTACHMENT_LIMITS.MAX_AUDIO_DURATION_SEC) {
          void finishRecordingRef.current();
        }
      }, 1000);
    } catch {
      toast.error("Failed to start voice recording");
      clearTimer();
      setIsRecording(false);
    }
  }, [attachments.length, clearTimer, isLoading, isRecording, recorder]);

  const cancelRecording = useCallback(async () => {
    clearTimer();
    try {
      if (recorder.isRecording) {
        await recorder.stop();
      }
    } catch {
      // ignore
    }
    secondsRef.current = 0;
    setIsRecording(false);
    setRecordSeconds(0);
  }, [clearTimer, recorder]);

  const handlePickCamera = useCallback(async () => {
    setIsAttachSheetOpen(false);
    const item = await takePhotoWithCamera();
    const mapped = item ? toAttachmentInput(item) : null;
    if (mapped) onAttachItems([mapped]);
  }, [onAttachItems]);

  const handlePickLibrary = useCallback(async () => {
    setIsAttachSheetOpen(false);
    const items = await pickImagesFromLibrary({
      allowsMultiple: true,
      mediaTypes: ["images"],
    });
    const mapped = items
      .map(toAttachmentInput)
      .filter((x): x is NewChatAttachmentInput => x !== null);
    if (mapped.length > 0) onAttachItems(mapped);
  }, [onAttachItems]);

  const handlePickDocument = useCallback(async () => {
    setIsAttachSheetOpen(false);
    const items = await pickDocumentFile();
    const mapped = items
      .map(toAttachmentInput)
      .filter((x): x is NewChatAttachmentInput => x !== null);
    if (mapped.length > 0) onAttachItems(mapped);
  }, [onAttachItems]);

  const attachActions = useMemo<SheetAction[]>(
    () => [
      {
        label: "Take Photo",
        icon: <Camera size={20} color={theme.text} />,
        onPress: () => void handlePickCamera(),
      },
      {
        label: "Photo Library",
        icon: <ImageIcon size={20} color={theme.text} />,
        onPress: () => void handlePickLibrary(),
      },
      {
        label: "Choose Document",
        icon: <FileText size={20} color={theme.text} />,
        onPress: () => void handlePickDocument(),
      },
    ],
    [handlePickCamera, handlePickDocument, handlePickLibrary, theme.text],
  );

  const hasUploading = attachments.some((a) => a.status === "uploading");
  const hasReady = attachments.some((a) => a.status === "ready");
  const canAttachMore =
    !isLoading &&
    attachments.length < CHAT_ATTACHMENT_LIMITS.MAX_ATTACHMENTS_PER_MESSAGE;
  const canSubmit =
    !isLoading && !hasUploading && (input.trim().length > 0 || hasReady);
  const canInteract = canSubmit || isLoading;
  const bottomPadding = Math.max(insets.bottom, 12) + 12;

  const handleAction = () => {
    if (isLoading) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onStop();
    } else if (canSubmit) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onSubmit();
    }
  };

  return (
    <>
      <View
        style={[
          styles.wrap,
          { paddingBottom: isVisible ? 8 : bottomPadding },
        ]}>
        <View style={styles.inputWrap}>
          {isRecording ? (
            <View style={styles.recordingRow}>
              <Pressable
                onPress={() => void cancelRecording()}
                accessibilityRole="button"
                accessibilityLabel="Cancel recording"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.iconBtn,
                  { opacity: pressed ? 0.7 : 1 },
                ]}>
                <X size={20} color={theme.textSecondary} />
              </Pressable>

              <View style={styles.recordingCenter}>
                <View className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <Text style={styles.recordLabel}>Recording</Text>
                <Text style={styles.recordTimer}>
                  {formatDuration(recordSeconds)}
                </Text>
              </View>

              <Pressable
                onPress={() => void finishRecording()}
                accessibilityRole="button"
                accessibilityLabel="Send voice message"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.sendBtn,
                  {
                    backgroundColor: theme.primary,
                    borderColor: theme.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}>
                <ArrowUp size={22} color={theme.foreground} />
              </Pressable>
            </View>
          ) : (
            <>
              {attachments.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="always"
                  contentContainerStyle={styles.trayContent}
                  style={styles.tray}>
                  {attachments.map((att) =>
                    att.kind === "image" ? (
                      <View key={att.id} style={styles.thumbWrap}>
                        <Image
                          source={{ uri: att.localUri }}
                          style={styles.thumbImage}
                          contentFit="cover"
                        />
                        {att.status === "uploading" ? (
                          <View style={styles.thumbOverlay}>
                            <ActivityIndicator size="small" color="#ffffff" />
                          </View>
                        ) : att.status === "error" ? (
                          <Pressable
                            onPress={() => onRetryAttachment(att.id)}
                            accessibilityLabel="Retry upload"
                            style={styles.thumbOverlay}>
                            <RotateCcw size={16} color="#ffffff" />
                          </Pressable>
                        ) : null}
                        <Pressable
                          onPress={() => onRemoveAttachment(att.id)}
                          accessibilityLabel="Remove attachment"
                          hitSlop={6}
                          style={styles.thumbRemoveBtn}>
                          <X size={11} color="#ffffff" />
                        </Pressable>
                      </View>
                    ) : (
                      <View
                        key={att.id}
                        style={[
                          styles.fileChip,
                          att.status === "error" && { borderColor: "#ef4444" },
                        ]}>
                        {att.status === "uploading" ? (
                          <ActivityIndicator
                            size="small"
                            color={theme.textSecondary}
                          />
                        ) : att.status === "error" ? (
                          <Pressable
                            onPress={() => onRetryAttachment(att.id)}
                            accessibilityLabel="Retry upload"
                            hitSlop={6}>
                            <RotateCcw size={14} color="#ef4444" />
                          </Pressable>
                        ) : att.kind === "audio" ? (
                          <Mic size={14} color={theme.textSecondary} />
                        ) : (
                          <FileText size={14} color={theme.textSecondary} />
                        )}
                        <Text style={styles.fileChipLabel} numberOfLines={1}>
                          {att.kind === "audio"
                            ? formatDuration(att.durationSec)
                            : att.filename}
                        </Text>
                        <Pressable
                          onPress={() => onRemoveAttachment(att.id)}
                          accessibilityLabel="Remove attachment"
                          hitSlop={6}>
                          <X size={13} color={theme.textSecondary} />
                        </Pressable>
                      </View>
                    ),
                  )}
                </ScrollView>
              ) : null}

              <TextInput
                style={styles.input}
                placeholder={placeholder}
                placeholderTextColor={theme.textSecondary}
                value={input}
                onChangeText={onChangeText}
                multiline
                maxLength={2000}
                editable={!isLoading}
                returnKeyType="send"
                onSubmitEditing={handleAction}
              />

              <View style={styles.iconRow}>
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setIsAttachSheetOpen(true);
                  }}
                  disabled={!canAttachMore}
                  accessibilityRole="button"
                  accessibilityLabel="Attach image or file"
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.iconBtn,
                    { opacity: !canAttachMore ? 0.4 : pressed ? 0.7 : 1 },
                  ]}>
                  <Plus size={20} color={theme.textSecondary} />
                </Pressable>

                <View style={styles.spacer} />

                {!isLoading && canAttachMore ? (
                  <Pressable
                    onPress={() => void startRecording()}
                    accessibilityRole="button"
                    accessibilityLabel="Record voice message"
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.iconBtn,
                      { opacity: pressed ? 0.7 : 1 },
                    ]}>
                    <Mic size={19} color={theme.textSecondary} />
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={handleAction}
                  disabled={!canInteract}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isLoading ? "Stop generating" : "Send message"
                  }
                  style={({ pressed }) => [
                    styles.sendBtn,
                    {
                      backgroundColor: canInteract
                        ? theme.primary
                        : theme.backgroundElement,
                      borderColor: theme.border,
                      opacity: pressed && canInteract ? 0.85 : 1,
                    },
                  ]}
                  hitSlop={8}>
                  {isLoading ? (
                    <Square
                      size={14}
                      color={theme.foreground}
                      fill={theme.foreground}
                    />
                  ) : (
                    <ArrowUp
                      size={22}
                      color={
                        canSubmit ? theme.foreground : theme.textSecondary
                      }
                    />
                  )}
                </Pressable>
              </View>
            </>
          )}
        </View>
      </View>

      <OptionSheet
        isPresented={isAttachSheetOpen}
        onDismiss={() => setIsAttachSheetOpen(false)}
        title="Attach to chat"
        actions={attachActions}
      />
    </>
  );
}

const createStyles = (theme: Record<ThemeColor, string>) =>
  StyleSheet.create({
    wrap: {
      paddingHorizontal: 16,
      paddingTop: 6,
      gap: 12,
    },
    inputWrap: {
      borderRadius: 20,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: theme.backgroundElement,
      borderColor: theme.border,
    },
    tray: {
      marginBottom: 8,
    },
    trayContent: {
      gap: 8,
      alignItems: "center",
    },
    thumbWrap: {
      width: 56,
      height: 56,
      borderRadius: 12,
      overflow: "hidden",
      position: "relative",
      backgroundColor: theme.background,
    },
    thumbImage: {
      width: 56,
      height: 56,
    },
    thumbOverlay: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: "rgba(0,0,0,0.45)",
      alignItems: "center",
      justifyContent: "center",
    },
    thumbRemoveBtn: {
      position: "absolute",
      top: 4,
      right: 4,
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: "rgba(0,0,0,0.65)",
      alignItems: "center",
      justifyContent: "center",
    },
    fileChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      maxWidth: 180,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.background,
    },
    fileChipLabel: {
      color: theme.text,
      fontSize: 12,
      fontFamily: "DMSans_400Regular",
      flexShrink: 1,
    },
    input: {
      width: "100%",
      minHeight: 44,
      maxHeight: 120,
      color: theme.text,
      fontFamily: "DMSans_400Regular",
      fontSize: 14,
    },
    iconRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: 6,
    },
    iconBtn: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    spacer: {
      flex: 1,
    },
    sendBtn: {
      width: ICON_BTN_SIZE,
      height: ICON_BTN_SIZE,
      borderRadius: BAR_RADIUS,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    recordingRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 44,
    },
    recordingCenter: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    recordLabel: {
      color: theme.textSecondary,
      fontSize: 13,
      fontFamily: "DMSans_400Regular",
    },
    recordTimer: {
      color: theme.text,
      fontSize: 15,
      fontFamily: "DMSans_500Medium",
      fontVariant: ["tabular-nums"],
    },
  });

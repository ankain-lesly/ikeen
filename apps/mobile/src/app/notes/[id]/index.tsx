import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useTheme } from "@/hooks/use-theme";
import { useLiveNote } from "@/lib/queries/notes";
import { NoteEditor } from "@/components/notes/note-editor";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import { FolderPinModal } from "@/components/folders/folder-pin-modal";
import { syncManager } from "@/lib/sync/sync-manager";
import { useAuthStore } from "@/lib/auth/auth-store";
import {
  authenticateDevice,
  isUnlockedInSession,
  markUnlockedInSession,
} from "@/lib/auth/biometric-auth";

export default function NoteDetailScreen() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: note, folder, updatedAt } = useLiveNote(id);
  const [syncDone, setSyncDone] = useState(false);
  const [authorizedNoteId, setAuthorizedNoteId] = useState<string | null>(null);
  const [showPinModal, setShowPinModal] = useState(false);
  const promptedFolderRef = useRef<string | null>(null);

  useEffect(() => {
    promptedFolderRef.current = null;
  }, [id]);

  useEffect(() => {
    if (!updatedAt || note || syncDone) return;

    if (useAuthStore.getState().isAuthenticated) {
      void syncManager.sync().finally(() => setSyncDone(true));
    }
  }, [updatedAt, syncDone, note]);

  const isAuthorized = Boolean(note && authorizedNoteId === note.id);
  const needsUnlock = Boolean(
    updatedAt &&
      note &&
      !isAuthorized &&
      folder?.isLocked &&
      !isUnlockedInSession(folder.id),
  );

  // Latch entry authorization once the note is allowed to open so moving the note
  // to another folder while editing never unmounts NoteEditor or re-triggers unlock.
  if (updatedAt && note && !needsUnlock && authorizedNoteId !== note.id) {
    setAuthorizedNoteId(note.id);
  }

  const handleGoBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(drawer)/(tabs)/notes");
    }
  }, []);

  const handleUnlock = useCallback(async () => {
    if (!note || !folder) return;
    const outcome = await authenticateDevice(`Unlock "${folder.name}"`);
    if (outcome === "authenticated") {
      markUnlockedInSession(folder.id);
      setAuthorizedNoteId(note.id);
    } else if (outcome === "unavailable" && folder.pinCode) {
      setShowPinModal(true);
    } else {
      handleGoBack();
    }
  }, [note, folder, handleGoBack]);

  useEffect(() => {
    if (!needsUnlock || !folder) return;
    if (promptedFolderRef.current === folder.id) return;
    promptedFolderRef.current = folder.id;
    void handleUnlock();
  }, [needsUnlock, folder, handleUnlock]);

  if (note && updatedAt) {
    if (!isAuthorized) {
      return (
        <View className="flex-1 bg-background">
          <Stack.Screen options={{ headerShown: false }} />
          <AppBackgroundSurface />
          {folder ? (
            <FolderPinModal
              visible={showPinModal}
              folder={showPinModal ? folder : null}
              mode="unlock"
              onClose={() => {
                setShowPinModal(false);
                handleGoBack();
              }}
              onSuccess={(unlocked) => {
                setShowPinModal(false);
                markUnlockedInSession(unlocked.id);
                setAuthorizedNoteId(note.id);
              }}
            />
          ) : null}
        </View>
      );
    }

    return <NoteEditor key={note.id} note={note} />;
  }

  return (
    <View className="flex-1 pt-safe pb-safe justify-center items-center px-4">
      <AppBackgroundSurface />
      {!syncDone ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <View className="items-center gap-3">
          <Text className="text-sm font-medium text-text">Note not found</Text>
          <Pressable
            onPress={handleGoBack}
            className="px-3 py-1.5 rounded-lg bg-background-element border border-border active:opacity-70">
            <Text className="text-xs text-text">Go back</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

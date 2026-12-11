import { useRouter } from "expo-router";
import * as Crypto from "expo-crypto";
import {
  Camera,
  CheckSquare,
  FileText,
  FolderPlus,
  Mic,
  Sparkles,
} from "lucide-react-native";

import { useSpeedDialStore } from "@/stores/speed-dial";
import * as Haptics from "@/lib/haptics";
import { createNote } from "@/lib/queries/notes";
import { createBlock } from "@/lib/queries/note-blocks";
import {
  createDefaultChecklistBlockInput,
  createDefaultMediaBlockInput,
} from "@/components/notes/blocks";
import { takePhotoWithCamera } from "@/lib/media/pickers";
import type { MediaItem } from "@/lib/types/notes";

export interface SpeedDialFABOptionType {
  label: string;
  icon: any;
  onPress: () => void | Promise<void>;
  route: string;
}

export const useSpeedDialFab = () => {
  const router = useRouter();

  const isOpen = useSpeedDialStore((state) => state.isOpen);
  const toggleMenu = useSpeedDialStore((state) => state.toggleMenu);
  const isAudioSheetOpen = useSpeedDialStore((state) => state.isAudioSheetOpen);
  const openAudioSheet = useSpeedDialStore((state) => state.openAudioSheet);
  const closeAudioSheet = useSpeedDialStore((state) => state.closeAudioSheet);

  const handleCreateChecklistNote = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const noteId = Crypto.randomUUID();
      await createNote({ id: noteId, title: "Title" });
      await createBlock(noteId, createDefaultChecklistBlockInput());
      router.push(`/notes/${noteId}`);
    } catch {
      router.push("/notes/create");
    }
  };

  const handleCreatePhotoNote = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const item = await takePhotoWithCamera();
      if (!item) return;

      const noteId = Crypto.randomUUID();
      await createNote({ id: noteId, title: "Title" });
      await createBlock(noteId, createDefaultMediaBlockInput([item]));
      router.push(`/notes/${noteId}`);
    } catch {
      router.push("/notes/create");
    }
  };

  const handleAudioFinished = async (item: MediaItem) => {
    try {
      const noteId = Crypto.randomUUID();
      await createNote({ id: noteId, title: "Voice Note" });
      await createBlock(noteId, createDefaultMediaBlockInput([item]));
      router.push(`/notes/${noteId}`);
    } catch {
      router.push("/notes/create");
    }
  };

  const options: SpeedDialFABOptionType[] = [
    {
      label: "Chat",
      icon: Sparkles,
      onPress: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push("/agent");
      },
      route: "/agent",
    },
    {
      label: "New Folder",
      icon: FolderPlus,
      onPress: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push("/notes/create-folder");
      },
      route: "/notes/create-folder",
    },
    {
      label: "Audio",
      icon: Mic,
      onPress: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        openAudioSheet();
      },
      route: "/notes/create",
    },
    {
      label: "Photo",
      icon: Camera,
      onPress: handleCreatePhotoNote,
      route: "/notes/create",
    },
    {
      label: "Checklist",
      icon: CheckSquare,
      onPress: handleCreateChecklistNote,
      route: "/notes/create",
    },
    {
      label: "New Note",
      icon: FileText,
      onPress: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push("/notes/create");
      },
      route: "/notes/create",
    },
  ];

  return {
    isMenuOpen: isOpen,
    toggleMenu,
    isAudioSheetOpen,
    closeAudioSheet,
    handleAudioFinished,
    options,
  };
};

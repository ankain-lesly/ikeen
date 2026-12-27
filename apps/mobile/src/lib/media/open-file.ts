import { Linking, Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import * as Sharing from "expo-sharing";
import type { MediaItem } from "@/lib/types/notes";
import { toast } from "@/lib/toast";

const FLAG_GRANT_READ_URI_PERMISSION = 1;

async function resolveLocalUri(item: MediaItem): Promise<string | null> {
  if (item.localUri) {
    const info = await FileSystem.getInfoAsync(item.localUri).catch(() => null);
    if (info?.exists) return item.localUri;
  }
  if (item.url && /^https?:\/\//i.test(item.url) && FileSystem.cacheDirectory) {
    const safeName = (item.name || "file").replace(/[^a-zA-Z0-9._-]/g, "_");
    const target = `${FileSystem.cacheDirectory}open_${item.id}_${safeName}`;
    const cached = await FileSystem.getInfoAsync(target);
    if (cached.exists) return target;
    return (await FileSystem.downloadAsync(item.url, target)).uri;
  }
  return null;
}

export async function openMediaFileExternally(item: MediaItem): Promise<void> {
  try {
    const mimeType =
      (item.metadata as { mimeType?: string } | undefined)?.mimeType || "*/*";
    const remoteUrl = item.url && /^https?:\/\//i.test(item.url) ? item.url : null;

    if (Platform.OS === "ios" && remoteUrl && !item.localUri) {
      await Linking.openURL(remoteUrl);
      return;
    }

    const localUri = await resolveLocalUri(item);
    if (Platform.OS === "android" && localUri) {
      const contentUri = await FileSystem.getContentUriAsync(localUri);
      try {
        await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
          data: contentUri,
          flags: FLAG_GRANT_READ_URI_PERMISSION,
          type: mimeType,
        });
        return;
      } catch {
        // Fall through to OS share/chooser if no viewer is registered
      }
    }

    if (localUri && (await Sharing.isAvailableAsync())) {
      await Sharing.shareAsync(localUri, {
        mimeType,
        dialogTitle: item.name || "Open file",
      });
      return;
    }

    if (remoteUrl) {
      await Linking.openURL(remoteUrl);
      return;
    }

    toast.info("File is not available on this device");
  } catch (err) {
    console.warn("[openMediaFileExternally] Failed to open file:", err);
    toast.error("Could not open file");
  }
}

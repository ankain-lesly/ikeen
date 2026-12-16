import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as Crypto from "expo-crypto";
import type { MediaItem } from "@/lib/types/notes";
import {
  ensureCameraPermission,
  ensureMediaLibraryPermission,
} from "./permissions";
import { saveAssetToSandbox } from "./file-system";

export interface PickImagesOptions {
  allowsMultiple?: boolean;
  mediaTypes?: ("images" | "videos")[];
}

/**
 * Opens system photo/video gallery and persists selected media into sandboxed storage.
 */
export async function pickImagesFromLibrary(
  options: PickImagesOptions = {},
): Promise<MediaItem[]> {
  const hasPermission = await ensureMediaLibraryPermission();
  if (!hasPermission) return [];

  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: options.mediaTypes ?? ["images"],
      allowsMultipleSelection: options.allowsMultiple ?? true,
      quality: 0.85,
      orderedSelection: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return [];
    }

    const items: MediaItem[] = [];

    for (const asset of result.assets) {
      const isVideo =
        asset.type === "video" ||
        (asset.mimeType?.toLowerCase().startsWith("video/") ?? false);
      const saved = await saveAssetToSandbox(
        asset.uri,
        isVideo ? "files" : "images",
        asset.fileName ?? (isVideo ? `video_${Date.now()}.mp4` : undefined),
      );

      items.push({
        id: Crypto.randomUUID(),
        mediaType: isVideo ? "file" : "image",
        localUri: saved.localUri,
        name: saved.name,
        metadata: {
          width: asset.width,
          height: asset.height,
          size: asset.fileSize ?? saved.size,
          mimeType:
            asset.mimeType ?? (isVideo ? "video/mp4" : "image/jpeg"),
        },
      });
    }

    return items;
  } catch (err) {
    console.warn("[MediaPickers] Failed to pick media from library:", err);
    return [];
  }
}

/**
 * Launches camera to capture a new photo and persists it into sandboxed storage.
 */
export async function takePhotoWithCamera(): Promise<MediaItem | null> {
  const hasPermission = await ensureCameraPermission();
  if (!hasPermission) return null;

  try {
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.85,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }

    const asset = result.assets[0];
    if (!asset) return null;

    const saved = await saveAssetToSandbox(
      asset.uri,
      "images",
      asset.fileName ?? `photo_${Date.now()}.jpg`,
    );

    return {
      id: Crypto.randomUUID(),
      mediaType: "image",
      localUri: saved.localUri,
      name: saved.name,
      metadata: {
        width: asset.width,
        height: asset.height,
      },
    };
  } catch (err) {
    console.warn("[MediaPickers] Failed to capture photo with camera:", err);
    return null;
  }
}

const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "heic",
  "heif",
  "bmp",
  "avif",
]);

const AUDIO_EXTENSIONS = new Set([
  "mp3",
  "m4a",
  "wav",
  "aac",
  "ogg",
  "flac",
  "opus",
  "amr",
]);

/**
 * Infers the canonical iKeen mediaType ("image" | "audio" | "file") from MIME type
 * with a filename/URI extension fallback when MIME metadata is missing or generic.
 */
export function inferMediaType(
  mimeType?: string | null,
  fileNameOrUri?: string | null,
): MediaItem["mediaType"] {
  const mime = mimeType?.trim().toLowerCase() ?? "";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";

  const candidate = (fileNameOrUri ?? "").split("?")[0]?.split("#")[0] ?? "";
  const dotIdx = candidate.lastIndexOf(".");
  if (dotIdx !== -1 && dotIdx < candidate.length - 1) {
    const ext = candidate.slice(dotIdx + 1).toLowerCase();
    if (IMAGE_EXTENSIONS.has(ext)) return "image";
    if (AUDIO_EXTENSIONS.has(ext)) return "audio";
  }

  return "file";
}

export function mediaTypeToSandboxCategory(
  mediaType: MediaItem["mediaType"],
): "images" | "audio" | "files" {
  if (mediaType === "image") return "images";
  if (mediaType === "audio") return "audio";
  return "files";
}

/**
 * Opens system document picker and persists selected files into sandboxed storage,
 * automatically classifying images and audio so they display natively.
 */
export async function pickDocumentFile(): Promise<MediaItem[]> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: "*/*",
      copyToCacheDirectory: true,
      multiple: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return [];
    }

    const items: MediaItem[] = [];

    for (const asset of result.assets) {
      const mediaType = inferMediaType(asset.mimeType, asset.name || asset.uri);
      const category = mediaTypeToSandboxCategory(mediaType);
      const saved = await saveAssetToSandbox(asset.uri, category, asset.name);

      items.push({
        id: Crypto.randomUUID(),
        mediaType,
        localUri: saved.localUri,
        name: saved.name,
        metadata: {
          size: asset.size ?? saved.size,
          mimeType: asset.mimeType ?? undefined,
        },
      });
    }

    return items;
  } catch (err) {
    console.warn("[MediaPickers] Failed to pick documents:", err);
    return [];
  }
}

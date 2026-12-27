import * as LocalAuthentication from "expo-local-authentication";

export type FolderAuthOutcome = "authenticated" | "cancelled" | "unavailable";

export async function canUseDeviceAuth(): Promise<boolean> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  return level !== LocalAuthentication.SecurityLevel.NONE;
}

export async function authenticateFolder(
  promptMessage: string,
): Promise<FolderAuthOutcome> {
  if (!(await canUseDeviceAuth())) return "unavailable";

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: "Cancel",
    disableDeviceFallback: false,
  });

  if (result.success) return "authenticated";
  if (
    result.error === "not_enrolled" ||
    result.error === "not_available" ||
    result.error === "passcode_not_set"
  ) {
    return "unavailable";
  }
  return "cancelled";
}

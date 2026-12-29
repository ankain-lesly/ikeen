import { AppState } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";

export type AuthOutcome = "authenticated" | "cancelled" | "unavailable";

const unlockedIds = new Set<string>();

AppState.addEventListener("change", (nextState) => {
  if (nextState === "background") {
    unlockedIds.clear();
  }
});

export function isUnlockedInSession(resourceId: string): boolean {
  return unlockedIds.has(resourceId);
}

export function markUnlockedInSession(resourceId: string): void {
  unlockedIds.add(resourceId);
}

export function clearUnlockedSession(): void {
  unlockedIds.clear();
}

export async function canUseDeviceAuth(): Promise<boolean> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  return level !== LocalAuthentication.SecurityLevel.NONE;
}

export async function authenticateDevice(
  promptMessage: string,
): Promise<AuthOutcome> {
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

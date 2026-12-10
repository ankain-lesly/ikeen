import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as QuickActions from "expo-quick-actions";
import { router, usePathname, useRootNavigationState } from "expo-router";

const QUICK_ACTION_ROUTES = [
  "/notes/create",
  "/scratchpad",
  "/agent",
  "/reminders",
] as const;

export type QuickActionHref = (typeof QUICK_ACTION_ROUTES)[number];

/**
 * Dynamic Android shortcuts matching the static `iosActions` configured in `app.json`.
 * Only registered on Android via `QuickActions.setItems` because static iOS actions
 * already appear before first launch and dynamic items would append duplicates on iOS.
 */
export const ANDROID_QUICK_ACTIONS: QuickActions.Action[] = [
  {
    id: "new-note",
    title: "New Note",
    icon: "shortcut_new_note",
    params: { href: "/notes/create" },
  },
  {
    id: "scratchpad",
    title: "Scratchpad",
    icon: "shortcut_scratchpad",
    params: { href: "/scratchpad" },
  },
  {
    id: "agent",
    title: "Ask iKeen",
    icon: "shortcut_agent",
    params: { href: "/agent" },
  },
  {
    id: "reminders",
    title: "Reminders",
    icon: "shortcut_reminders",
    params: { href: "/reminders" },
  },
];

function isQuickActionHref(value: unknown): value is QuickActionHref {
  return (
    typeof value === "string" &&
    (QUICK_ACTION_ROUTES as readonly string[]).includes(value)
  );
}

export function resolveQuickActionHref(
  action: QuickActions.Action | null | undefined,
): QuickActionHref | null {
  const href = action?.params?.href;
  return isQuickActionHref(href) ? href : null;
}

export async function registerAndroidQuickActions(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    const supported = await QuickActions.isSupported();
    if (!supported) return;
    await QuickActions.setItems(ANDROID_QUICK_ACTIONS);
  } catch (err) {
    console.warn("[QuickActions] Failed to set Android shortcuts:", err);
  }
}

let initialQuickActionConsumed = false;

/**
 * Registers Android home-screen shortcuts and routes both cold-start and warm-start
 * quick actions once Expo Router has resolved past the `/` onboarding redirect screen.
 */
export function QuickActionsHandler() {
  const pathname = usePathname();
  const rootNavState = useRootNavigationState();
  const isNavReady = Boolean(rootNavState?.key);

  const pathnameRef = useRef(pathname);
  const isNavReadyRef = useRef(isNavReady);
  const pendingHrefRef = useRef<QuickActionHref | null>(null);

  // Sync navigation readiness/path and flush any queued cold-start quick action
  useEffect(() => {
    pathnameRef.current = pathname;
    isNavReadyRef.current = isNavReady;

    if (!isNavReady || pathname === "/") return;

    const pendingHref = pendingHrefRef.current;
    if (!pendingHref) return;

    pendingHrefRef.current = null;
    if (pathname !== pendingHref) {
      router.push(pendingHref);
    }
  }, [isNavReady, pathname]);

  // Register dynamic Android shortcuts, capture initial cold-start action, and listen for warm triggers
  useEffect(() => {
    void registerAndroidQuickActions();

    const routeOrQueue = (action: QuickActions.Action | null | undefined) => {
      const href = resolveQuickActionHref(action);
      if (!href) return;

      if (isNavReadyRef.current && pathnameRef.current !== "/") {
        if (pathnameRef.current !== href) {
          router.push(href);
        }
      } else {
        pendingHrefRef.current = href;
      }
    };

    if (!initialQuickActionConsumed) {
      initialQuickActionConsumed = true;
      routeOrQueue(QuickActions.initial);
    }

    const subscription = QuickActions.addListener(routeOrQueue);
    return () => subscription.remove();
  }, []);

  return null;
}

import "../global.css";

import { useEffect, useMemo } from "react";
import {
  ActivityIndicator,
  AppState,
  StatusBar,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from "expo-router";
import * as Notifications from "expo-notifications";
import notifee, { EventType, type EventDetail } from "react-native-notify-kit";
import {
  ensureReminderChannelAsync,
  ACTION_COMPLETE_REMINDER,
  cancelReminderNotification,
  registerBackgroundNotificationHandler,
} from "@/lib/services/notification.service";
import {
  catchupAndReconcileRecurringReminders,
  toggleReminderCompleted,
} from "@/lib/queries/reminders";
import { openAgentChat } from "@/lib/agent-navigation";

registerBackgroundNotificationHandler(async (reminderId) => {
  await toggleReminderCompleted(reminderId);
});
import {
  registerPushTokenWithServerAsync,
  initPushTokenAuthListener,
} from "@/lib/services/push-token.service";
import * as SplashScreen from "expo-splash-screen";
import { useMigrations } from "drizzle-orm/expo-sqlite/migrator";
import { SafeAreaListener } from "react-native-safe-area-context";
import { Uniwind } from "uniwind";

import { db } from "@/db/client";
import { seedDefaultNotes } from "@/db/seed";
import migrations from "../../drizzle/migrations";
import { useTheme } from "@/hooks/use-theme";
import Toast from "react-native-toast-message";
import { toastConfig } from "@/lib/toast";
import { FeatureSheetHost } from "@/components/ui/feature-sheet-host";

import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useAuthStore } from "@/lib/auth/auth-store";
import { syncManager } from "@/lib/sync/sync-manager";
import { useSettingsStore } from "@/lib/settings/settings-store";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import {
  SCHEDULED_JOBS_KEY,
  SCHEDULED_RUNS_KEY,
} from "@/hooks/use-scheduled-jobs";
import { CheckForUpdatesMain } from "@/components/check-for-updates";
import { QuickActionsHandler } from "@/lib/quick-actions";

SplashScreen.preventAutoHideAsync();

export default function AppProvider() {
  const scheme = useColorScheme();
  const colors = useTheme();

  const MyTheme = useMemo(() => {
    const Theme = scheme === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...Theme,
      colors: {
        ...Theme.colors,
        background: colors.background, // Opaque screens prevent Android ScreenStack overdraw
        primary: colors.primary, // Brand color
        card: colors.card, // Card backgrounds
        text: colors.foreground, // Primary text
        border: colors.border,
        notification: colors.backgroundSelected,
      },
      fonts: {
        ...Theme.fonts,
      },
    };
  }, [scheme, colors]);

  return (
    <QueryClientProvider client={queryClient}>
      <KeyboardProvider>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <SafeAreaListener
            onChange={({ insets }) => Uniwind.updateInsets(insets)}>
            <ThemeProvider value={MyTheme}>
              <View className="bg-background flex-1">
                {/* Root App */}
                <RootDrawerLayout />
                <FeatureSheetHost />
                <Toast config={toastConfig} position="top" topOffset={50} />
                <StatusBar
                  barStyle={
                    scheme === "dark" ? "light-content" : "dark-content"
                  }
                />
                {/* Check Of Updates */}
                <CheckForUpdatesMain />
              </View>
            </ThemeProvider>
          </SafeAreaListener>
        </GestureHandlerRootView>
      </KeyboardProvider>
    </QueryClientProvider>
  );
}

function RootDrawerLayout() {
  const colors = useTheme();
  const { success, error } = useMigrations(db, migrations);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    const unsubscribe = initPushTokenAuthListener();
    if (isAuthenticated) {
      registerPushTokenWithServerAsync().catch((err) => {
        console.log("[PushToken] Registration error:", err);
      });
    }
    return unsubscribe;
  }, [isAuthenticated]);

  useEffect(() => {
    if (success) {
      seedDefaultNotes(db)
        .catch((err) => console.log("[🚨] Seeding error:", err))
        .finally(() => {
          SplashScreen.hideAsync();
          syncManager.init();
          catchupAndReconcileRecurringReminders().catch((err) => {
            console.log("[Reminders] Catchup error:", err);
          });
        });

      const subscription = AppState.addEventListener("change", (nextState) => {
        if (nextState === "active") {
          catchupAndReconcileRecurringReminders().catch(() => {});
        }
      });

      return () => subscription.remove();
    }
  }, [success]);

  useEffect(() => {
    ensureReminderChannelAsync().catch(() => {});

    const handleNotificationResponse = async (
      response: Notifications.NotificationResponse | null | undefined,
    ) => {
      if (!response) return;
      const actionIdentifier = response.actionIdentifier;
      const data = response.notification?.request?.content?.data;
      const noteId = data?.noteId as string | undefined;
      const reminderId = data?.reminderId as string | undefined;

      // Handle interactive notification action button: "Mark Done"
      if (actionIdentifier === ACTION_COMPLETE_REMINDER && reminderId) {
        try {
          await toggleReminderCompleted(reminderId);
          await cancelReminderNotification(reminderId);
        } catch (err) {
          console.warn(
            "[RootLayout] Failed to complete reminder from action:",
            err,
          );
        }
        return;
      }

      if (data?.type === "scheduled_job") {
        const runId = typeof data?.runId === "string" ? data.runId : undefined;
        if (runId) {
          router.push({
            pathname: "/scheduled/runs/[id]",
            params: { id: runId },
          });
        } else {
          router.push("/scheduled/runs");
        }
        return;
      }

      // Default tap or "View Note" button
      if (noteId) {
        router.push({
          pathname: "/notes/[id]",
          params: { id: noteId },
        });
      }
    };

    const handleNotifyKitEvent = async (
      type: EventType,
      detail: EventDetail,
    ) => {
      const data = detail.notification?.data;
      const noteId = typeof data?.noteId === "string" ? data.noteId : undefined;
      const reminderId =
        typeof data?.reminderId === "string" ? data.reminderId : undefined;

      if (
        type === EventType.ACTION_PRESS &&
        detail.pressAction?.id === ACTION_COMPLETE_REMINDER &&
        reminderId
      ) {
        try {
          await toggleReminderCompleted(reminderId);
          await cancelReminderNotification(reminderId);
        } catch (err) {
          console.warn(
            "[RootLayout] Failed to complete reminder from NotifyKit action:",
            err,
          );
        }
        return;
      }

      if (
        (type === EventType.PRESS || type === EventType.ACTION_PRESS) &&
        noteId
      ) {
        router.push({
          pathname: "/notes/[id]",
          params: { id: noteId },
        });
      }
    };

    notifee
      .getInitialNotification()
      .then((initial) => {
        if (initial?.notification) {
          void handleNotifyKitEvent(EventType.PRESS, {
            notification: initial.notification,
            pressAction: initial.pressAction,
          });
        }
      })
      .catch(() => {});

    const unsubscribeNotifee = notifee.onForegroundEvent(({ type, detail }) => {
      void handleNotifyKitEvent(type, detail);
    });

    Notifications.getLastNotificationResponseAsync()
      .then(handleNotificationResponse)
      .catch(() => {});

    const receivedSub = Notifications.addNotificationReceivedListener(
      (notification) => {
        const data = notification.request?.content?.data;
        if (data?.type === "scheduled_job") {
          void queryClient.invalidateQueries({ queryKey: SCHEDULED_RUNS_KEY });
          void queryClient.invalidateQueries({ queryKey: SCHEDULED_JOBS_KEY });
        }
      },
    );

    const subscription =
      Notifications.addNotificationResponseReceivedListener(
        handleNotificationResponse,
      );

    return () => {
      unsubscribeNotifee();
      receivedSub.remove();
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    useAuthStore.getState().init();
    const savedTheme = useSettingsStore.getState().theme;
    if (savedTheme) {
      Uniwind.setTheme(savedTheme);
    }
  }, []);

  if (error) {
    return (
      <View className="flex-1 justify-center items-center p-6 p-safe">
        <Text className="text-lg font-bold text-red-600 mb-2">
          Migration Failed
        </Text>
        <Text className="text-sm text-gray-600 text-center">
          {error.message}
        </Text>
      </View>
    );
  }

  if (!success) {
    return (
      <View className="flex-1 justify-center items-center p-6 p-safe">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          headerTintColor: colors.text,
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: "minimal",
        }}
        initialRouteName="index">
        <Stack.Screen name="index" />
        <Stack.Screen name="(drawer)" />
        <Stack.Screen
          name="(auth)"
          options={{
            presentation: "formSheet",
            sheetAllowedDetents: [0.75, 1.0],
            sheetGrabberVisible: true,
            headerShown: false,
            sheetCornerRadius: 20,
          }}
        />
        <Stack.Screen name="feedback" />
        <Stack.Screen name="notes" />
        <Stack.Screen name="folders/[id]" />
        <Stack.Screen name="agent" />
        <Stack.Screen name="scheduled/index" />
        <Stack.Screen name="scheduled/runs/index" />
        <Stack.Screen name="scheduled/runs/[id]" />
        <Stack.Screen name="scratchpad" />
        <Stack.Screen name="search" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="s/[slug]" />
        <Stack.Screen name="timeline" />
        <Stack.Screen name="expo-sharing" />
      </Stack>
      <QuickActionsHandler />
    </>
  );
}

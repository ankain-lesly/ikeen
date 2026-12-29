import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/build/react-navigation/elements";
import { Bell, SquarePen } from "lucide-react-native";

import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import { useTheme } from "@/hooks/use-theme";
import { useLiveNotes } from "@/lib/queries/notes";
import { NoteGridContainer } from "@/components/notes/notes-grid-container";
import * as Haptics from "@/lib/haptics";

function ReminderEmptyState() {
  const router = useRouter();
  const colors = useTheme();

  const handleCreateNote = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/notes/create");
  };

  return (
    <View className="py-20 items-center justify-center text-center gap-3 px-6">
      <Bell size={78} color={colors.textSecondary} strokeWidth={1} />

      <Text className="text-base text-text-secondary text-center max-w-64 leading-relaxed">
        Notes with scheduled reminders will appear here.
      </Text>
      <Pressable
        onPress={handleCreateNote}
        accessibilityRole="button"
        accessibilityLabel="Create Note"
        className="mt-3 px-5 py-2.5 rounded-xl bg-foreground flex-row items-center gap-2 active:opacity-75">
        <SquarePen size={18} color={colors.background} />
        <Text className="text-sm font-bold text-background">Create a Note</Text>
      </Pressable>
    </View>
  );
}

export default function RemindersScreen() {
  const colors = useTheme();

  // Query notes with active, uncompleted reminders
  const { data: notes = [], isLoading } = useLiveNotes({
    remindersOnly: true,
    withBlocks: true,
  });

  const headerHeight = useHeaderHeight();

  return (
    <View className="flex-1">
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerStyle: { backgroundColor: "transparent" },
          title: notes.length > 0 ? `Reminders (${notes.length})` : "Reminders",
        }}
      />
      <AppBackgroundSurface />

      {/* Loading state or Grid Container */}
      <View className="flex-1" style={{ paddingTop: headerHeight }}>
        {isLoading && notes.length === 0 ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <NoteGridContainer data={notes} empty={<ReminderEmptyState />} />
        )}
      </View>
    </View>
  );
}

import { Stack } from "expo-router";
import { useTheme } from "@/hooks/use-theme";

export default function NotesLayout() {
  const colors = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerTintColor: colors.text,
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
      }}>
      <Stack.Screen
        name="create-folder"
        options={{
          presentation: "formSheet",
          sheetAllowedDetents: [0.5, 0.75, 1.0],
          sheetGrabberVisible: true,
          headerShown: true,
          sheetCornerRadius: 20,
        }}
      />
    </Stack>
  );
}

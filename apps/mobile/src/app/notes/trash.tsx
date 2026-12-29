import { NoteGridContainer } from "@/components/notes/notes-grid-container";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import { useLiveNotes } from "@/lib/queries/notes";
import { Stack } from "expo-router";
import { useHeaderHeight } from "expo-router/build/react-navigation/elements";
import { View } from "react-native";

export default function NoteTrashScreen() {
  const headerHeight = useHeaderHeight();

  const { data: notes = [] } = useLiveNotes({
    includeDeleted: true,
  });

  const trashedNotes = notes.filter((n) => !!n.deletedAt);

  return (
    <View className="flex-1">
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerStyle: { backgroundColor: "transparent" },
          title: "Recycle Bin",
        }}
      />
      <AppBackgroundSurface />
      <View className="flex-1" style={{ paddingTop: headerHeight }}>
        <NoteGridContainer
          variant="trash"
          showFilter={false}
          data={trashedNotes}
          filter={{}}
          updateFilter={() => {}}
        />
      </View>
    </View>
  );
}

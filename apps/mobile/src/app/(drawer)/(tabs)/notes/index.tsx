import { useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useHeaderHeight } from "expo-router/build/react-navigation/elements";
import { useLiveNotes } from "@/lib/queries/notes";
import {
  hasActiveNotesFilters,
  type ListNotesOptions,
} from "@/lib/types/notes";
import { NotesHeader } from "@/components/notes/notes-header";
import { NotesFilterSheet } from "@/components/notes/notes-filter-sheet";
import { NoteGridContainer } from "@/components/notes/notes-grid-container";
import { NoteEmptyCard } from "@/components/notes/note-empty-card";
import { AnimatedEntryView } from "@/components/ui/animated";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";

export default function NotesScreen() {
  // Notes Filter State
  const [filter, setFilter] = useState<ListNotesOptions>({});
  const [isFilterSheetPresented, setIsFilterSheetPresented] = useState(false);

  // Reactive Queries
  const { data: notes = [] , isLoading} = useLiveNotes({
    ...filter,
  });

  // Extract unique available tags from notes
  const availableTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => {
      try {
        const parsed = JSON.parse(n.tags || "[]");
        if (Array.isArray(parsed)) {
          parsed.forEach((t) => {
            const clean = String(t).trim().toLowerCase().replace(/^#/, "");
            if (clean) set.add(clean);
          });
        }
      } catch {}
    });
    return Array.from(set).sort();
  }, [notes]);

  const hasActiveFilters = useMemo(
    () => hasActiveNotesFilters(filter),
    [filter],
  );

  const handleApplyFilters = (newFilter: ListNotesOptions) => {
    setFilter(newFilter);
    setIsFilterSheetPresented(false);
  };

  const headerHeight = useHeaderHeight();

  return (
    <View className="flex-1">
      <AppBackgroundSurface />
      {/*  Notes View Mode  */}
      <View className="flex-1" style={{ paddingTop: headerHeight }}>
        <NotesHeader
          filter={filter}
          onOpenFilter={() => setIsFilterSheetPresented(true)}
          hasActiveFilters={hasActiveFilters}
          updateFilter={(newFilter) => setFilter(newFilter)}
        />

        {isLoading ? (
          <View className="p-safe-offset-10 flex-1">
            <AnimatedEntryView className="p-4">
              <ActivityIndicator color={"grey"} />
            </AnimatedEntryView>
          </View>
        ) : (
          <NoteGridContainer
            filter={filter}
            updateFilter={(key, val) =>
              setFilter((prev) => ({ ...prev, [key]: val }))
            }
            data={notes}
            empty={<NoteEmptyCard />}
            // empty={
            //   <View className="items-center justify-center py-20 px-8">
            //     <View className="w-16 h-16 rounded-full items-center justify-center bg-background-element mb-3">
            //       <FileText size={32} color={colors.textSecondary} />
            //     </View>
            //     <ThemedText className="font-semibold text-base text-text text-center">
            //       {Object.keys(filter).length > 0
            //         ? "No matching notes"
            //         : "No notes yet"}
            //     </ThemedText>
            //     <Text className="text-xs text-text-secondary text-center mt-1.5 leading-relaxed">
            //       {Object.keys(filter).length > 0
            //         ? "Try searching for a different keyword or tag."
            //         : "Capture your thoughts, ideas, and architecture notes."}
            //     </Text>
            //   </View>
            // }
          />
        )}
      </View>

      {/* Notes Filter Sheet */}
      <NotesFilterSheet
        isPresented={isFilterSheetPresented}
        onDismiss={() => setIsFilterSheetPresented(false)}
        availableTags={availableTags}
        appliedFilter={filter}
        handleApplyFilters={handleApplyFilters}
      />
    </View>
  );
}

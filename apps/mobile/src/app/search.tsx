import React, { useCallback, useMemo, useState } from "react";
import { Alert, Keyboard, Platform, Pressable, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/build/react-navigation/elements";
import * as Haptics from "@/lib/haptics";
import {
  FileQuestion,
  Search,
  Tag,
  X,
} from "lucide-react-native";
import { Button, Column, Host, Row } from "@expo/ui";
import FilterIcon from "@expo/material-symbols/filter_list.xml";

import { ThemedText } from "@/components/ui/themed-text";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import { useTheme } from "@/hooks/use-theme";
import { createNote, searchNotes, useLiveNotes } from "@/lib/queries/notes";
import { hasActiveNotesFilters, ListNotesOptions, NoteWithBlocks } from "@/lib/types/notes";
import { NotesFilterSheet } from "@/components/notes/notes-filter-sheet";
import { NoteGridContainer } from "@/components/notes/notes-grid-container";
import { useRecentSearches } from "@/hooks/use-recent-search";
import { capitalize } from "@repo/utils";

export default function SearchScreen() {
  const router = useRouter();
  const colors = useTheme();
  const headerHeight = useHeaderHeight();

  const [notes, setNotes] = useState<NoteWithBlocks[]>([]);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ListNotesOptions>({});
  const [isFilterSheetPresented, setIsFilterSheetPresented] = useState(false);

  // Search history
  const { deleteSearch, history, saveSearch } = useRecentSearches();

  const handleClear = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setQuery("");
    setNotes([]);
  }, []);

  // Query all active notes to discover distinct tags dynamically
  const { data: allNotes = [] } = useLiveNotes({
    includeArchived: true,
  });

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const note of allNotes) {
      if (!note.tags) continue;
      try {
        const parsed = JSON.parse(note.tags);
        if (Array.isArray(parsed)) {
          for (const t of parsed) {
            if (typeof t === "string" && t.trim().length > 0) {
              tagSet.add(t.trim());
            }
          }
        }
      } catch {
        // Ignore unparseable tags
      }
    }
    return Array.from(tagSet);
  }, [allNotes]);

  const filteredNotes = notes ?? [];

  const handleCreateNoteFromQuery = useCallback(async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const newNote = await createNote({
        title: query.trim(),
        content: "",
        tags: filter.tag ? [filter.tag] : [],
      });
      router.replace({
        pathname: "/notes/[id]",
        params: { id: newNote.id },
      });
    } catch {
      Alert.alert("Error", "Failed to create note");
    }
  }, [query, filter.tag, router]);

  const handleSearch = useCallback(
    async (t: string, f: ListNotesOptions = filter) => {
      const res = await searchNotes(t, f);

      if (res?.length > 0 && t.trim().length > 0) await saveSearch(t);

      setNotes(res);
      setQuery(t);
      setFilter(f);
      Keyboard.dismiss();
    },
    [filter, saveSearch],
  );

  const isSearchActive = query.trim().length > 0;

  const hasActiveFilters = useMemo(
    () => hasActiveNotesFilters(filter),
    [filter],
  );

  return (
    <View className="flex-1">
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerStyle: { backgroundColor: "transparent" },
          title: "Search",
        }}
      />
      <Stack.SearchBar
        autoFocus
        placeholder="Search notes, tags, or content..."
        textColor={colors.text}
        hintTextColor={colors.textSecondary}
        headerIconColor={colors.text}
        tintColor={colors.primary}
        onChangeText={(e) => setQuery(e.nativeEvent.text)}
        onSearchButtonPress={(e) => void handleSearch(e.nativeEvent.text)}
        onCancelButtonPress={handleClear}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={
            Platform.OS === "ios"
              ? "line.3.horizontal.decrease.circle"
              : FilterIcon
          }
          onPress={() => {
            Haptics.selectionAsync();
            setIsFilterSheetPresented(true);
          }}
        />
      </Stack.Toolbar>

      <AppBackgroundSurface />
      <View
        className="flex-1 pb-safe w-full max-w-200 mx-auto"
        style={{ paddingTop: headerHeight }}>
        {/* Results Header / Summary */}
        <View className="border-b border-border/50">
          <View className="px-4 py-2.5 flex-row items-center justify-between">
            <ThemedText className="text-xs font-mono uppercase tracking-wider text-text-secondary">
              {isSearchActive
                ? `${filteredNotes.length} ${
                    filteredNotes.length === 1 ? "result" : "results"
                  }`
                : "Recent Notes"}
            </ThemedText>

            {(hasActiveFilters || filteredNotes.length > 0) && (
              <Pressable
                hitSlop={8}
                onPress={() => {
                  Haptics.selectionAsync();
                  setFilter({});
                  setQuery("");
                  setNotes([]);
                }}
                className="active:opacity-70">
                <ThemedText className="text-xs text-primary font-medium">
                  Clear All
                </ThemedText>
              </Pressable>
            )}
          </View>

          {!notes.length && !!history.length && (
            <View className="flex-row gap-1 flex-wrap px-5 pb-2">
              {history.map((term) => (
                <Pressable
                  key={term}
                  onPress={() => {
                    void handleSearch(term);
                  }}
                  className="pl-3 pr-1 py-1.5 rounded-full bg-background-element border border-border flex-row items-center gap-1">
                  <ThemedText className="text-sm text-text-secondary">
                    {capitalize(term)}
                  </ThemedText>
                  <Pressable
                    key={term}
                    onPress={async () => await deleteSearch(term)}
                    className="p-1.5 items-center">
                    <X size={12} color={colors.textSecondary} />
                  </Pressable>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {/* Recent search */}

        {/* Result List or Empty State */}
        <NoteGridContainer
          data={filteredNotes}
          filter={filter}
          updateFilter={(key, val) => setFilter((p) => ({ ...p, [key]: val }))}
          empty={
            <View className="items-center justify-center py-16 px-6">
              <View className="w-16 h-16 rounded-full bg-background-element items-center justify-center mb-4">
                {isSearchActive ? (
                  <FileQuestion size={32} color={colors.textSecondary} />
                ) : (
                  <Search size={32} color={colors.textSecondary} />
                )}
              </View>

              <ThemedText className="text-lg font-bold text-center text-text mb-1.5">
                {isSearchActive ? "No matching notes" : "Search your notes"}
              </ThemedText>

              <ThemedText className="text-sm text-center text-text-secondary mb-6 leading-5 max-w-70">
                {isSearchActive
                  ? `No notes match "${query}". Try searching with a different keyword or create a new note.`
                  : "Type in keywords, note titles, or select tags above to quickly find your notes."}
              </ThemedText>

              {isSearchActive ? (
                <View className="">
                  <Host matchContents>
                    <Column spacing={8}>
                      <Row spacing={8}>
                        <Button
                          variant="filled"
                          label={`Create note "${query.slice(0, 18)}..."`}
                          onPress={handleCreateNoteFromQuery}
                          style={{
                            height: 44,
                            paddingHorizontal: 16,
                            borderRadius: 12,
                          }}
                        />
                      </Row>
                      {/* <Row spacing={8}>
                        <Button
                          variant="outlined"
                          label="Clear Search"
                          onPress={handleClear}
                          style={{
                            height: 44,
                            paddingHorizontal: 16,
                            borderRadius: 12,
                          }}
                        />
                      </Row> */}
                    </Column>
                  </Host>
                </View>
              ) : availableTags.length > 0 ? (
                <View className="w-full mt-2">
                  <ThemedText className="text-xs font-mono uppercase text-text-secondary text-center mb-3">
                    Popular Tags
                  </ThemedText>
                  <View className="flex-row flex-wrap justify-center gap-2">
                    {availableTags.slice(0, 6).map((tag) => (
                      <Pressable
                        key={tag}
                        onPress={() => {
                          handleSearch("", { tag });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-background-element border border-border flex-row items-center gap-1 active:opacity-70">
                        <Tag size={12} color={colors.textSecondary} />
                        <ThemedText className="text-xs text-text-secondary">
                          #{tag}
                        </ThemedText>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
          }
        />

        {/* Notes Filter Sheet */}
        <NotesFilterSheet
          isPresented={isFilterSheetPresented}
          onDismiss={() => setIsFilterSheetPresented(false)}
          availableTags={availableTags}
          appliedFilter={filter}
          handleApplyFilters={(nextFilter) => {
            setIsFilterSheetPresented(false);
            handleSearch(query, nextFilter);
          }}
        />
      </View>
    </View>
  );
}

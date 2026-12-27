import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { ChevronLeft, RotateCcw, Trash2 } from "lucide-react";
import { useTheme } from "@/hooks/use-theme";
import { toast } from "@/lib/toast";
import { STORAGE_KEYS } from "@/lib/settings/storage-keys";
import { useFeatureDiscoveryStore } from "@/lib/settings/feature-discovery-store";

const KNOWN_ENTRIES = Object.entries(STORAGE_KEYS) as [string, string][];
const KNOWN_KEY_SET = new Set(Object.values(STORAGE_KEYS));

export default function DevStorageRegistryScreen() {
  const colors = useTheme();
  const [existingKeys, setExistingKeys] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    setExistingKeys(new Set(await AsyncStorage.getAllKeys()));
  }, []);

  useEffect(() => {
    if (!__DEV__) {
      router.back();
      return;
    }
    let cancelled = false;
    void AsyncStorage.getAllKeys().then((keys) => {
      if (!cancelled) setExistingKeys(new Set(keys));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!__DEV__) return null;

  const extraKeys = [...existingKeys].filter((k) => !KNOWN_KEY_SET.has(k as never));

  const handleResetKey = async (key: string, label: string) => {
    await AsyncStorage.removeItem(key);
    if (key === STORAGE_KEYS.FEATURE_DISCOVERY) {
      useFeatureDiscoveryStore.setState({ seen: {} });
    }
    toast.success(`Reset ${label}`);
    void refresh();
  };

  const handleResetAll = () => {
    const allKeys = [...existingKeys];
    if (allKeys.length === 0) return;
    Alert.alert("Reset All Storage Keys", `Remove ${allKeys.length} entries?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reset All",
        style: "destructive",
        onPress: async () => {
          await AsyncStorage.multiRemove(allKeys);
          useFeatureDiscoveryStore.setState({ seen: {} });
          toast.success("All storage keys cleared");
          void refresh();
        },
      },
    ]);
  };

  return (
    <View className="flex-1 bg-background pt-safe">
      <View className="px-4 py-2.5 flex-row items-center justify-between border-b border-border/60">
        <Pressable onPress={() => router.back()} hitSlop={8} className="w-8 h-8 rounded-full items-center justify-center active:opacity-70">
          <ChevronLeft size={22} color={colors.text} />
        </Pressable>
        <Text className="text-base font-semibold text-text">Storage Registry (Dev)</Text>
        <Pressable onPress={handleResetAll} hitSlop={8} className="px-2 py-1 rounded-lg active:opacity-70">
          <Trash2 size={18} color="#ef4444" />
        </Pressable>
      </View>

      <ScrollView className="flex-1 px-4" contentContainerClassName="py-4 gap-2 pb-12">
        {[...KNOWN_ENTRIES, ...extraKeys.map((k): [string, string] => [k, k])].map(([label, key]) => {
          const isSet = existingKeys.has(key);
          return (
            <View key={key} className="p-3 rounded-2xl bg-card border border-border flex-row items-center justify-between gap-3">
              <View className="flex-1 min-w-0">
                <Text className="text-sm font-medium text-text" numberOfLines={1}>{label}</Text>
                <Text className="text-[11px] font-mono text-text-secondary mt-0.5" numberOfLines={1}>{key}</Text>
              </View>
              <Pressable
                disabled={!isSet}
                onPress={() => void handleResetKey(key, label)}
                className={`px-3 py-1.5 rounded-full flex-row items-center gap-1.5 border ${
                  isSet ? "border-border bg-background-element active:opacity-70" : "border-transparent opacity-35"
                }`}>
                <RotateCcw size={13} color={colors.text} />
                <Text className="text-xs font-medium text-text">{isSet ? "Reset" : "Empty"}</Text>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

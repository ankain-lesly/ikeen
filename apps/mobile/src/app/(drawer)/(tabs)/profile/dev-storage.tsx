import { useCallback, useEffect, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack, router } from "expo-router";
import { RotateCcw } from "lucide-react-native";
import DeleteIcon from "@expo/material-symbols/delete.xml";
import { useTheme } from "@/hooks/use-theme";
import { useAuthStore } from "@/lib/auth/auth-store";
import { toast } from "@/lib/toast";
import { STORAGE_KEYS } from "@/lib/settings/storage-keys";
import { useFeatureDiscoveryStore } from "@/lib/settings/feature-discovery-store";

const KNOWN_ENTRIES = Object.entries(STORAGE_KEYS) as [string, string][];
const KNOWN_KEY_SET = new Set(Object.values(STORAGE_KEYS));

export default function DevStorageRegistryScreen() {
  const colors = useTheme();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.type === "admin";
  const [existingKeys, setExistingKeys] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    setExistingKeys(new Set(await AsyncStorage.getAllKeys()));
  }, []);

  useEffect(() => {
    if (!isAdmin) {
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
  }, [isAdmin]);

  if (!isAdmin) return null;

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
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Storage Registry",
        }}
      />
      <Stack.Toolbar placement="right" tintColor={colors.text}>
        <Stack.Toolbar.Button
          icon={Platform.OS === "ios" ? "trash" : DeleteIcon}
          onPress={handleResetAll}
        />
      </Stack.Toolbar>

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

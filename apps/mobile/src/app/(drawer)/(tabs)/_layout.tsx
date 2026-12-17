import { View } from "react-native";
import AppTabs from "@/components/app-tabs";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";

export default function TabsLayout() {
  return (
    <View className="flex-1">
      <AppBackgroundSurface />
      {/* Tabs Setup */}
      <AppTabs />
    </View>
  );
}

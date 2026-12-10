import { Drawer } from "expo-router/drawer";
import { useTheme } from "@/hooks/use-theme";
import { AppDrawerContent } from "@/components/app-drawer-content";

export default function DrawerLayout() {
  const colors = useTheme();

  return (
    <Drawer
      backBehavior="none"
      drawerContent={AppDrawerContent}
      screenOptions={{
        headerShown: false,
        drawerStyle: {
          backgroundColor: colors.background,
          width: 290,
        },
        drawerActiveTintColor: colors.primary,
        drawerInactiveTintColor: colors.textSecondary,
        drawerType: "slide",
      }}
      initialRouteName="index">
      <Drawer.Screen name="index" />
      <Drawer.Screen name="agent" />
      <Drawer.Screen name="scratchpad" />
      <Drawer.Screen name="search" />
      <Drawer.Screen name="reminders" />
      <Drawer.Screen name="notes" />
      <Drawer.Screen name="s/[slug]" options={{ swipeEnabled: false }} />
      <Drawer.Screen name="expo-sharing" options={{ swipeEnabled: false }} />
      <Drawer.Screen name="folders/[id]" />
      <Drawer.Screen name="(tabs)" />
    </Drawer>
  );
}

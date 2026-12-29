import { Drawer } from "expo-router/drawer";
import { useTheme } from "@/hooks/use-theme";
import { AppDrawerContent } from "@/components/app-drawer-content";

export default function DrawerLayout() {
  const colors = useTheme();

  return (
    <Drawer
      drawerContent={(props) => <AppDrawerContent {...props} />}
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
      initialRouteName="(tabs)">
      <Drawer.Screen name="(tabs)" />
    </Drawer>
  );
}

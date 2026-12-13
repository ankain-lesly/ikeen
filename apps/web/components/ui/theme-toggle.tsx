"use client";

import * as React from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import {
  ensureSystemThemeListener,
  useThemeStore,
  type ThemeMode,
} from "@/lib/stores/theme-store";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const emptySubscribe = () => () => {};

const THEME_OPTIONS: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const isClient = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  React.useEffect(() => {
    ensureSystemThemeListener();
  }, []);

  const ActiveIcon =
    !isClient || theme === "system"
      ? Monitor
      : theme === "light"
        ? Sun
        : Moon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Select theme"
            title="Select theme"
            className={
              className ?? "size-8 text-muted-foreground hover:text-foreground"
            }
          >
            <ActiveIcon className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-36">
        {THEME_OPTIONS.map((option) => {
          const Icon = option.icon;
          const isActive = isClient && theme === option.value;
          return (
            <DropdownMenuItem
              key={option.value}
              onClick={() => setTheme(option.value)}
              className="flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Icon className="size-3.5 text-muted-foreground" />
                <span>{option.label}</span>
              </span>
              {isActive && <Check className="size-3.5 text-primary" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

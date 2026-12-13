"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type ThemeMode = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

interface ThemeState {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
}

export function resolveTheme(theme: ThemeMode): ResolvedTheme {
  if (theme === "light" || theme === "dark") return theme;
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function applyThemeToDom(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(theme);
  const root = document.documentElement;
  root.classList.remove("dark", "light");
  root.classList.add(resolved);
}

let mediaListenerAttached = false;

export function ensureSystemThemeListener() {
  if (mediaListenerAttached || typeof window === "undefined") return;
  mediaListenerAttached = true;
  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  mediaQuery.addEventListener("change", () => {
    if (useThemeStore.getState().theme === "system") {
      applyThemeToDom("system");
    }
  });
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: "system",
      setTheme: (theme) => {
        applyThemeToDom(theme);
        ensureSystemThemeListener();
        set({ theme });
      },
      toggleTheme: () => {
        const current = resolveTheme(get().theme);
        const next: ThemeMode = current === "dark" ? "light" : "dark";
        applyThemeToDom(next);
        set({ theme: next });
      },
    }),
    {
      name: "ikeen_theme",
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (state) => {
        const activeTheme = state?.theme ?? "system";
        applyThemeToDom(activeTheme);
        ensureSystemThemeListener();
      },
    },
  ),
);

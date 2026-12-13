"use client";

import { create } from "zustand";

export type AuthModalMode = "login" | "register" | "forgot" | "reset";
export type AuthPlanIntent = "byok" | "pro";

export const PLAN_INTENT_LABELS: Record<AuthPlanIntent, string> = {
  byok: "BYOK ($4.99/mo)",
  pro: "Pro ($14.99/mo)",
};

export interface AuthIntentOptions {
  plan: AuthPlanIntent;
  label?: string;
}

interface AuthUiState {
  isAuthOpen: boolean;
  authMode: AuthModalMode;
  intentPlan: AuthPlanIntent | null;
  intentLabel: string | null;
  openAuth: (mode?: AuthModalMode, intent?: AuthIntentOptions) => void;
  clearIntent: () => void;
  closeAuth: () => void;
}

export const useAuthUiStore = create<AuthUiState>((set) => ({
  isAuthOpen: false,
  authMode: "login",
  intentPlan: null,
  intentLabel: null,
  openAuth: (authMode = "login", intent) =>
    set({
      isAuthOpen: true,
      authMode,
      intentPlan: intent?.plan ?? null,
      intentLabel: intent ? (intent.label ?? PLAN_INTENT_LABELS[intent.plan]) : null,
    }),
  clearIntent: () => set({ intentPlan: null, intentLabel: null }),
  closeAuth: () => set({ isAuthOpen: false, intentPlan: null, intentLabel: null }),
}));

import { create } from "zustand";
import type { UIMessage } from "ai";
import * as Crypto from "expo-crypto";

export interface AgentHandoffAttachment {
  url: string;
  mediaType: string;
  filename: string;
}

export interface AgentSessionState {
  id: string;
  title?: string;
  messages: UIMessage[];
  input: string;
}

interface AgentSessionStore {
  session: AgentSessionState;
  pendingAttachment: AgentHandoffAttachment | null;
  setSession: (session: Partial<AgentSessionState> & { id: string }) => void;
  updateTitle: (title: string) => void;
  updateMessages: (messages: UIMessage[]) => void;
  setInput: (input: string) => void;
  setPendingAttachment: (attachment: AgentHandoffAttachment | null) => void;
  clearPendingAttachment: () => void;
  resetSession: () => void;
}

const createInitialSession = (): AgentSessionState => ({
  id: Crypto.randomUUID(),
  title: undefined,
  messages: [],
  input: "",
});

export const useAgentSession = create<AgentSessionStore>((set) => ({
  session: createInitialSession(),
  pendingAttachment: null,

  setSession: (newSession) =>
    set((state) => ({
      session: {
        ...state.session,
        ...newSession,
        title: newSession.title ?? state.session.title,
        messages: newSession.messages ?? state.session.messages,
        input: newSession.input ?? state.session.input,
      },
    })),

  updateTitle: (title: string) =>
    set((state) => ({
      session: {
        ...state.session,
        title,
      },
    })),

  updateMessages: (messages: UIMessage[]) =>
    set((state) => ({
      session: {
        ...state.session,
        messages,
      },
    })),

  setInput: (input: string) =>
    set((state) => ({
      session: {
        ...state.session,
        input,
      },
    })),

  setPendingAttachment: (pendingAttachment) => set({ pendingAttachment }),

  clearPendingAttachment: () => set({ pendingAttachment: null }),

  resetSession: () =>
    set(() => ({
      session: createInitialSession(),
    })),
}));

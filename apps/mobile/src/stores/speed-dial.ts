import { create } from "zustand";

interface SpeedDialState {
  isOpen: boolean;
  isAudioSheetOpen: boolean;
  toggleMenu: () => void;
  closeMenu: () => void;
  openAudioSheet: () => void;
  closeAudioSheet: () => void;
}

export const useSpeedDialStore = create<SpeedDialState>((set) => ({
  isOpen: false,
  isAudioSheetOpen: false,
  toggleMenu: () => set((state) => ({ isOpen: !state.isOpen })),
  closeMenu: () => set({ isOpen: false }),
  openAudioSheet: () => set({ isOpen: false, isAudioSheetOpen: true }),
  closeAudioSheet: () => set({ isAudioSheetOpen: false }),
}));

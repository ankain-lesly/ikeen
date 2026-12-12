import { create } from "zustand";

interface FeedbackState {
  open: boolean;
  openFeedback: () => void;
  closeFeedback: () => void;
  setOpen: (open: boolean) => void;
}

export const useFeedbackStore = create<FeedbackState>((set) => ({
  open: false,
  openFeedback: () => set({ open: true }),
  closeFeedback: () => set({ open: false }),
  setOpen: (open) => set({ open }),
}));

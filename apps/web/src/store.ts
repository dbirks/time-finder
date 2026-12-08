import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ViewId = 'rings' | 'timeline' | 'polar' | 'globe' | 'map';
export type ThemeMode = 'system' | 'light' | 'dark';

export interface UiState {
  view: ViewId;
  theme: ThemeMode;
  setView: (view: ViewId) => void;
  setTheme: (theme: ThemeMode) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      view: 'rings',
      theme: 'system',
      setView: (view) => set({ view }),
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: 'time-finder:v1:ui',
      partialize: (state) => ({
        view: state.view,
        theme: state.theme,
      }),
    },
  ),
);

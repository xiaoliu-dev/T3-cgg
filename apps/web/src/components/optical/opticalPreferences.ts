import { create } from "zustand";

export interface OpticalPreferences {
  /** Stage 1: Merge consecutive timeline work bars into one compact execution card. */
  readonly executionCard: boolean;
  /** Stage 2: Soft optical dot-grid glow above the composer while sending/processing. */
  readonly composerBeam: boolean;
  /** Stage 2: Two original state-reactive SVG pixel pets on the composer top-right edge. */
  readonly pixelCompanions: boolean;
  /** Stage 3: Optical model picker styling with bottom gradient reasoning slider. */
  readonly modelEffortSlider: boolean;
  /** Stage 4: Four-pill optical telemetry bar and header usage dashboard button. */
  readonly telemetryBar: boolean;
}

export type OpticalPreferenceKey = keyof OpticalPreferences;

export const DEFAULT_OPTICAL_PREFERENCES: OpticalPreferences = {
  executionCard: true,
  composerBeam: true,
  pixelCompanions: false,
  modelEffortSlider: true,
  telemetryBar: true,
};

const STORAGE_KEY = "t3-agy:optical-preferences:v1";

function readStoredPreferences(): OpticalPreferences {
  if (typeof window === "undefined") return { ...DEFAULT_OPTICAL_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_OPTICAL_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<Record<OpticalPreferenceKey, unknown>>;
    return {
      executionCard:
        typeof parsed.executionCard === "boolean"
          ? parsed.executionCard
          : DEFAULT_OPTICAL_PREFERENCES.executionCard,
      composerBeam:
        typeof parsed.composerBeam === "boolean"
          ? parsed.composerBeam
          : DEFAULT_OPTICAL_PREFERENCES.composerBeam,
      pixelCompanions:
        typeof parsed.pixelCompanions === "boolean"
          ? parsed.pixelCompanions
          : DEFAULT_OPTICAL_PREFERENCES.pixelCompanions,
      modelEffortSlider:
        typeof parsed.modelEffortSlider === "boolean"
          ? parsed.modelEffortSlider
          : DEFAULT_OPTICAL_PREFERENCES.modelEffortSlider,
      telemetryBar:
        typeof parsed.telemetryBar === "boolean"
          ? parsed.telemetryBar
          : DEFAULT_OPTICAL_PREFERENCES.telemetryBar,
    };
  } catch {
    return { ...DEFAULT_OPTICAL_PREFERENCES };
  }
}

function writeStoredPreferences(prefs: OpticalPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

interface OpticalPreferencesStore {
  readonly preferences: OpticalPreferences;
  readonly setPreference: (key: OpticalPreferenceKey, enabled: boolean) => void;
  readonly resetPreferences: () => void;
}

export const useOpticalPreferencesStore = create<OpticalPreferencesStore>((set) => ({
  preferences: readStoredPreferences(),
  setPreference: (key, enabled) =>
    set((state) => {
      if (state.preferences[key] === enabled) return state;
      const next: OpticalPreferences = { ...state.preferences, [key]: enabled };
      writeStoredPreferences(next);
      return { preferences: next };
    }),
  resetPreferences: () =>
    set(() => {
      const next = { ...DEFAULT_OPTICAL_PREFERENCES };
      writeStoredPreferences(next);
      return { preferences: next };
    }),
}));

export function useOpticalPreference(key: OpticalPreferenceKey): boolean {
  return useOpticalPreferencesStore((state) => state.preferences[key]);
}

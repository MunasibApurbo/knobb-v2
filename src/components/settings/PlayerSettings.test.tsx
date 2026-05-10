import type { ButtonHTMLAttributes, ReactNode } from "react";
import { render, screen } from "@testing-library/react";

import { PlayerSettings } from "@/components/settings/PlayerSettings";

const mockPlayerState = {
  currentTrack: null,
  autoplayEnabled: true,
  crossfadeDuration: 6,
  quality: "HIGH",
  resolvedAudioQuality: "HIGH",
  resolvedAudioQualityLabel: null,
  resolvedAvailableAudioQualityLabels: [],
  setCrossfadeDuration: vi.fn(),
  setQuality: vi.fn(),
  setSleepTimer: vi.fn(),
  sleepTimerEndsAt: null,
  normalizationEnabled: false,
  setNormalizationEnabled: vi.fn(),
  preservePitchEnabled: true,
  setPreservePitchEnabled: vi.fn(),
  equalizerEnabled: false,
  setEqualizerEnabled: vi.fn(),
};

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
}));

vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DropdownMenuContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/player/VolumeBar", () => ({
  VolumeBar: () => <div data-testid="volume-bar" />,
}));

vi.mock("@/components/ui/switch", () => ({
  Switch: ({
    checked,
    onCheckedChange,
  }: {
    checked: boolean;
    onCheckedChange: (next: boolean) => void;
  }) => (
    <input
      aria-label="toggle"
      checked={checked}
      type="checkbox"
      onChange={(event) => onCheckedChange(event.target.checked)}
    />
  ),
}));

vi.mock("@/contexts/SettingsContext", () => ({
  useSettings: () => ({
    seekbarStyle: "visualizer",
  }),
}));

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({
    language: "en",
  }),
}));

vi.mock("@/contexts/PlayerContext", () => ({
  usePlayer: () => mockPlayerState,
}));

vi.mock("@/lib/audio/audioQuality", () => ({
  formatAudioQualityLabel: vi.fn(() => "High"),
  getAudioQualityOptionsForSource: vi.fn(() => []),
  getAudioQualityOptionsForTrack: vi.fn(() => []),
  getHighestResolvedAudioQuality: vi.fn(() => null),
  getAudioQualityTierFromResolvedLabel: vi.fn(() => null),
  getEffectivePlaybackQuality: vi.fn(() => "HIGH"),
  getPlayableAudioQualityForTrack: vi.fn(() => "HIGH"),
  getSupportedAudioQualities: vi.fn(() => ["LOW", "HIGH", "LOSSLESS", "MAX"]),
}));

vi.mock("@/lib/utils/librarySources", () => ({
  getTrackSource: vi.fn(() => null),
}));

describe("PlayerSettings", () => {
  beforeEach(() => {
    Object.assign(mockPlayerState, {
      currentTrack: null,
      autoplayEnabled: true,
      crossfadeDuration: 6,
      quality: "HIGH",
      resolvedAudioQuality: "HIGH",
      resolvedAudioQualityLabel: null,
      resolvedAvailableAudioQualityLabels: [],
      sleepTimerEndsAt: null,
      normalizationEnabled: false,
      preservePitchEnabled: true,
      equalizerEnabled: false,
    });
  });

  it("renders the core playback utility sections", () => {
    render(<PlayerSettings />);

    expect(screen.getByText("Crossfade")).toBeInTheDocument();
    expect(screen.getByText("Sleep Timer")).toBeInTheDocument();
    expect(screen.getAllByTestId("volume-bar")).toHaveLength(2);
  });
});

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";

import { PlayerSettings } from "@/components/settings/PlayerSettings";

const setAutoplayEnabled = vi.fn();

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

vi.mock("@/contexts/PlayerContext", () => ({
  usePlayer: () => ({
    currentTrack: null,
    autoplayEnabled: true,
    crossfadeDuration: 6,
    normalization: false,
    playbackSpeed: 1,
    preservePitch: true,
    quality: "HIGH",
    resolvedAudioQuality: "HIGH",
    resolvedAudioQualityLabel: null,
    resolvedAvailableAudioQualityLabels: [],
    setAutoplayEnabled,
    setCrossfadeDuration: vi.fn(),
    setPlaybackSpeed: vi.fn(),
    setPreservePitch: vi.fn(),
    setQuality: vi.fn(),
    setSleepTimer: vi.fn(),
    sleepTimerEndsAt: null,
    toggleNormalization: vi.fn(),
  }),
}));

vi.mock("@/lib/audio/audioQuality", () => ({
  formatAudioQualityLabel: vi.fn(() => "High"),
  getAudioQualityOptionsForTrack: vi.fn(() => []),
  getHighestResolvedAudioQuality: vi.fn(() => null),
  getAudioQualityTierFromResolvedLabel: vi.fn(() => null),
  getEffectivePlaybackQuality: vi.fn(() => "HIGH"),
  getPlayableAudioQualityForTrack: vi.fn(() => "HIGH"),
}));

vi.mock("@/lib/utils/librarySources", () => ({
  getTrackSource: vi.fn(() => null),
}));

describe("PlayerSettings", () => {
  beforeEach(() => {
    setAutoplayEnabled.mockReset();
  });

  it("renders an autoplay toggle and wires it to the player context", () => {
    render(<PlayerSettings />);

    expect(screen.getByText("Autoplay")).toBeInTheDocument();

    fireEvent.click(screen.getAllByLabelText("toggle")[0]);

    expect(setAutoplayEnabled).toHaveBeenCalledWith(false);
  });
});

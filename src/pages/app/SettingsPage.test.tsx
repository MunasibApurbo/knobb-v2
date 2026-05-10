import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import SettingsPage from "@/pages/app/SettingsPage";

const authMocks = vi.hoisted(() => ({
  user: null as { id: string } | null,
}));

const navigate = vi.fn();
const setCrossfadeDuration = vi.fn();
const setPlaybackSpeed = vi.fn();
const setPreservePitch = vi.fn();
const setSleepTimer = vi.fn();
const setQuality = vi.fn();
const setAutoQualityEnabled = vi.fn();
const setMonoAudioEnabled = vi.fn();
const toggleNormalization = vi.fn();
const toggleEqualizer = vi.fn();
const setEqBandGain = vi.fn();
const applyEqPreset = vi.fn();
const resetEqualizer = vi.fn();
const setPreampDb = vi.fn();

const translations: Record<string, string> = {
  "settings.title": "Settings",
  "settings.searchAria": "Search settings",
  "settings.searchPlaceholder": "Search settings",
  "settings.account": "Account",
  "settings.language": "Language",
  "settings.audioQuality": "Audio quality",
  "settings.playback": "Playback",
  "settings.downloads": "Downloads",
  "settings.yourLibrary": "Your Library",
  "settings.display": "Display",
  "settings.storage": "Storage",
  "settings.guest": "Guest",
  "settings.signInManage": "Sign in to manage account settings",
  "settings.signIn": "Sign in",
  "settings.chooseLanguage": "Choose language",
  "settings.languageDescription": "Changes are applied immediately across the app chrome.",
  "settings.languageEnglish": "English",
  "settings.languageBangla": "Bangla",
  "settings.streamingQuality": "Streaming quality",
  "settings.tidalPlaybackProvider": "Playback provider",
  "settings.tidalPlaybackProviderDescription": "Choose whether HiFi or Qobuz is tried first for catalog playback.",
  "settings.tidalPlaybackProviderQobuz": "Qobuz first",
  "settings.tidalPlaybackProviderHifi": "HiFi first",
  "settings.hifiHost": "HiFi server URL",
  "settings.hifiHostDescription": "Enter the base URL of your HiFi server. Playback will use it automatically.",
  "settings.hifiHostBuiltInDescription": "This build already includes its HiFi connection and will use it automatically when HiFi first is selected.",
  "settings.adaptiveStreaming": "Adaptive streaming",
  "settings.adaptiveStreamingDescription": "Automatically adjust playback quality when connection conditions change.",
  "settings.equalizer": "Equalizer",
  "settings.monoAudio": "Mono audio",
  "settings.monoAudioDescription": "Sum left and right channels into a single mono output.",
  "settings.volumeNormalization": "Volume leveling (compressor)",
  "settings.volumeNormalizationDescription": "Applies a fixed dynamics compressor for steadier playback levels. This is not true loudness normalization.",
  "settings.playbackSpeed": "Playback speed",
  "settings.playbackSpeedDescription": "Choose the default playback rate used by the player.",
  "settings.preservePitch": "Preserve pitch",
  "settings.preservePitchDescription": "Keep the original vocal pitch when playback speed changes.",
  "settings.crossfade": "Crossfade",
  "settings.crossfadeDescription": "Blend the current track into the next one when playback advances.",
  "settings.sleepTimer": "Sleep timer",
  "settings.sleepTimerDescription": "Automatically stop playback after the selected time.",
  "settings.optionOff": "Off",
  "settings.bulkDownloadMethodFiles": "Individual files",
  "settings.bulkDownloadMethodZip": "ZIP archive",
  "settings.downloadQualityHigh": "High",
  "settings.downloadQualityLossless": "Lossless",
  "settings.losslessContainerFlac": "FLAC",
  "settings.losslessContainerSource": "Source",
  "settings.bottomPlayerStyleCurrent": "Current",
  "settings.bottomPlayerStyleBlack": "Black",
  "settings.pageDensityComfortable": "Comfortable",
  "settings.pageDensityCompact": "Compact",
  "settings.fontDefault": "Default (Outfit)",
  "settings.fontGrotesk": "Space Grotesk",
  "settings.fontInter": "Inter",
  "settings.fontPoppins": "Poppins",
  "settings.fontNunito": "Nunito",
  "settings.libraryCardStyleCover": "Cover",
  "settings.libraryCardStyleList": "List",
  "settings.rightPanelStyleClassic": "Classic",
  "settings.rightPanelStyleArtwork": "Artwork blur",
  "settings.optionShow": "Show",
  "settings.optionHide": "Hide",
  "settings.optionYes": "Yes",
  "settings.optionNo": "No",
  "settings.dynamicCards": "Dynamic cards",
  "settings.dynamicCardsDescription": "Give library cards a more animated treatment.",
  "settings.dynamicCardsEnabledOption": "Dynamic",
  "settings.dynamicCardsDisabledOption": "Standard",
  "settings.showScrollbar": "Show scrollbar",
  "settings.showScrollbarDescription": "Keep the browser scrollbar visible throughout the app.",
  "settings.keyboardShortcuts": "Keyboard shortcuts",
  "settings.keyboardShortcutsDescription": "Review the key commands available across the app.",
  "settings.viewShortcuts": "View shortcuts",
  "settings.libraryCardStyle": "Library card style",
  "settings.libraryCardStyleDescription": "Choose how library cards are displayed.",
  "settings.rightPanelStyle": "Right panel style",
  "settings.rightPanelStyleDescription": "Control the visual treatment of the right panel.",
  "settings.rightPanelAutoOpen": "Right panel auto-open",
  "settings.rightPanelAutoOpenDescription": "Decide when the right panel opens automatically.",
  "settings.rightPanelAutoOpenAlways": "Always",
  "settings.rightPanelAutoOpenWhilePlaying": "While playing",
  "settings.rightPanelAutoOpenNever": "Never",
  "settings.bottomPlayerStyle": "Bottom player style",
  "settings.bottomPlayerStyleDescription": "Choose the bottom player appearance.",
  "settings.qualityBadge": "Quality badge",
  "settings.qualityBadgeDescription": "Show the current quality label in the player.",
  "settings.seekbarStyle": "Seekbar style",
  "settings.seekbarStyleDescription": "Pick the primary seekbar presentation.",
  "settings.seekbarStyleVisualizer": "Visualizer",
  "settings.seekbarStyleCapsule": "Capsule",
  "settings.seekbarStyleMaterial": "Google Material",
  "settings.touchPlaybackBatterySaver": "iPad battery saver",
  "settings.touchPlaybackBatterySaverDescription": "Prefer lighter playback surfaces on touch devices.",
  "settings.touchPlaybackBatterySaverOn": "On",
  "settings.touchPlaybackBatterySaverOff": "Off",
  "settings.fullScreenLyrics": "Full-screen lyrics",
  "settings.fullScreenLyricsDescription": "Show synced lyrics in the full-screen player.",
  "settings.fullScreenBackgroundColor": "Full-screen background color",
  "settings.fullScreenBackgroundColorDescription": "Choose whether fullscreen uses a neutral black overlay or a tint pulled from the current artwork.",
  "settings.fullScreenBackgroundColorBlack": "Black",
  "settings.fullScreenBackgroundColorArtwork": "Artwork tint",
  "settings.fullScreenBackgroundColorCustom": "Custom",
  "settings.fullScreenBackgroundCustomColor": "Full-screen custom color",
  "settings.fullScreenBackgroundCustomColorDescription": "Pick the tint used by the fullscreen overlay when the background color mode is set to Custom.",
  "settings.fullScreenBackgroundBlur": "Full-screen background blur",
  "settings.fullScreenBackgroundBlurDescription": "Adjust background blur in the full-screen player.",
  "settings.fullScreenBackgroundDarkness": "Full-screen background darkness",
  "settings.fullScreenBackgroundDarknessDescription": "Adjust the background overlay depth in the full-screen player.",
  "settings.cardSize": "Card size",
  "settings.cardSizeDescription": "Control library card sizing.",
  "settings.sizeSmaller": "Smaller",
  "settings.sizeSmall": "Small",
  "settings.sizeDefault": "Default",
  "settings.sizeBig": "Big",
  "settings.sizeBigger": "Bigger",
  "settings.connectedAs": "Connected as {{name}}",
};

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => navigate,
  };
});

vi.mock("@/components/layout/PageTransition", () => ({
  PageTransition: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/layout/UtilityPageLayout", () => ({
  UtilityPageLayout: ({ children, actions }: { children: ReactNode; actions?: ReactNode }) => (
    <div>
      {actions}
      {children}
    </div>
  ),
  UtilityPagePanel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/settings/SettingsEqualizer", () => ({
  SettingsEqualizer: () => <div>Equalizer</div>,
}));

vi.mock("@/components/settings/KeyboardShortcutsDialog", () => ({
  KeyboardShortcutsDialog: () => null,
}));

vi.mock("@/hooks/ui/useMotionPreferences", () => ({
  useMotionPreferences: () => ({
    motionEnabled: false,
    websiteMode: "roundish" as const,
  }),
}));

vi.mock("framer-motion", () => ({
  motion: {
    div: forwardRef<HTMLDivElement, ComponentPropsWithoutRef<"div">>(({ children, ...props }, ref) => (
      <div ref={ref} {...props}>{children}</div>
    )),
  },
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    isAdmin: false,
    requestPasswordReset: vi.fn(),
    signOut: vi.fn(),
    signOutOtherSessions: vi.fn(),
    user: authMocks.user,
  }),
}));

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({
    language: "en",
    setLanguage: vi.fn(),
    t: (key: string, vars?: Record<string, string>) => {
      const template = translations[key] ?? key;
      if (!vars) return template;
      return Object.entries(vars).reduce(
        (value, [name, replacement]) => value.replaceAll(`{{${name}}}`, replacement),
        template,
      );
    },
  }),
}));

vi.mock("@/contexts/LocalFilesContext", () => ({
  useLocalFiles: () => ({
    localFiles: [],
    totalBytes: 0,
  }),
}));

vi.mock("@/contexts/SettingsContext", () => ({
  useSettings: () => ({
    dynamicCardsEnabled: true,
    setDynamicCardsEnabled: vi.fn(),
    font: "default",
    setFont: vi.fn(),
    librarySource: "tidal",
    tidalPlaybackProvider: "hifi-first",
    setTidalPlaybackProvider: vi.fn(),
    showLocalFiles: true,
    setShowLocalFiles: vi.fn(),
    libraryItemStyle: "cover",
    setLibraryItemStyle: vi.fn(),
    cardSize: "default",
    setCardSize: vi.fn(),
    pageDensity: "comfortable",
    setPageDensity: vi.fn(),
    rightPanelAutoOpen: "while-playing",
    setRightPanelAutoOpen: vi.fn(),
    rightPanelStyle: "classic",
    setRightPanelStyle: vi.fn(),
    bottomPlayerStyle: "current",
    setBottomPlayerStyle: vi.fn(),
    qualityBadgeVisibility: "show",
    setQualityBadgeVisibility: vi.fn(),
    seekbarStyle: "visualizer",
    setSeekbarStyle: vi.fn(),
    touchPlaybackBatterySaver: "off",
    setTouchPlaybackBatterySaver: vi.fn(),
    showFullScreenLyrics: true,
    setShowFullScreenLyrics: vi.fn(),
    fullScreenBackgroundColor: "black",
    setFullScreenBackgroundColor: vi.fn(),
    fullScreenBackgroundCustomColor: "#101010",
    setFullScreenBackgroundCustomColor: vi.fn(),
    fullScreenBackgroundBlur: 50,
    setFullScreenBackgroundBlur: vi.fn(),
    fullScreenBackgroundDarkness: 50,
    setFullScreenBackgroundDarkness: vi.fn(),
    showScrollbar: true,
    setShowScrollbar: vi.fn(),
    bulkDownloadMethod: "zip-archive",
    setBulkDownloadMethod: vi.fn(),
    forceZipAsBlob: false,
    setForceZipAsBlob: vi.fn(),
    downloadLyrics: true,
    setDownloadLyrics: vi.fn(),
    downloadRomajiLyrics: false,
    setDownloadRomajiLyrics: vi.fn(),
    downloadQuality: "lossless",
    setDownloadQuality: vi.fn(),
    losslessContainer: "flac",
    setLosslessContainer: vi.fn(),
    downloadCoverArtSize: 1280,
    setDownloadCoverArtSize: vi.fn(),
    downloadFilenameTemplate: "{trackNumber} - {artist} - {title}",
    setDownloadFilenameTemplate: vi.fn(),
    downloadFolderTemplate: "{albumTitle} - {albumArtist}",
    setDownloadFolderTemplate: vi.fn(),
    generateM3U: true,
    setGenerateM3U: vi.fn(),
    generateM3U8: false,
    setGenerateM3U8: vi.fn(),
    generateCue: false,
    setGenerateCue: vi.fn(),
    generateNfo: false,
    setGenerateNfo: vi.fn(),
    generateJson: false,
    setGenerateJson: vi.fn(),
    relativePaths: true,
    setRelativePaths: vi.fn(),
    separateDiscs: true,
    setSeparateDiscs: vi.fn(),
    includeCoverFile: true,
    setIncludeCoverFile: vi.fn(),
  }),
  useOptionalSettings: () => ({
    seekbarStyle: "visualizer",
  }),
}));

vi.mock("@/contexts/PlayerContext", () => ({
  usePlayer: () => ({
    autoQualityEnabled: true,
    setAutoQualityEnabled,
    crossfadeDuration: 7,
    setCrossfadeDuration,
    monoAudioEnabled: false,
    setMonoAudioEnabled,
    playbackSpeed: 1,
    setPlaybackSpeed,
    quality: "LOSSLESS",
    setQuality,
    normalization: true,
    toggleNormalization,
    equalizerEnabled: false,
    toggleEqualizer,
    eqGains: [0, 0, 0, 0, 0],
    eqPreset: "flat",
    setEqBandGain,
    applyEqPreset,
    resetEqualizer,
    preampDb: 0,
    setPreampDb,
    preservePitch: true,
    setPreservePitch,
    setSleepTimer,
    sleepTimerEndsAt: null,
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: {
      invoke: vi.fn(),
    },
  },
}));

vi.mock("@/lib/api/musicApi", () => ({
  clearMusicApiCache: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe("SettingsPage", () => {
  beforeEach(() => {
    authMocks.user = null;
    vi.unstubAllEnvs();
    navigate.mockReset();
    setCrossfadeDuration.mockReset();
    setPlaybackSpeed.mockReset();
    setPreservePitch.mockReset();
    setSleepTimer.mockReset();
    setQuality.mockReset();
    setAutoQualityEnabled.mockReset();
    setMonoAudioEnabled.mockReset();
    toggleNormalization.mockReset();
    toggleEqualizer.mockReset();
    setEqBandGain.mockReset();
    applyEqPreset.mockReset();
    resetEqualizer.mockReset();
    setPreampDb.mockReset();
  });

  it("renders the playback settings and wires the crossfade slider", () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <SettingsPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /playback/i }));

    expect(screen.getByText("Playback")).toBeInTheDocument();
    expect(screen.getByText("Playback speed")).toBeInTheDocument();
    expect(screen.getByText("Preserve pitch")).toBeInTheDocument();
    expect(screen.getByText("Crossfade")).toBeInTheDocument();
    expect(screen.getByText("Sleep timer")).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("slider", { name: "Crossfade" }), { key: "ArrowRight" });

    expect(setCrossfadeDuration).toHaveBeenCalledWith(8);
  });

  it("keeps the audio quality page focused on the qobuz-backed playback controls", () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <SettingsPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /audio quality/i }));

    expect(screen.getByText("Streaming quality")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("http://127.0.0.1:8080")).not.toBeInTheDocument();
    expect(screen.queryByText("Playback provider")).not.toBeInTheDocument();
  });

  it("opens the matching category cards for library and display controls", () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <SettingsPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /your library/i }));

    expect(screen.getByText("Your Library")).toBeInTheDocument();
    expect(screen.getByText("Library card style")).toBeInTheDocument();
    expect(screen.getByText("Card size")).toBeInTheDocument();
    expect(screen.getByText("Dynamic cards")).toBeInTheDocument();
    expect(screen.queryByText("Right panel style")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /back to settings/i }));
    fireEvent.click(screen.getByRole("button", { name: /display/i }));

    expect(screen.getByText("Display")).toBeInTheDocument();
    expect(screen.getByText("Right panel style")).toBeInTheDocument();
    expect(screen.getByText("Right panel auto-open")).toBeInTheDocument();
    expect(screen.getByText("Bottom player style")).toBeInTheDocument();
    expect(screen.getByText("Quality badge")).toBeInTheDocument();
    expect(screen.getByText("Seekbar style")).toBeInTheDocument();
    expect(screen.getByText("Full-screen lyrics")).toBeInTheDocument();
    expect(screen.getByText("Full-screen background color")).toBeInTheDocument();
    expect(screen.getByText("Full-screen custom color")).toBeInTheDocument();
    expect(screen.queryByText("Library card style")).not.toBeInTheDocument();
  });

});

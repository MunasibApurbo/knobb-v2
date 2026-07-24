import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import SettingsPage from "@/pages/SettingsPage";

const authMocks = vi.hoisted(() => ({
  user: null as { id: string } | null,
}));

const discordWebhookLibMocks = vi.hoisted(() => ({
  clearDiscordWebhookPresence: vi.fn(),
  getDiscordWebhookUrl: vi.fn(() => ""),
  isDiscordWebhookEnabled: vi.fn(() => false),
  setDiscordWebhookEnabled: vi.fn(),
  setDiscordWebhookUrl: vi.fn(),
  validateDiscordWebhook: vi.fn(async () => ({ valid: true, name: "Music Room" })),
}));

const externalScrobblingMocks = vi.hoisted(() => ({
  getListenBrainzToken: vi.fn(() => ""),
  isListenBrainzEnabled: vi.fn(() => false),
  setListenBrainzEnabled: vi.fn(),
  setListenBrainzToken: vi.fn(),
  validateListenBrainzToken: vi.fn(async () => ({ valid: true, userName: "knobb-user" })),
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
  "settings.social": "Social",
  "settings.storage": "Storage",
  "settings.guest": "Guest",
  "settings.signInManage": "Sign in to manage account settings",
  "settings.signIn": "Sign in",
  "settings.chooseLanguage": "Choose language",
  "settings.languageDescription": "Changes are applied immediately across the app chrome.",
  "settings.languageEnglish": "English",
  "settings.languageBangla": "Bangla",
  "settings.streamingQuality": "Streaming quality",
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
  "settings.fullScreenLyrics": "Full-screen lyrics",
  "settings.fullScreenLyricsDescription": "Show synced lyrics in the full-screen player.",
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
  "settings.discordWebhook": "Discord web sharing",
  "settings.discordWebhookDescription": "Post and update a now-playing message in a Discord channel so Discord web users can still see what you are listening to.",
  "settings.discordWebhookUrl": "Discord webhook URL",
  "settings.discordWebhookUrlPlaceholder": "Paste your Discord channel webhook URL",
  "settings.listenBrainz": "ListenBrainz scrobbling",
  "settings.listenBrainzDescription": "Submit now-playing updates and completed listens from Knobb to your ListenBrainz account.",
  "settings.listenBrainzToken": "ListenBrainz token",
  "settings.listenBrainzTokenPlaceholder": "Paste your ListenBrainz user token",
  "settings.connectedAs": "Connected as {{name}}",
  "settings.testConnection": "Test connection",
  "settings.testingConnection": "Testing...",
  "settings.scrobbleThreshold": "Scrobble threshold",
  "settings.scrobbleThresholdDescription": "Knobb counts a completed listen after {{percent}} of the track has played.",
};

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => navigate,
  };
});

vi.mock("@/components/PageTransition", () => ({
  PageTransition: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/UtilityPageLayout", () => ({
  UtilityPageLayout: ({ children, actions }: { children: ReactNode; actions?: ReactNode }) => (
    <div>
      {actions}
      {children}
    </div>
  ),
  UtilityPagePanel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/SettingsEqualizer", () => ({
  SettingsEqualizer: () => <div>Equalizer</div>,
}));

vi.mock("@/components/KeyboardShortcutsDialog", () => ({
  KeyboardShortcutsDialog: () => null,
}));

vi.mock("@/hooks/useMotionPreferences", () => ({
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
    showFullScreenLyrics: true,
    setShowFullScreenLyrics: vi.fn(),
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
    scrobblePercent: "50",
    setScrobblePercent: vi.fn(),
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

vi.mock("@/lib/discordWebhookPresence", () => ({
  clearDiscordWebhookPresence: discordWebhookLibMocks.clearDiscordWebhookPresence,
  getDiscordWebhookUrl: discordWebhookLibMocks.getDiscordWebhookUrl,
  isDiscordWebhookEnabled: discordWebhookLibMocks.isDiscordWebhookEnabled,
  setDiscordWebhookEnabled: discordWebhookLibMocks.setDiscordWebhookEnabled,
  setDiscordWebhookUrl: discordWebhookLibMocks.setDiscordWebhookUrl,
  validateDiscordWebhook: discordWebhookLibMocks.validateDiscordWebhook,
}));

vi.mock("@/lib/externalScrobbling", () => ({
  getListenBrainzToken: externalScrobblingMocks.getListenBrainzToken,
  isListenBrainzEnabled: externalScrobblingMocks.isListenBrainzEnabled,
  setListenBrainzEnabled: externalScrobblingMocks.setListenBrainzEnabled,
  setListenBrainzToken: externalScrobblingMocks.setListenBrainzToken,
  validateListenBrainzToken: externalScrobblingMocks.validateListenBrainzToken,
}));

vi.mock("@/lib/musicApi", () => ({
  clearMusicApiCache: vi.fn(),
}));

vi.mock("@/lib/playbackSessions", () => ({
  getPlaybackDeviceId: vi.fn(() => "device-1"),
  listPlaybackSessions: vi.fn(async () => []),
  removeOtherPlaybackSessions: vi.fn(),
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
    discordWebhookLibMocks.clearDiscordWebhookPresence.mockReset();
    discordWebhookLibMocks.getDiscordWebhookUrl.mockReset();
    discordWebhookLibMocks.getDiscordWebhookUrl.mockReturnValue("");
    discordWebhookLibMocks.isDiscordWebhookEnabled.mockReset();
    discordWebhookLibMocks.isDiscordWebhookEnabled.mockReturnValue(false);
    discordWebhookLibMocks.setDiscordWebhookEnabled.mockReset();
    discordWebhookLibMocks.setDiscordWebhookUrl.mockReset();
    discordWebhookLibMocks.validateDiscordWebhook.mockReset();
    discordWebhookLibMocks.validateDiscordWebhook.mockResolvedValue({ valid: true, name: "Music Room" });
    externalScrobblingMocks.getListenBrainzToken.mockReset();
    externalScrobblingMocks.getListenBrainzToken.mockReturnValue("");
    externalScrobblingMocks.isListenBrainzEnabled.mockReset();
    externalScrobblingMocks.isListenBrainzEnabled.mockReturnValue(false);
    externalScrobblingMocks.setListenBrainzEnabled.mockReset();
    externalScrobblingMocks.setListenBrainzToken.mockReset();
    externalScrobblingMocks.validateListenBrainzToken.mockReset();
    externalScrobblingMocks.validateListenBrainzToken.mockResolvedValue({ valid: true, userName: "knobb-user" });
  });

  it("renders the playback settings and wires the crossfade slider", () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <SettingsPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Playback")).toBeInTheDocument();
    expect(screen.getByText("Playback speed")).toBeInTheDocument();
    expect(screen.getByText("Preserve pitch")).toBeInTheDocument();
    expect(screen.getByText("Crossfade")).toBeInTheDocument();
    expect(screen.getByText("Sleep timer")).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("slider", { name: "Crossfade" }), { key: "ArrowRight" });

    expect(setCrossfadeDuration).toHaveBeenCalledWith(8);
  });

  it("groups library and player surface controls under the matching sections", () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <SettingsPage />
      </MemoryRouter>,
    );

    const librarySection = screen.getByText("Your Library").closest("section");
    const playbackSection = screen.getByText("Playback").closest("section");
    const displaySection = screen.getByText("Display").closest("section");

    expect(librarySection).not.toBeNull();
    expect(playbackSection).not.toBeNull();
    expect(displaySection).not.toBeNull();

    expect(within(librarySection as HTMLElement).getByText("Library card style")).toBeInTheDocument();
    expect(within(librarySection as HTMLElement).getByText("Card size")).toBeInTheDocument();
    expect(within(librarySection as HTMLElement).getByText("Dynamic cards")).toBeInTheDocument();

    expect(within(playbackSection as HTMLElement).getByText("Right panel style")).toBeInTheDocument();
    expect(within(playbackSection as HTMLElement).getByText("Seekbar style")).toBeInTheDocument();
    expect(within(playbackSection as HTMLElement).getByText("Full-screen lyrics")).toBeInTheDocument();

    expect(within(displaySection as HTMLElement).queryByText("Library card style")).not.toBeInTheDocument();
    expect(within(displaySection as HTMLElement).queryByText("Right panel style")).not.toBeInTheDocument();
  });

  it("renders social settings and validates both Discord webhook and ListenBrainz credentials", async () => {
    authMocks.user = { id: "user-1" };
    discordWebhookLibMocks.getDiscordWebhookUrl.mockReturnValue("https://discord.com/api/webhooks/1/token");
    externalScrobblingMocks.getListenBrainzToken.mockReturnValue("listenbrainz-token");

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <SettingsPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Social")).toBeInTheDocument();
    expect(screen.getByText("Discord web sharing")).toBeInTheDocument();
    expect(screen.getByText("ListenBrainz scrobbling")).toBeInTheDocument();
    expect(screen.getByText("Scrobble threshold")).toBeInTheDocument();

    const testButtons = screen.getAllByRole("button", { name: "Test connection" });
    fireEvent.click(testButtons[0]);
    fireEvent.click(testButtons[1]);

    expect(discordWebhookLibMocks.validateDiscordWebhook).toHaveBeenCalledWith("https://discord.com/api/webhooks/1/token");
    expect(externalScrobblingMocks.validateListenBrainzToken).toHaveBeenCalledWith("listenbrainz-token");
  });
});

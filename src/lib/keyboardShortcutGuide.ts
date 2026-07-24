export type ShortcutGuidePlatform = "all" | "mac" | "windows";

export type ShortcutGuideVariant = {
  keys: readonly string[];
  platform?: ShortcutGuidePlatform;
};

export type ShortcutGuideEntry = {
  descriptionKey: string;
  variants: readonly ShortcutGuideVariant[];
};

export type ShortcutGuideSection = {
  titleKey: string;
  entries: readonly ShortcutGuideEntry[];
};

export const KEYBOARD_SHORTCUT_GUIDE = [
  {
    titleKey: "settings.shortcutsSectionNavigation",
    entries: [
      {
        descriptionKey: "settings.shortcutsOpenSearch",
        variants: [
          { keys: ["Ctrl", "K"], platform: "windows" },
          { keys: ["Cmd", "K"], platform: "mac" },
          { keys: ["Ctrl", "L"], platform: "windows" },
          { keys: ["Cmd", "Shift", "L"], platform: "mac" },
        ],
      },
      {
        descriptionKey: "settings.shortcutsOpenSettings",
        variants: [
          { keys: ["Ctrl", ","], platform: "windows" },
          { keys: ["Cmd", ","], platform: "mac" },
        ],
      },
      {
        descriptionKey: "settings.shortcutsFocusLibrarySearch",
        variants: [
          { keys: ["Ctrl", "F"], platform: "windows" },
          { keys: ["Cmd", "F"], platform: "mac" },
        ],
      },
      {
        descriptionKey: "settings.shortcutsJumpHome",
        variants: [{ keys: ["Alt", "Shift", "H"] }],
      },
      {
        descriptionKey: "settings.shortcutsJumpLikedSongs",
        variants: [{ keys: ["Alt", "Shift", "S"] }],
      },
      {
        descriptionKey: "settings.shortcutsOpenRecommended",
        variants: [{ keys: ["Alt", "Shift", "M"] }],
      },
      {
        descriptionKey: "settings.shortcutsOpenNewReleases",
        variants: [{ keys: ["Alt", "Shift", "N"] }],
      },
      {
        descriptionKey: "settings.shortcutsFilterLibrary",
        variants: [
          { keys: ["Alt", "Shift", "0"] },
          { keys: ["Alt", "Shift", "1"] },
          { keys: ["Alt", "Shift", "3"] },
          { keys: ["Alt", "Shift", "4"] },
        ],
      },
      {
        descriptionKey: "settings.shortcutsToggleSidebar",
        variants: [{ keys: ["Alt", "Shift", "L"] }],
      },
      {
        descriptionKey: "settings.shortcutsOpenLyricsPanel",
        variants: [{ keys: ["Alt", "Shift", "J"] }],
      },
      {
        descriptionKey: "settings.shortcutsOpenQueuePanel",
        variants: [{ keys: ["Alt", "Shift", "Q"] }],
      },
    ],
  },
  {
    titleKey: "settings.shortcutsSectionPlayback",
    entries: [
      {
        descriptionKey: "settings.shortcutsPlayPause",
        variants: [{ keys: ["Space"] }, { keys: ["K"] }],
      },
      {
        descriptionKey: "settings.shortcutsNextPrevious",
        variants: [{ keys: ["Shift", "N"] }, { keys: ["Shift", "P"] }],
      },
      {
        descriptionKey: "settings.shortcutsSeekTrack",
        variants: [{ keys: ["J"] }, { keys: ["L"] }],
      },
      {
        descriptionKey: "settings.shortcutsAudioArrowActions",
        variants: [
          { keys: ["Left"] },
          { keys: ["Right"] },
          { keys: ["Up"] },
          { keys: ["Down"] },
        ],
      },
      {
        descriptionKey: "settings.shortcutsSaveCurrentTrack",
        variants: [{ keys: ["Alt", "Shift", "B"] }],
      },
      {
        descriptionKey: "settings.shortcutsMute",
        variants: [{ keys: ["M"] }],
      },
      {
        descriptionKey: "settings.shortcutsLyrics",
        variants: [{ keys: ["C"] }],
      },
      {
        descriptionKey: "settings.shortcutsRightPanel",
        variants: [{ keys: ["T"] }, { keys: ["Alt", "Shift", "R"] }],
      },
      {
        descriptionKey: "settings.shortcutsFullscreen",
        variants: [{ keys: ["F"] }],
      },
    ],
  },
  {
    titleKey: "settings.shortcutsSectionLibrary",
    entries: [
      {
        descriptionKey: "settings.shortcutsSelectionSelectAll",
        variants: [
          { keys: ["Ctrl", "A"], platform: "windows" },
          { keys: ["Cmd", "A"], platform: "mac" },
        ],
      },
      {
        descriptionKey: "settings.shortcutsSelectionClear",
        variants: [{ keys: ["Esc"] }],
      },
      {
        descriptionKey: "settings.shortcutsSelectionDelete",
        variants: [{ keys: ["Delete"] }, { keys: ["Backspace"] }],
      },
      {
        descriptionKey: "settings.shortcutsCollectionActions",
        variants: [
          { keys: ["P"] },
          { keys: ["S"] },
          { keys: ["D"] },
          { keys: ["O"] },
          { keys: ["H"] },
          { keys: ["Y"] },
        ],
      },
    ],
  },
  {
    titleKey: "settings.shortcutsSectionVideo",
    entries: [
      {
        descriptionKey: "settings.shortcutsVideoArrowActions",
        variants: [
          { keys: ["Left"] },
          { keys: ["Right"] },
          { keys: ["Up"] },
          { keys: ["Down"] },
        ],
      },
      {
        descriptionKey: "settings.shortcutsFrameStep",
        variants: [{ keys: [","] }, { keys: ["."] }],
      },
      {
        descriptionKey: "settings.shortcutsJumpPercent",
        variants: [{ keys: ["0-9"] }],
      },
      {
        descriptionKey: "settings.shortcutsPlaybackSpeed",
        variants: [{ keys: ["<"] }, { keys: [">"] }],
      },
      {
        descriptionKey: "settings.shortcutsPictureInPicture",
        variants: [{ keys: ["I"] }],
      },
    ],
  },
] as const satisfies readonly ShortcutGuideSection[];

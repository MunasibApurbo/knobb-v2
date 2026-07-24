import { render, screen } from "@testing-library/react";

import { KeyboardShortcutsDialog } from "@/components/KeyboardShortcutsDialog";

const translationMap: Record<string, string> = {
  "common.close": "Close",
  "settings.shortcutsDialogTitle": "Keyboard shortcuts",
  "settings.shortcutsDialogDescription": "These shortcuts work when you are not typing into an input or using an open overlay.",
  "settings.shortcutsSectionNavigation": "Navigation",
  "settings.shortcutsSectionPlayback": "Playback",
  "settings.shortcutsSectionLibrary": "Library",
  "settings.shortcutsSectionVideo": "Video",
  "settings.shortcutsOpenSearch": "Open global search.",
  "settings.shortcutsOpenSettings": "Open Settings.",
  "settings.shortcutsFocusLibrarySearch": "Focus the library search field.",
  "settings.shortcutsJumpHome": "Jump to Home.",
  "settings.shortcutsJumpLikedSongs": "Jump to Liked Songs.",
  "settings.shortcutsOpenRecommended": "Open the Recommended home section.",
  "settings.shortcutsOpenNewReleases": "Open the New Releases home section.",
  "settings.shortcutsFilterLibrary": "Filter Home to all items, playlists, artists, or albums.",
  "settings.shortcutsToggleSidebar": "Expand or collapse the library sidebar.",
  "settings.shortcutsOpenLyricsPanel": "Open the lyrics panel directly.",
  "settings.shortcutsOpenQueuePanel": "Open the queue panel directly.",
  "settings.shortcutsPlayPause": "Play or pause the current track.",
  "settings.shortcutsNextPrevious": "Skip to the next or previous track.",
  "settings.shortcutsSeekTrack": "Seek backward or forward by 10 seconds.",
  "settings.shortcutsAudioArrowActions": "On audio tracks: like, queue, previous, and next.",
  "settings.shortcutsSaveCurrentTrack": "Like or unlike the current track.",
  "settings.shortcutsMute": "Mute or restore volume.",
  "settings.shortcutsLyrics": "Toggle the lyrics panel.",
  "settings.shortcutsRightPanel": "Toggle the right panel.",
  "settings.shortcutsFullscreen": "Toggle the full-screen player.",
  "settings.shortcutsSelectionSelectAll": "Select everything in the active collection.",
  "settings.shortcutsSelectionClear": "Clear the current selection.",
  "settings.shortcutsSelectionDelete": "Delete selected items in supported collection views.",
  "settings.shortcutsCollectionActions": "Run collection actions like play, shuffle, download, save, or share when a collection shortcut scope is active.",
  "settings.shortcutsVideoArrowActions": "On videos: seek with left and right, adjust volume with up and down.",
  "settings.shortcutsFrameStep": "Step through a paused video frame-by-frame.",
  "settings.shortcutsJumpPercent": "Jump to 0% through 90% of the current track.",
  "settings.shortcutsPlaybackSpeed": "Decrease or increase video playback speed.",
  "settings.shortcutsPictureInPicture": "Toggle picture-in-picture for videos.",
};

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({
    t: (key: string) => translationMap[key] || key,
  }),
}));

describe("KeyboardShortcutsDialog", () => {
  it("renders the shortcut sections and representative key combos", () => {
    render(<KeyboardShortcutsDialog open onOpenChange={() => {}} />);

    expect(screen.getByRole("heading", { name: "Keyboard shortcuts" })).toBeInTheDocument();
    expect(screen.getByText("Navigation")).toBeInTheDocument();
    expect(screen.getByText("Playback")).toBeInTheDocument();
    expect(screen.getByText("Open global search.")).toBeInTheDocument();
    expect(screen.getByText("Play or pause the current track.")).toBeInTheDocument();
    expect(screen.getAllByText("Ctrl").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Cmd").length).toBeGreaterThan(0);
    expect(screen.getByText("0-9")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Close" }).length).toBeGreaterThan(0);
  });
});

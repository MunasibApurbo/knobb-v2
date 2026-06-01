import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Database, Download, ExternalLink, Globe, HardDrive, Languages, Library, Loader2, Monitor, Music2, Play, Search, Shield, User, X, type LucideIcon } from "@/lib/icons/lucide-wrapper";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { VolumeBar } from "@/components/player/VolumeBar";
import {
  DESTRUCTIVE_OUTLINE_BUTTON_CLASS,
  PANEL_SURFACE_CLASS,
} from "@/components/ui/surfaceStyles";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SettingsEqualizer } from "@/components/settings/SettingsEqualizer";
import { KeyboardShortcutsDialog } from "@/components/settings/KeyboardShortcutsDialog";
import { Switch } from "@/components/ui/switch";
import { PageTransition } from "@/components/layout/PageTransition";
import { UtilityPageLayout, UtilityPagePanel } from "@/components/layout/UtilityPageLayout";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLocalFiles } from "@/contexts/LocalFilesContext";
import { usePlayer } from "@/contexts/PlayerContext";
import { AudioQuality } from "@/contexts/player/playerTypes";
import { useSettings } from "@/contexts/SettingsContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { type AudioQualityOption, getAudioQualityOptions, getAudioQualityOptionsForSource } from "@/lib/audio/audioQuality";
import { cn } from "@/lib/utils/utils";


function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function normalizeSearchValue(value: string) {
  return value.trim().toLowerCase();
}

function normalizeHexColorValue(value: string | null | undefined, fallback = "#101010") {
  return /^#[0-9a-f]{6}$/i.test(String(value ?? "").trim()) ? String(value).trim().toLowerCase() : fallback;
}

const PLAYBACK_SPEED_VALUES = [0.8, 1, 1.25, 1.5, 2] as const;
const SLEEP_TIMER_MINUTES = [0, 5, 10, 15, 20, 30, 45, 60] as const;

function findClosestNumericValue(value: number, options: readonly number[]) {
  if (options.length === 0) return value;
  return options.reduce((closest, option) =>
    Math.abs(option - value) < Math.abs(closest - value) ? option : closest
  );
}

function formatPlaybackSpeed(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded.toFixed(0)}x` : `${rounded}x`;
}

type BrowserStorageSnapshot = {
  usageBytes: number | null;
  quotaBytes: number | null;
  persisted: boolean | null;
  cacheBytes: number | null;
  persistenceSupported: boolean;
};

function getStorageUsageDetail(
  estimate: (StorageEstimate & { usageDetails?: Record<string, number | undefined> }) | null,
  key: string,
) {
  const value = estimate?.usageDetails?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function matchesSearchQuery(query: string, ...values: Array<string | number | null | undefined>) {
  if (!query) return true;
  return values.some((value) => normalizeSearchValue(String(value ?? "")).includes(query));
}

function getAuthProviders(appMetadata: { provider?: unknown; providers?: unknown } | undefined) {
  const providers = Array.isArray(appMetadata?.providers)
    ? appMetadata.providers.filter((provider): provider is string => typeof provider === "string")
    : [];

  if (providers.length > 0) {
    return providers.map((provider) => provider.trim().toLowerCase()).filter(Boolean);
  }

  const fallbackProvider = appMetadata?.provider;
  return typeof fallbackProvider === "string" && fallbackProvider.trim()
    ? [fallbackProvider.trim().toLowerCase()]
    : [];
}

function requiresPasswordForDeletion(appMetadata: { provider?: unknown; providers?: unknown } | undefined) {
  const providers = getAuthProviders(appMetadata);
  return providers.length === 0 || providers.includes("email");
}

function Section({
  title,
  children,
  onBack,
}: {
  title: string;
  children: React.ReactNode;
  onBack?: () => void;
}) {
  return (
    <section className="space-y-4">
      {onBack && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onBack}
          className="group -ml-2 mb-2 flex items-center gap-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          Back to Settings
        </Button>
      )}
      <h2 className="px-1 py-1 text-2xl font-bold text-foreground">{title}</h2>
      <UtilityPagePanel className="overflow-hidden">{children}</UtilityPagePanel>
    </section>
  );
}

function CategoryCard({
  title,
  description,
  icon: Icon,
  onClick,
  className = "",
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "group menu-sweep-hover relative flex aspect-square flex-col items-center justify-center gap-3 rounded-[var(--panel-radius)] border border-white/8 bg-white/[0.02] p-8 text-center transition-all duration-300 active:scale-[0.98] shadow-sm hover:border-white/12 hover:bg-white/[0.04]",
        className
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center transition-all duration-300 group-hover:scale-110">
        <Icon className="h-8 w-8 text-muted-foreground transition-colors group-hover:text-black" />
      </div>
      <div className="space-y-1">
        <h3 className="text-xl font-bold tracking-tight text-foreground transition-colors group-hover:text-black">{title}</h3>
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground/60 transition-colors group-hover:text-black/60">
          {description}
        </p>
      </div>
    </button>
  );
}

function Row({
  title,
  description,
  action,
  className = "",
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`settings-row flex flex-col gap-4 border-b border-white/10 px-4 py-4 transition-colors last:border-b-0 sm:px-5 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center ${className}`}
    >
      <div className="min-w-0">
        <p className="text-base font-semibold text-foreground">{title}</p>
        {description ? (
          <div className="mt-1 text-sm text-muted-foreground">
            {description}
          </div>
        ) : null}
      </div>
      {action ? <div className="w-full shrink-0 lg:w-auto">{action}</div> : null}
    </div>
  );
}

function SelectControl({
  value,
  onChange,
  options,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; tag?: string }[];
  className?: string;
}) {
  const selectedOption = options.find((option) => option.value === value);
  const selectedLabel = selectedOption?.label ?? value;
  const selectedTag = selectedOption?.tag;

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        className={`settings-select-trigger website-form-control h-11 w-full min-w-0 rounded-[var(--settings-control-radius)] border-white/10 bg-white/[0.04] px-4 text-sm text-foreground focus:ring-0 focus:ring-offset-0 sm:min-w-[220px] ${className}`}
      >
        <SelectValue aria-label={selectedTag ? `${selectedLabel} ${selectedTag}` : selectedLabel}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="truncate">{selectedLabel}</span>
            {selectedTag ? (
              <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium tracking-[0.02em] text-white/72">
                {selectedTag}
              </span>
            ) : null}
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="settings-select-content text-foreground">
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className="text-sm text-foreground focus:bg-white/[0.12] focus:text-foreground"
          >
            <span className="flex min-w-0 items-center justify-between gap-3">
              <span className="truncate">{option.label}</span>
              {option.tag ? (
                <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium tracking-[0.02em] text-white/68">
                  {option.tag}
                </span>
              ) : null}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function QualityButtonGroup({
  value,
  onChange,
  options,
}: {
  value: AudioQuality;
  onChange: (value: AudioQuality) => void;
  options: AudioQualityOption[];
}) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value as AudioQuality)}
            className={cn(
              "relative flex items-center justify-center rounded-full border px-4 py-2 text-xs font-bold tracking-tight transition-all duration-300 active:scale-[0.96]",
              isActive
                ? "border-transparent bg-white text-black shadow-[0_8px_20px_rgba(255,255,255,0.12)]"
                : "border-white/12 bg-white/[0.02] text-white/68 hover:border-white/24 hover:bg-white/[0.06] hover:text-white"
            )}
          >
            {isActive && (
              <motion.div
                layoutId="quality-active-pill"
                className="absolute inset-0 z-[-1] rounded-full bg-white"
                transition={{ type: "spring", bounce: 0.25, duration: 0.5 }}
              />
            )}
            <span className="relative z-10 flex flex-col items-center gap-0.5">
              <span className="truncate">{option.label}</span>
              {option.tag ? (
                <span className={cn(
                  "text-[10px] font-medium tracking-normal",
                  isActive ? "text-black/60" : "text-white/44",
                )}>
                  {option.tag}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}


function ToggleControl({
  checked,
  onCheckedChange,
  disabled = false,
}: {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Switch
      checked={checked}
      disabled={disabled}
      onCheckedChange={onCheckedChange}
      className="data-[state=checked]:bg-[hsl(var(--dynamic-accent))] data-[state=unchecked]:bg-white/25"
    />
  );
}

function TextInputControl({
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: "text" | "password" | "url";
}) {
  return (
    <Input
      type={type}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      spellCheck={false}
      className="h-11 w-full rounded-[var(--settings-control-radius)] border-white/10 bg-white/[0.04] px-4 text-sm text-foreground placeholder:text-muted-foreground/80 focus-visible:ring-0 focus-visible:ring-offset-0 sm:min-w-[420px]"
    />
  );
}

function NumberInputControl({
  value,
  onChange,
  min,
  max,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <Input
      type="number"
      inputMode="numeric"
      value={String(value)}
      min={min}
      max={max}
      onChange={(event) => {
        const nextValue = Number(event.target.value);
        if (Number.isFinite(nextValue)) {
          onChange(nextValue);
        }
      }}
      className="h-11 w-full rounded-[var(--settings-control-radius)] border-white/10 bg-white/[0.04] px-4 text-right text-sm text-foreground focus-visible:ring-0 focus-visible:ring-offset-0 sm:min-w-[140px]"
    />
  );
}

function VolumeStyleControl({
  value,
  onChange,
  ariaLabel,
}: {
  value: number;
  onChange: (value: number) => void;
  ariaLabel: string;
}) {
  const normalizedValue = Math.min(Math.max(Math.round(value), 0), 100);

  return (
    <div className="flex w-full items-center gap-3 sm:w-[320px]">
      <div className="flex-1 rounded-full border border-white/10 bg-white/[0.03] px-3 py-2">
        <VolumeBar
          volume={normalizedValue / 100}
          onChange={(nextValue) => onChange(Math.round(nextValue * 100))}
          ariaLabel={ariaLabel}
          ariaValueText={(nextValue) => `${Math.round(nextValue * 100)}%`}
          className="h-3 w-full opacity-95"
        />
      </div>
      <div className="flex items-center gap-1 rounded-[var(--settings-control-radius)] border border-white/10 bg-white/[0.04] px-3 py-2 text-sm font-semibold text-white/82">
        <span className="w-9 text-right tabular-nums">{normalizedValue}</span>
        <span className="text-white/56">%</span>
      </div>
    </div>
  );
}

function ColorControl({
  value,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  const normalizedValue = normalizeHexColorValue(value);

  return (
    <div className="flex w-full items-center gap-3 sm:w-[320px]">
      <input
        type="color"
        value={normalizedValue}
        aria-label={ariaLabel}
        disabled={disabled}
        onChange={(event) => onChange(normalizeHexColorValue(event.target.value, normalizedValue))}
        className={`h-11 w-14 rounded-[var(--settings-control-radius)] border border-white/10 bg-white/[0.04] p-1 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
      />
      <div className={`flex min-w-[116px] items-center justify-center rounded-[var(--settings-control-radius)] border border-white/10 bg-white/[0.04] px-3 py-2 text-sm font-semibold uppercase tracking-[0.08em] text-white/82 ${disabled ? "opacity-60" : ""}`}>
        {normalizedValue}
      </div>
    </div>
  );
}

function RangeValueControl({
  value,
  onChange,
  min,
  max,
  step,
  ariaLabel,
  formatValue,
}: {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  ariaLabel: string;
  formatValue: (value: number) => string;
}) {
  const clampedValue = Math.min(Math.max(value, min), max);
  const normalizedValue = max === min ? 0 : (clampedValue - min) / (max - min);

  const handleValueChange = (nextNormalized: number) => {
    let nextValue = min + nextNormalized * (max - min);
    if (step) {
      nextValue = Math.round(nextValue / step) * step;
    }
    onChange(nextValue);
  };

  return (
    <div className="flex w-full items-center gap-3 sm:w-[320px]">
      <div className="flex-1 rounded-[var(--settings-control-radius)] border border-white/10 bg-white/[0.03] px-3 py-2">
        <VolumeBar
          volume={normalizedValue}
          onChange={handleValueChange}
          ariaLabel={ariaLabel}
          ariaValueText={(nextNormalized) => {
            let nextValue = min + nextNormalized * (max - min);
            if (step) {
              nextValue = Math.round(nextValue / step) * step;
            }
            return formatValue(nextValue);
          }}
          className="h-3 w-full opacity-95"
          variant="visualizer"
        />
      </div>
      <div className="flex min-w-[72px] items-center justify-center rounded-[var(--settings-control-radius)] border border-white/10 bg-white/[0.04] px-3 py-2 text-sm font-semibold text-white/82">
        <span className="tabular-nums">{formatValue(clampedValue)}</span>
      </div>
    </div>
  );
}
const SETTINGS_ACTION_BUTTON_CLASS =
  "settings-action-button website-form-control menu-sweep-hover h-11 w-full justify-center rounded-[var(--settings-control-radius)] border-white/12 bg-white/[0.03] px-5 text-sm font-semibold text-foreground hover:bg-white/[0.05] hover:text-black focus-visible:text-black focus:ring-0 focus:ring-offset-0 sm:w-auto";
const SETTINGS_DESTRUCTIVE_BUTTON_CLASS =
  `${DESTRUCTIVE_OUTLINE_BUTTON_CLASS} settings-action-button w-full sm:w-auto`;

export default function SettingsPage() {
  const navigate = useNavigate();
  const {
    isAdmin,
    requestPasswordReset,
    signOut,
    signOutOtherSessions,
    user,
  } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const {
    dynamicCardsEnabled,
    setDynamicCardsEnabled,
    librarySource,
    font,
    setFont,
    showLocalFiles,
    setShowLocalFiles,
    libraryItemStyle,
    setLibraryItemStyle,
    cardSize,
    setCardSize,
    pageDensity,
    setPageDensity,
    rightPanelAutoOpen,
    setRightPanelAutoOpen,
    rightPanelStyle,
    setRightPanelStyle,
    bottomPlayerStyle,
    setBottomPlayerStyle,
    qualityBadgeVisibility,
    setQualityBadgeVisibility,
    seekbarStyle,
    setSeekbarStyle,
    touchPlaybackBatterySaver,
    setTouchPlaybackBatterySaver,
    showFullScreenLyrics,
    setShowFullScreenLyrics,
    fullScreenBackgroundColor,
    setFullScreenBackgroundColor,
    fullScreenBackgroundCustomColor,
    setFullScreenBackgroundCustomColor,
    fullScreenBackgroundBlur,
    setFullScreenBackgroundBlur,
    fullScreenBackgroundDarkness,
    setFullScreenBackgroundDarkness,
    showScrollbar,
    setShowScrollbar,
    bulkDownloadMethod,
    setBulkDownloadMethod,
    forceZipAsBlob,
    setForceZipAsBlob,
    downloadLyrics,
    setDownloadLyrics,
    downloadRomajiLyrics,
    setDownloadRomajiLyrics,
    downloadQuality,
    setDownloadQuality,
    losslessContainer,
    setLosslessContainer,
    downloadCoverArtSize,
    setDownloadCoverArtSize,
    downloadFilenameTemplate,
    setDownloadFilenameTemplate,
    downloadFolderTemplate,
    setDownloadFolderTemplate,
    generateM3U,
    setGenerateM3U,
    generateM3U8,
    setGenerateM3U8,
    generateCue,
    setGenerateCue,
    generateNfo,
    setGenerateNfo,
    generateJson,
    setGenerateJson,
    relativePaths,
    setRelativePaths,
    separateDiscs,
    setSeparateDiscs,
    includeCoverFile,
    setIncludeCoverFile,
    audioFadeDuration,
    setAudioFadeDuration,
    autoPlaySimilar,
    setAutoPlaySimilar,
    dynamicBackdropIntensity,
    setDynamicBackdropIntensity,
    showLockScreenArtwork,
    setShowLockScreenArtwork,
    textScale,
    setTextScale,
    uiScale,
    setUiScale,
    sidebarStyle,
    setSidebarStyle,
  } = useSettings();

  const { localFiles, totalBytes } = useLocalFiles();
  const {
    autoQualityEnabled,
    setAutoQualityEnabled,
    crossfadeDuration,
    setCrossfadeDuration,
    monoAudioEnabled,
    setMonoAudioEnabled,
    playbackSpeed,
    setPlaybackSpeed,
    quality,
    setQuality,
    normalization,
    toggleNormalization,
    equalizerEnabled,
    toggleEqualizer,
    eqGains,
    eqPreset,
    setEqBandGain,
    applyEqPreset,
    resetEqualizer,
    preampDb,
    setPreampDb,
    preservePitch,
    setPreservePitch,
    setSleepTimer,
    sleepTimerEndsAt,
  } = usePlayer();

  const [now, setNow] = useState(() => Date.now());
  const [storageVersion, setStorageVersion] = useState(0);
  const [browserStorageSnapshot, setBrowserStorageSnapshot] = useState<BrowserStorageSnapshot>({
    usageBytes: null,
    quotaBytes: null,
    persisted: null,
    cacheBytes: null,
    persistenceSupported: false,
  });
  const [serviceWorkerReady, setServiceWorkerReady] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [accountAction, setAccountAction] = useState<"password-reset" | "sign-out-others" | "sign-out" | "delete-account" | null>(null);
  const [settingsSearchQuery, setSettingsSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<CategoryId | null>(null);
  const [isSettingsSearchOpen, setIsSettingsSearchOpen] = useState(false);
  const [shortcutGuideOpen, setShortcutGuideOpen] = useState(false);
  const [deleteAccountDialogOpen, setDeleteAccountDialogOpen] = useState(false);
  const [deleteAccountPassword, setDeleteAccountPassword] = useState("");
  const settingsSearchInputRef = useRef<HTMLInputElement | null>(null);
  const qualityOptions = useMemo<AudioQualityOption[]>(
    () => getAudioQualityOptionsForSource(librarySource, language),
    [librarySource, language],
  );

  const bulkDownloadMethodOptions = useMemo(() => [
    { value: "individual-files", label: t("settings.bulkDownloadMethodFiles") },
    { value: "zip-archive", label: t("settings.bulkDownloadMethodZip") },
  ], [t]);
  const downloadQualityOptions = useMemo(() => [
    { value: "high", label: t("settings.downloadQualityHigh") },
    { value: "lossless", label: t("settings.downloadQualityLossless") },
  ], [t]);
  const losslessContainerOptions = useMemo(() => [
    { value: "source", label: t("settings.losslessContainerSource") },
  ], [t]);

  const playbackSpeedOptions = useMemo(
    () => PLAYBACK_SPEED_VALUES.map((value) => ({ value: String(value), label: formatPlaybackSpeed(value) })),
    [],
  );
  const sleepTimerOptions = useMemo(
    () => SLEEP_TIMER_MINUTES.map((value) => ({
      value: String(value),
      label: value === 0 ? t("settings.optionOff") : `${value}m`,
    })),
    [t],
  );
  const selectedPlaybackSpeed = useMemo(
    () => findClosestNumericValue(playbackSpeed, PLAYBACK_SPEED_VALUES),
    [playbackSpeed],
  );
  const sleepTimerMinutes = useMemo(() => {
    if (!sleepTimerEndsAt) return 0;
    return Math.max(0, Math.ceil((sleepTimerEndsAt - now) / 60000));
  }, [now, sleepTimerEndsAt]);
  const selectedSleepTimerMinutes = useMemo(
    () => findClosestNumericValue(sleepTimerMinutes, SLEEP_TIMER_MINUTES),
    [sleepTimerMinutes],
  );

  const storageSnapshot = useMemo(() => {
    void storageVersion;
    let localStorageBytes = 0;
    let cacheBytes = 0;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      const value = localStorage.getItem(key) || "";
      const entryBytes = (key.length + value.length) * 2;
      localStorageBytes += entryBytes;
      if (
        key.toLowerCase().includes("api-cache")
        || key.toLowerCase().includes("search-cache")
        || key.toLowerCase().includes("image-cache")
      ) {
        cacheBytes += entryBytes;
      }
    }
    return {
      localStorageBytes,
      cacheBytes,
    };
  }, [storageVersion]);
  const resolvedStorageUsageBytes = browserStorageSnapshot.usageBytes ?? (storageSnapshot.localStorageBytes + totalBytes);
  const resolvedStorageQuotaBytes = browserStorageSnapshot.quotaBytes;
  const resolvedCacheBytes = browserStorageSnapshot.cacheBytes ?? storageSnapshot.cacheBytes;
  const normalizedSettingsSearchQuery = normalizeSearchValue(settingsSearchQuery);
  const hasSettingsSearchQuery = normalizedSettingsSearchQuery.length > 0;
  const showSettingsSearchInput = isSettingsSearchOpen || hasSettingsSearchQuery;
  const deleteAccountNeedsPassword = requiresPasswordForDeletion(user?.app_metadata);
  const deleteAccountSelfServeSupported = deleteAccountNeedsPassword;

  const clearCache = () => {
    clearMusicApiCache();
    Object.keys(localStorage).forEach((key) => {
      const k = key.toLowerCase();
      if (k.includes("api-cache") || k.includes("search-cache") || k.includes("image-cache")) {
        localStorage.removeItem(key);
      }
    });
    if ("caches" in window) {
      void caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))));
    }
    setStorageVersion((prev) => prev + 1);
    toast.success(t("settings.cacheCleared"));
  };

  const refreshBrowserStorage = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
      setBrowserStorageSnapshot({
        usageBytes: null,
        quotaBytes: null,
        persisted: null,
        cacheBytes: null,
        persistenceSupported: false,
      });
      return;
    }

    try {
      const estimate = await navigator.storage.estimate() as StorageEstimate & {
        usageDetails?: Record<string, number | undefined>;
      };
      const persisted = typeof navigator.storage.persisted === "function"
        ? await navigator.storage.persisted().catch(() => null)
        : null;

      setBrowserStorageSnapshot({
        usageBytes: typeof estimate.usage === "number" ? estimate.usage : null,
        quotaBytes: typeof estimate.quota === "number" ? estimate.quota : null,
        persisted,
        cacheBytes: getStorageUsageDetail(estimate, "caches") ?? getStorageUsageDetail(estimate, "cacheStorage"),
        persistenceSupported: typeof navigator.storage.persist === "function",
      });
    } catch {
      setBrowserStorageSnapshot({
        usageBytes: null,
        quotaBytes: null,
        persisted: null,
        cacheBytes: null,
        persistenceSupported: typeof navigator.storage.persist === "function",
      });
    }
  }, []);

  const requestPersistentStorage = useCallback(async () => {
    if (typeof navigator === "undefined" || typeof navigator.storage?.persist !== "function") {
      toast.info(t("settings.storagePersistenceUnsupported"));
      return;
    }

    try {
      const granted = await navigator.storage.persist();
      await refreshBrowserStorage();
      toast.success(granted ? t("settings.storagePersistenceGranted") : t("settings.storagePersistenceDenied"));
    } catch {
      toast.error(t("settings.storagePersistenceFailed"));
    }
  }, [refreshBrowserStorage, t]);

  useEffect(() => {
    void refreshBrowserStorage();
  }, [localFiles.length, refreshBrowserStorage, serviceWorkerReady, storageVersion, totalBytes]);

  useEffect(() => {
    if (!sleepTimerEndsAt) return;

    setNow(Date.now());
    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [sleepTimerEndsAt]);

  const handleSendPasswordReset = async () => {
    if (!user?.email) return;

    setAccountAction("password-reset");
    const { error } = await requestPasswordReset(user.email);
    setAccountAction(null);

    if (error) {
      toast.error(error);
      return;
    }

    toast.success(`Password reset email sent to ${user.email}.`);
  };

  const handleSignOutOtherSessions = async () => {
    if (!user) return;

    setAccountAction("sign-out-others");
    const { error } = await signOutOtherSessions();

    setAccountAction(null);

    if (error) {
      toast.error(error);
      return;
    }

    toast.success("Signed out your other sessions.");
  };

  const handleSignOutCurrentSession = async () => {
    setAccountAction("sign-out");
    await signOut();
    setAccountAction(null);
    navigate("/auth");
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    if (!deleteAccountSelfServeSupported) {
      toast.error("In-app deletion for social sign-in accounts is not available yet.");
      return;
    }
    if (deleteAccountNeedsPassword && deleteAccountPassword.trim().length < 6) {
      toast.error("Enter your current password to delete this account.");
      return;
    }

    setAccountAction("delete-account");
    const { error } = await supabase.functions.invoke<{ ok: true }>("delete-account", {
      body: deleteAccountNeedsPassword
        ? { password: deleteAccountPassword.trim() }
        : {},
    });
    setAccountAction(null);

    if (error) {
      toast.error(error.message || "Could not delete your account.");
      return;
    }

    setDeleteAccountDialogOpen(false);
    setDeleteAccountPassword("");
    toast.success("Your account has been deleted.");
    await signOut();
    navigate("/", { replace: true });
  };

  const focusSettingsSearchInput = useCallback(() => {
    window.requestAnimationFrame(() => {
      settingsSearchInputRef.current?.focus();
      settingsSearchInputRef.current?.select();
    });
  }, []);

  const handleSettingsSearchButtonClick = useCallback(() => {
    if (!showSettingsSearchInput) {
      setIsSettingsSearchOpen(true);
    }
    focusSettingsSearchInput();
  }, [focusSettingsSearchInput, showSettingsSearchInput]);

  useEffect(() => {
    const handleOnlineState = () => {
      setIsOnline(navigator.onLine);
    };

    window.addEventListener("online", handleOnlineState);
    window.addEventListener("offline", handleOnlineState);

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.ready
        .then(() => {
          setServiceWorkerReady(true);
        })
        .catch(() => {
          setServiceWorkerReady(false);
        });
    }

    return () => {
      window.removeEventListener("online", handleOnlineState);
      window.removeEventListener("offline", handleOnlineState);
    };
  }, []);

  useEffect(() => {
    if (!showSettingsSearchInput) return;
    focusSettingsSearchInput();
  }, [focusSettingsSearchInput, showSettingsSearchInput]);

  const accountSectionTitle = t("settings.account");
  const languageSectionTitle = t("settings.language");
  const audioQualitySectionTitle = t("settings.audioQuality");
  const playbackSectionTitle = t("settings.playback");
  const downloadsSectionTitle = t("settings.downloads");
  const librarySectionTitle = t("settings.yourLibrary");
  const displaySectionTitle = t("settings.display");
  const storageSectionTitle = t("settings.storage");
  const adminSectionTitle = "Admin";

  const accountSectionTitleMatch = matchesSearchQuery(normalizedSettingsSearchQuery, accountSectionTitle);
  const accountProfileRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    user?.user_metadata?.display_name,
    user?.email,
    "profile account session",
  );
  const passwordResetRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    "Password reset",
    "Send a reset link to your account email and finish the change securely in email.",
    "reset password email",
  );
  const activeSessionsRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    "Active sessions",
    "signed-in account sessions sign out other sessions",
  );
  const signOutRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.signOut"),
    t("settings.signOutDescription"),
    "log out logout",
  );
  const deleteAccountRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    "Delete account",
    "Permanently remove your Knobb account, profile, and account-scoped library data.",
    "close account remove account",
  );
  const guestRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.guest"),
    t("settings.signInManage"),
    t("settings.signIn"),
    "account",
  );
  const accountSectionVisible = user
    ? accountSectionTitleMatch || accountProfileRowMatch || passwordResetRowMatch || activeSessionsRowMatch || signOutRowMatch || deleteAccountRowMatch
    : accountSectionTitleMatch || guestRowMatch;

  const languageSectionTitleMatch = matchesSearchQuery(normalizedSettingsSearchQuery, languageSectionTitle);
  const languageRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.chooseLanguage"),
    t("settings.languageDescription"),
    t("settings.languageEnglish"),
    t("settings.languageBangla"),
  );
  const languageSectionVisible = languageSectionTitleMatch || languageRowMatch;

  const audioQualitySectionTitleMatch = matchesSearchQuery(normalizedSettingsSearchQuery, audioQualitySectionTitle);
  const streamingQualityRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.streamingQuality"),
    quality,
    ...qualityOptions.map((option) => option.label),
    ...qualityOptions.map((option) => option.tag),
  );
  const adaptiveStreamingRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.adaptiveStreaming"),
    t("settings.adaptiveStreamingDescription"),
    "auto adaptive quality bandwidth network",
  );
  const equalizerRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.equalizer"),
    "audio tuning preset bands reset",
  );
  const monoAudioRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.monoAudio"),
    t("settings.monoAudioDescription"),
    "single channel stereo accessibility",
  );
  const loudnessRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.volumeNormalization"),
    t("settings.volumeNormalizationDescription"),
  );
  const audioQualitySectionVisible = audioQualitySectionTitleMatch
    || streamingQualityRowMatch
    || adaptiveStreamingRowMatch
    || equalizerRowMatch
    || monoAudioRowMatch
    || loudnessRowMatch;

  const playbackSectionTitleMatch = matchesSearchQuery(normalizedSettingsSearchQuery, playbackSectionTitle);
  const playbackSpeedRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.playbackSpeed"),
    t("settings.playbackSpeedDescription"),
    ...playbackSpeedOptions.map((option) => option.label),
    "speed rate playback tempo",
  );
  const pitchRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.preservePitch"),
    t("settings.preservePitchDescription"),
    "pitch speed",
  );
  const crossfadeRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.crossfade"),
    t("settings.crossfadeDescription"),
    `${crossfadeDuration}s`,
    "fade blend transition gapless",
  );
  const sleepTimerRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.sleepTimer"),
    t("settings.sleepTimerDescription"),
    selectedSleepTimerMinutes === 0 ? t("settings.optionOff") : `${selectedSleepTimerMinutes}m`,
    "sleep timer auto stop bedtime",
  );

  const downloadsSectionTitleMatch = matchesSearchQuery(normalizedSettingsSearchQuery, downloadsSectionTitle);
  const bulkDownloadMethodRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.bulkDownloadMethod"),
    t("settings.bulkDownloadMethodDescription"),
    ...bulkDownloadMethodOptions.map((option) => option.label),
    "download zip archive files bulk",
  );
  const forceZipAsBlobRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.forceZipAsBlob"),
    t("settings.forceZipAsBlobDescription"),
    "zip blob memory stream",
  );
  const downloadLyricsRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.downloadLyrics"),
    t("settings.downloadLyricsDescription"),
    "lrc lyrics download",
  );
  const romajiLyricsRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.romajiLyrics"),
    t("settings.romajiLyricsDescription"),
    "romaji japanese lyrics latin",
  );
  const downloadQualityRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.downloadQuality"),
    t("settings.downloadQualityDescription"),
    ...downloadQualityOptions.map((option) => option.label),
  );
  const losslessContainerRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.losslessContainer"),
    t("settings.losslessContainerDescription"),
    ...losslessContainerOptions.map((option) => option.label),
  );
  const coverArtSizeRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.coverArtSize"),
    t("settings.coverArtSizeDescription"),
    String(downloadCoverArtSize),
    "download cover art embedded artwork",
  );
  const filenameTemplateRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.filenameTemplate"),
    t("settings.filenameTemplateDescription"),
    t("settings.filenameTemplateTokens"),
    downloadFilenameTemplate,
    "download filename template",
  );
  const folderTemplateRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.folderTemplate"),
    t("settings.folderTemplateDescription"),
    t("settings.folderTemplateTokens"),
    downloadFolderTemplate,
    "download folder template",
  );
  const generateM3URowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.generateM3U"),
    t("settings.generateM3UDescription"),
    "m3u playlist",
  );
  const generateM3U8RowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.generateM3U8"),
    t("settings.generateM3U8Description"),
    "m3u8 playlist extended",
  );
  const generateCueRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.generateCue"),
    t("settings.generateCueDescription"),
    "cue sheet",
  );
  const generateNfoRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.generateNfo"),
    t("settings.generateNfoDescription"),
    "nfo metadata media center",
  );
  const generateJsonRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.generateJson"),
    t("settings.generateJsonDescription"),
    "json metadata",
  );
  const relativePathsRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.relativePaths"),
    t("settings.relativePathsDescription"),
    "relative paths playlist",
  );
  const separateDiscsRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.separateDiscs"),
    t("settings.separateDiscsDescription"),
    "disc folders multi disc",
  );
  const includeCoverFileRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.includeCoverFile"),
    t("settings.includeCoverFileDescription"),
    "cover jpg artwork",
  );
  const downloadsSectionVisible = downloadsSectionTitleMatch
    || bulkDownloadMethodRowMatch
    || forceZipAsBlobRowMatch
    || downloadLyricsRowMatch
    || romajiLyricsRowMatch
    || downloadQualityRowMatch
    || losslessContainerRowMatch
    || coverArtSizeRowMatch
    || filenameTemplateRowMatch
    || folderTemplateRowMatch
    || generateM3URowMatch
    || generateM3U8RowMatch
    || generateCueRowMatch
    || generateNfoRowMatch
    || generateJsonRowMatch
    || relativePathsRowMatch
    || separateDiscsRowMatch
    || includeCoverFileRowMatch;

  const librarySectionTitleMatch = matchesSearchQuery(normalizedSettingsSearchQuery, librarySectionTitle);
  const showLocalFilesRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.showLocalFiles"),
    t("settings.showLocalFilesDescription"),
    "local files library",
  );
  const localFilesSummaryRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.localFilesCount", { count: localFiles.length }),
    t("settings.localFilesStorage", { size: formatBytes(totalBytes) }),
    t("settings.openLocalFiles"),
    "local files storage",
  );
  const displaySectionTitleMatch = matchesSearchQuery(normalizedSettingsSearchQuery, displaySectionTitle);
  const pageDensityRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.pageDensity"),
    t("settings.pageDensityDescription"),
    t("settings.pageDensityComfortable"),
    t("settings.pageDensityCompact"),
  );
  const fontRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.font"),
    t("settings.fontDescription"),
    t("settings.fontDefault"),
    t("settings.fontGrotesk"),
    t("settings.fontInter"),
    t("settings.fontPoppins"),
    t("settings.fontNunito"),
    font,
  );
  const dynamicCardsRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.dynamicCards"),
    t("settings.dynamicCardsDescription"),
    t("settings.dynamicCardsEnabledOption"),
    t("settings.dynamicCardsDisabledOption"),
  );
  const showScrollbarRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.showScrollbar"),
    t("settings.showScrollbarDescription"),
    t("settings.optionYes"),
    t("settings.optionNo"),
  );
  const keyboardShortcutsRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.keyboardShortcuts"),
    t("settings.keyboardShortcutsDescription"),
    t("settings.viewShortcuts"),
    "keyboard shortcuts keybinds hotkeys",
  );
  const libraryCardStyleRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.libraryCardStyle"),
    t("settings.libraryCardStyleDescription"),
    t("settings.libraryCardStyleCover"),
    t("settings.libraryCardStyleList"),
  );
  const sidebarStyleRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.sidebarStyle"),
    t("settings.sidebarStyleDescription"),
    t("settings.sidebarStyleClassic"),
    t("settings.sidebarStyleArtwork"),
  );
  const rightPanelStyleRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.rightPanelStyle"),
    t("settings.rightPanelStyleDescription"),
    t("settings.rightPanelStyleClassic"),
    t("settings.rightPanelStyleArtwork"),
  );
  const rightPanelAutoOpenRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.rightPanelAutoOpen"),
    t("settings.rightPanelAutoOpenDescription"),
    t("settings.rightPanelAutoOpenAlways"),
    t("settings.rightPanelAutoOpenWhilePlaying"),
    t("settings.rightPanelAutoOpenNever"),
  );
  const bottomPlayerStyleRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.bottomPlayerStyle"),
    t("settings.bottomPlayerStyleDescription"),
    t("settings.bottomPlayerStyleCurrent"),
    t("settings.bottomPlayerStyleBlack"),
  );
  const qualityBadgeRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.qualityBadge"),
    t("settings.qualityBadgeDescription"),
    t("settings.optionShow"),
    t("settings.optionHide"),
    "audio quality badge lossless hi-res max player",
  );
  const seekbarStyleRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.seekbarStyle"),
    t("settings.seekbarStyleDescription"),
    t("settings.seekbarStyleVisualizer"),
    t("settings.seekbarStyleCapsule"),
    t("settings.seekbarStyleMaterial"),
    "seekbar seek bar progress bar timeline scrubber waveform capsule material google slider",
  );
  const fullScreenLyricsRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.fullScreenLyrics"),
    t("settings.fullScreenLyricsDescription"),
    t("settings.optionShow"),
    t("settings.optionHide"),
    "fullscreen lyrics",
  );
  const fullScreenBackgroundBlurRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.fullScreenBackgroundBlur"),
    t("settings.fullScreenBackgroundBlurDescription"),
    "fullscreen background blur backdrop",
  );
  const dynamicBackdropIntensityRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    "Dynamic backdrop intensity",
    "Control the intensity of the animated background in the player.",
    "dynamic backdrop animated background movement intensity",
  );
  const showLockScreenArtworkRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    "Show lock screen artwork",
    "Display the current track artwork on the system media lock screen.",
    "lockscreen lock screen artwork media session",
  );
  const fullScreenBackgroundColorRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.fullScreenBackgroundColor"),
    t("settings.fullScreenBackgroundColorDescription"),
    t("settings.fullScreenBackgroundColorBlack"),
    t("settings.fullScreenBackgroundColorArtwork"),
    t("settings.fullScreenBackgroundColorCustom"),
    "fullscreen background color artwork tint overlay",
  );
  const fullScreenBackgroundCustomColorRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.fullScreenBackgroundCustomColor"),
    t("settings.fullScreenBackgroundCustomColorDescription"),
    fullScreenBackgroundCustomColor,
    "fullscreen custom color hex color picker",
  );
  const fullScreenBackgroundDarknessRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.fullScreenBackgroundDarkness"),
    t("settings.fullScreenBackgroundDarknessDescription"),
    "fullscreen background darkness overlay opacity",
  );
  const cardSizeRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.cardSize"),
    t("settings.cardSizeDescription"),
    t("settings.sizeSmaller"),
    t("settings.sizeSmall"),
    t("settings.sizeDefault"),
    t("settings.sizeBig"),
    t("settings.sizeBigger"),
    "card size grid density library",
  );
  const audioFadeDurationRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    "Audio fade duration",
    "Smoothly fade out audio when pausing or stopping playback.",
    "audio fade out pause stop duration",
  );
  const autoPlaySimilarRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    "Auto-play similar music",
    "Continue playing related tracks after your queue ends.",
    "autoplay auto-play similar music related queue",
  );

  const playbackSectionVisible = playbackSectionTitleMatch
    || playbackSpeedRowMatch
    || pitchRowMatch
    || crossfadeRowMatch
    || audioFadeDurationRowMatch
    || autoPlaySimilarRowMatch
    || sleepTimerRowMatch;
  const librarySectionVisible = librarySectionTitleMatch
    || showLocalFilesRowMatch
    || localFilesSummaryRowMatch
    || dynamicCardsRowMatch
    || libraryCardStyleRowMatch
    || cardSizeRowMatch;
  const displaySectionVisible = displaySectionTitleMatch
    || pageDensityRowMatch
    || fontRowMatch
    || showScrollbarRowMatch
    || sidebarStyleRowMatch
    || rightPanelStyleRowMatch
    || rightPanelAutoOpenRowMatch
    || bottomPlayerStyleRowMatch
    || qualityBadgeRowMatch
    || seekbarStyleRowMatch
    || fullScreenLyricsRowMatch
    || fullScreenBackgroundColorRowMatch
    || fullScreenBackgroundCustomColorRowMatch
    || fullScreenBackgroundBlurRowMatch
    || fullScreenBackgroundDarknessRowMatch
    || dynamicBackdropIntensityRowMatch
    || showLockScreenArtworkRowMatch
    || keyboardShortcutsRowMatch;

  const adminSectionTitleMatch = matchesSearchQuery(normalizedSettingsSearchQuery, adminSectionTitle);
  const adminRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    "Open privacy audit",
    "Review user accounts through the secured admin audit surface.",
    "admin audit privacy",
  );
  const adminSectionVisible = isAdmin && (adminSectionTitleMatch || adminRowMatch);

  const storageSectionTitleMatch = matchesSearchQuery(normalizedSettingsSearchQuery, storageSectionTitle);
  const offlineAppRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.offlineApp"),
    serviceWorkerReady ? t("settings.offlineAppReady") : t("settings.offlineAppPending"),
    "offline cache service worker",
  );
  const storageUsageRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.storageUsage"),
    t("settings.storageUsageDescription", {
      used: formatBytes(resolvedStorageUsageBytes),
      quota: resolvedStorageQuotaBytes ? ` of ${formatBytes(resolvedStorageQuotaBytes)}` : "",
    }),
    browserStorageSnapshot.persisted ? t("settings.storagePersistent") : t("settings.storageTemporary"),
    "storage quota persistent indexeddb cache",
  );
  const storageLocalFilesRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.localFilesCount", { count: localFiles.length }),
    t("settings.localFilesStorage", { size: formatBytes(totalBytes) }),
  );
  const cacheRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.cacheSize", { size: (resolvedCacheBytes / (1024 * 1024)).toFixed(1) }),
    t("settings.cacheDescription"),
    t("settings.clearCache"),
    "cache storage",
  );
  const storageLocationRowMatch = matchesSearchQuery(
    normalizedSettingsSearchQuery,
    t("settings.offlineStorageLocation"),
    window.location.origin,
    isOnline ? "Online" : "Offline",
    "storage location",
  );
  const storageSectionVisible = storageSectionTitleMatch
    || offlineAppRowMatch
    || storageUsageRowMatch
    || storageLocalFilesRowMatch
    || cacheRowMatch
    || storageLocationRowMatch;

  const hasVisibleSearchResults = accountSectionVisible
    || languageSectionVisible
    || audioQualitySectionVisible
    || playbackSectionVisible
    || librarySectionVisible
    || displaySectionVisible
    || adminSectionVisible
    || storageSectionVisible;

  const categories = useMemo(() => [
    { id: "account", title: accountSectionTitle, label: "Account & Security", icon: User },
    { id: "display", title: displaySectionTitle, label: "Interface & Visuals", icon: Monitor },
    { id: "audio-quality", title: audioQualitySectionTitle, label: "Streaming & Sound", icon: Music2 },
    { id: "playback", title: playbackSectionTitle, label: "Speed & Timer", icon: Play },
    { id: "downloads", title: downloadsSectionTitle, label: "Export & Storage", icon: Download },
    { id: "library", title: librarySectionTitle, label: "Collection & Files", icon: Library },
    { id: "storage", title: storageSectionTitle, label: "Data & Cache", icon: HardDrive },
    { id: "language", title: languageSectionTitle, label: "App Language", icon: Languages },
  ] as const, [accountSectionTitle, audioQualitySectionTitle, displaySectionTitle, downloadsSectionTitle, languageSectionTitle, librarySectionTitle, playbackSectionTitle, storageSectionTitle]);

  const bentoGrid = (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
      {categories.map((cat) => (
        <CategoryCard
          key={cat.id}
          title={cat.title}
          description={cat.label}
          icon={cat.icon}
          onClick={() => setActiveCategory(cat.id as CategoryId)}
        />
      ))}
      {isAdmin && (
        <CategoryCard
          title="Admin"
          description="Admin Dashboard"
          icon={Shield}
          onClick={() => setActiveCategory("admin")}
        />
      )}
    </div>
  );

  const isCategoryActive = (id: CategoryId) => activeCategory === id || hasSettingsSearchQuery;

  const settingsSearchActions = (
    <div className="flex w-full gap-3 sm:w-auto">
      {showSettingsSearchInput ? (
        <div className="relative w-full sm:w-72">
          <Input
            ref={settingsSearchInputRef}
            value={settingsSearchQuery}
            onChange={(event) => setSettingsSearchQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              if (settingsSearchQuery) {
                setSettingsSearchQuery("");
                return;
              }
              setIsSettingsSearchOpen(false);
              settingsSearchInputRef.current?.blur();
            }}
            placeholder={t("settings.searchPlaceholder")}
            aria-label={t("settings.searchAria")}
            className="h-11 w-full rounded-[var(--settings-control-radius)] border-white/10 bg-white/[0.04] pr-12 text-sm text-foreground placeholder:text-muted-foreground/80 focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          {settingsSearchQuery && (
            <button
              type="button"
              onClick={() => setSettingsSearchQuery("")}
              className="group absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-full text-white/40 transition-all hover:bg-white/10 hover:text-white"
              aria-label={t("common.clear")}
            >
              <X className="h-4 w-4 transition-transform duration-300 group-hover:rotate-90" />
            </button>
          )}
        </div>
      ) : null}
      <button
        type="button"
        onClick={handleSettingsSearchButtonClick}
        className="settings-search-button website-form-control menu-sweep-hover flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--settings-control-radius)] border border-white/10 bg-white/[0.04] text-muted-foreground focus:ring-0 focus:ring-offset-0"
        aria-label={t("settings.searchAria")}
      >
        <Search className="w-4 h-4" />
      </button>
    </div>
  );

  return (
    <UtilityPageLayout
      title={t("settings.title")}
      description="Personalize your listening experience."
      actions={settingsSearchActions}
      className="settings-page-shell"
    >
      <PageTransition>
        <div className="space-y-12">
          {!activeCategory && !hasSettingsSearchQuery ? (
            bentoGrid
          ) : (
            <div className="space-y-12">
              {isCategoryActive("account") && accountSectionVisible ? (
                <Section title={accountSectionTitle} onBack={() => setActiveCategory(null)}>
                  {user ? (
                <>
                  {accountSectionTitleMatch || accountProfileRowMatch ? (
                    <Row
                      title={user.user_metadata?.display_name || user.email || "Signed in"}
                      description={
                        <div className="space-y-1">
                          <p>{user.email}</p>
                          <p>
                            Current session is active on this device.
                          </p>
                        </div>
                      }
                      action={
                        <Button
                          variant="outline"
                          className={SETTINGS_ACTION_BUTTON_CLASS}
                          onClick={() => navigate("/profile")}
                        >
                          {t("settings.view")} <ExternalLink className="w-4 h-4 ml-2" />
                        </Button>
                      }
                    />
                  ) : null}
                  {accountSectionTitleMatch || passwordResetRowMatch ? (
                    <Row
                      title="Password reset"
                      description="Send a reset link to your account email and finish the change securely in email."
                      action={
                        <Button
                          variant="outline"
                          className={SETTINGS_ACTION_BUTTON_CLASS}
                          onClick={() => {
                            void handleSendPasswordReset();
                          }}
                          disabled={accountAction !== null || !user.email}
                        >
                          {accountAction === "password-reset" ? "Sending..." : "Send reset email"}
                        </Button>
                      }
                    />
                  ) : null}
                  {accountSectionTitleMatch || activeSessionsRowMatch ? (
                    <Row
                      title="Active sessions"
                      description={
                        <div className="space-y-3">
                          <p>
                            Sign out your other signed-in Knobb sessions across browsers and devices. This won&apos;t affect the current session on this device.
                          </p>
                        </div>
                      }
                      action={
                        <div className="mt-3 flex w-full justify-end lg:mt-0 lg:w-auto">
                          <Button
                            variant="destructive"
                            className={SETTINGS_DESTRUCTIVE_BUTTON_CLASS}
                            onClick={() => {
                              void handleSignOutOtherSessions();
                            }}
                            disabled={accountAction !== null}
                          >
                            {accountAction === "sign-out-others" ? "Signing out..." : "Sign out other sessions"}
                          </Button>
                        </div>
                      }
                      className="lg:items-start"
                    />
                  ) : null}
                  {accountSectionTitleMatch || signOutRowMatch ? (
                    <Row
                      title={t("settings.signOut")}
                      description={t("settings.signOutDescription")}
                      action={
                        <Button
                          variant="destructive"
                          className={SETTINGS_DESTRUCTIVE_BUTTON_CLASS}
                          onClick={() => {
                            void handleSignOutCurrentSession();
                          }}
                          disabled={accountAction !== null}
                        >
                          {accountAction === "sign-out" ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Signing out...
                            </>
                          ) : (
                            t("settings.signOut")
                          )}
                        </Button>
                      }
                    />
                  ) : null}
                  {accountSectionTitleMatch || deleteAccountRowMatch ? (
                    <Row
                      title="Delete account"
                      description={deleteAccountSelfServeSupported
                        ? "Permanently remove your Knobb account, profile, and account-scoped library data."
                        : "This account uses social sign-in. Secure self-serve deletion is not available here yet."}
                      action={
                        <Button
                          variant="destructive"
                          className={SETTINGS_DESTRUCTIVE_BUTTON_CLASS}
                          onClick={() => setDeleteAccountDialogOpen(true)}
                          disabled={accountAction !== null}
                        >
                          Delete account
                        </Button>
                      }
                    />
                  ) : null}
                </>
              ) : (
                <>
                  {accountSectionTitleMatch || guestRowMatch ? (
                    <Row
                      title={t("settings.guest")}
                      description={t("settings.signInManage")}
                      action={
                        <Button
                          variant="outline"
                          className={SETTINGS_ACTION_BUTTON_CLASS}
                          onClick={() => navigate("/auth")}
                        >
                          {t("settings.signIn")}
                        </Button>
                      }
                    />
                  ) : null}
                </>
              )}
            </Section>
          ) : null}

              {isCategoryActive("language") && languageSectionVisible ? (
                <Section title={languageSectionTitle} onBack={hasSettingsSearchQuery ? undefined : () => setActiveCategory(null)}>
              {languageSectionTitleMatch || languageRowMatch ? (
                <Row
                  title={t("settings.chooseLanguage")}
                  description={t("settings.languageDescription")}
                  action={
                    <SelectControl
                      value={language}
                      onChange={(value) => setLanguage(value as "en" | "bn")}
                      options={[
                        { value: "en", label: `${t("settings.languageEnglish")} (English)` },
                        { value: "bn", label: `${t("settings.languageBangla")} (বাংলা)` },
                      ]}
                    />
                  }
                />
              ) : null}
            </Section>
          ) : null}

              {isCategoryActive("audio-quality") && audioQualitySectionVisible ? (
                <Section title={audioQualitySectionTitle} onBack={hasSettingsSearchQuery ? undefined : () => setActiveCategory(null)}>
              {audioQualitySectionTitleMatch || streamingQualityRowMatch ? (
                <Row
                  title={t("settings.streamingQuality")}
                  description="Pick the quality ceiling you want Knobb to request. The labels now reflect the actual source: compressed, CD-quality lossless, or the highest Hi-Res tier the track can supply."
                  action={
                    <QualityButtonGroup
                      value={quality}
                      onChange={(value) => setQuality(value)}
                      options={qualityOptions}
                    />
                  }
                />
              ) : null}

              {audioQualitySectionTitleMatch || adaptiveStreamingRowMatch ? (
                <Row
                  title={t("settings.adaptiveStreaming")}
                  description="Auto follows the best stream available for the current source. Turn it off if you want Knobb to keep asking for the exact tier you selected first."
                  action={<ToggleControl checked={autoQualityEnabled} onCheckedChange={setAutoQualityEnabled} />}
                />
              ) : null}
              {audioQualitySectionTitleMatch || equalizerRowMatch ? (
                <div className="p-4 md:p-6">
                  <SettingsEqualizer
                    enabled={equalizerEnabled}
                    gains={eqGains}
                    preset={eqPreset}
                    preampDb={preampDb}
                    onToggleEnabled={() => toggleEqualizer()}
                    onSetBandGain={setEqBandGain}
                    onApplyPreset={applyEqPreset}
                    onReset={resetEqualizer}
                    onSetPreampDb={setPreampDb}
                  />
                </div>
              ) : null}
              {audioQualitySectionTitleMatch || monoAudioRowMatch ? (
                <Row
                  title={t("settings.monoAudio")}
                  description="Fold stereo into one centered signal. Useful for single-speaker listening or if you want perfectly matched left and right output."
                  action={<ToggleControl checked={monoAudioEnabled} onCheckedChange={setMonoAudioEnabled} />}
                />
              ) : null}
              {audioQualitySectionTitleMatch || loudnessRowMatch ? (
                <Row
                  title={t("settings.volumeNormalization")}
                  description="Uses a gentle dynamics compressor to tame big volume jumps. This smooths playback, but it is not true loudness normalization and it will slightly change the punch of the mix."
                  action={<ToggleControl checked={normalization} onCheckedChange={() => toggleNormalization()} />}
                />
              ) : null}
            </Section>
          ) : null}

              {isCategoryActive("playback") && playbackSectionVisible ? (
                <Section title={playbackSectionTitle} onBack={hasSettingsSearchQuery ? undefined : () => setActiveCategory(null)}>
              {playbackSectionTitleMatch || autoPlaySimilarRowMatch ? (
                <Row
                  title="Auto-play similar music"
                  description="Continue playing related tracks after your queue ends."
                  action={<ToggleControl checked={autoPlaySimilar} onCheckedChange={setAutoPlaySimilar} />}
                />
              ) : null}
              {playbackSectionTitleMatch || playbackSpeedRowMatch ? (
                <Row
                  title={t("settings.playbackSpeed")}
                  description={t("settings.playbackSpeedDescription")}
                  action={
                    <SelectControl
                      value={String(selectedPlaybackSpeed)}
                      onChange={(value) => setPlaybackSpeed(Number(value))}
                      options={playbackSpeedOptions}
                    />
                  }
                />
              ) : null}
              {playbackSectionTitleMatch || pitchRowMatch ? (
                <Row
                  title={t("settings.preservePitch")}
                  description="Keep voices and instruments at their original pitch when playback speed changes. Turn it off only if you want speed changes to sound fully natural and tape-like."
                  action={<ToggleControl checked={preservePitch} onCheckedChange={setPreservePitch} />}
                />
              ) : null}
              {playbackSectionTitleMatch || crossfadeRowMatch ? (
                <Row
                  title={t("settings.crossfade")}
                  description="Overlap the end of one song with the start of the next. Longer fades feel smoother, but they can blur sharp intros, outros, and dramatic pauses."
                  action={
                    <RangeValueControl
                      value={crossfadeDuration}
                      onChange={setCrossfadeDuration}
                      min={0}
                      max={20}
                      step={1}
                      ariaLabel={t("settings.crossfade")}
                      formatValue={(value) => value === 0 ? t("settings.optionOff") : `${value}s`}
                    />
                  }
                />
              ) : null}
              {playbackSectionTitleMatch || audioFadeDurationRowMatch ? (
                <Row
                  title="Audio fade duration"
                  description="Smoothly fade out audio when pausing playback."
                  action={
                    <RangeValueControl
                      value={audioFadeDuration}
                      onChange={setAudioFadeDuration}
                      min={0}
                      max={2000}
                      step={100}
                      ariaLabel="Audio fade duration"
                      formatValue={(value) => value === 0 ? t("settings.optionOff") : `${value}ms`}
                    />
                  }
                />
              ) : null}
              {playbackSectionTitleMatch || sleepTimerRowMatch ? (
                <Row
                  title={t("settings.sleepTimer")}
                  description={t("settings.sleepTimerDescription")}
                  action={
                    <SelectControl
                      value={String(selectedSleepTimerMinutes)}
                      onChange={(value) => setSleepTimer(Number(value))}
                      options={sleepTimerOptions}
                    />
                  }
                />
              ) : null}
            </Section>
          ) : null}

              {isCategoryActive("display") && displaySectionVisible ? (
                <Section title={displaySectionTitle} onBack={hasSettingsSearchQuery ? undefined : () => setActiveCategory(null)}>
              {displaySectionTitleMatch || pageDensityRowMatch ? (
                <Row
                  title={t("settings.pageDensity")}
                  description={t("settings.pageDensityDescription")}
                  action={
                    <SelectControl
                      value={pageDensity}
                      onChange={(value) => setPageDensity(value as typeof pageDensity)}
                      options={[
                        { value: "comfortable", label: t("settings.pageDensityComfortable") },
                        { value: "compact", label: t("settings.pageDensityCompact") },
                      ]}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || fontRowMatch ? (
                <>
                  <Row
                    title={t("settings.font")}
                    description={t("settings.fontDescription")}
                    action={
                      <SelectControl
                        value={font}
                        onChange={(value) => setFont(value as typeof font)}
                        options={[
                          { value: "System Default", label: t("settings.fontDefault") },
                          { value: "Afacad", label: "Afacad" },
                          { value: "Archivo", label: "Archivo" },
                          { value: "Be Vietnam Pro", label: "Be Vietnam Pro" },
                          { value: "Cabin", label: "Cabin" },
                          { value: "Comfortaa", label: "Comfortaa" },
                          { value: "DM Sans", label: "DM Sans" },
                          { value: "Dosis", label: "Dosis" },
                          { value: "Figtree", label: "Figtree" },
                          { value: "Fira Sans", label: "Fira Sans" },
                          { value: "Host Grotesk", label: "Host Grotesk" },
                          { value: "IBM Plex Sans", label: "IBM Plex Sans" },
                          { value: "Instrument Sans", label: "Instrument Sans" },
                          { value: "Inter", label: t("settings.fontInter") },
                          { value: "JetBrains Mono", label: "JetBrains Mono" },
                          { value: "Josefin Sans", label: "Josefin Sans" },
                          { value: "Kanit", label: "Kanit" },
                          { value: "Karla", label: "Karla" },
                          { value: "Lato", label: "Lato" },
                          { value: "Lexend", label: "Lexend" },
                          { value: "Lora", label: "Lora" },
                          { value: "Manrope", label: "Manrope" },
                          { value: "Merriweather", label: "Merriweather" },
                          { value: "Montserrat", label: "Montserrat" },
                          { value: "Nunito", label: t("settings.fontNunito") },
                          { value: "Onest", label: "Onest" },
                          { value: "Open Sans", label: "Open Sans" },
                          { value: "Oswald", label: "Oswald" },
                          { value: "Outfit", label: "Outfit" },
                          { value: "Playfair Display", label: "Playfair Display" },
                          { value: "Plus Jakarta Sans", label: "Plus Jakarta Sans" },
                          { value: "Poppins", label: t("settings.fontPoppins") },
                          { value: "Public Sans", label: "Public Sans" },
                          { value: "Quicksand", label: "Quicksand" },
                          { value: "Raleway", label: "Raleway" },
                          { value: "Roboto", label: "Roboto" },
                          { value: "Rubik", label: "Rubik" },
                          { value: "Schibsted Grotesk", label: "Schibsted Grotesk" },
                          { value: "Sora", label: "Sora" },
                          { value: "Source Sans 3", label: "Source Sans 3" },
                          { value: "Space Grotesk", label: t("settings.fontGrotesk") },
                          { value: "Syne", label: "Syne" },
                          { value: "Ubuntu", label: "Ubuntu" },
                          { value: "Unbounded", label: "Unbounded" },
                          { value: "Urbanist", label: "Urbanist" },
                          { value: "Work Sans", label: "Work Sans" },
                        ]}
                      />
                    }
                  />
                  <Row
                    title="Text Scale"
                    description="Adjust the size of the interface text for better readability."
                    action={
                      <RangeValueControl
                        value={textScale}
                        onChange={setTextScale}
                        min={0.75}
                        max={1.5}
                        step={0.05}
                        ariaLabel="Text Scale"
                        formatValue={(v) => `${Math.round(v * 100)}%`}
                      />
                    }
                  />
                  <Row
                    title="UI Scale"
                    description="Scale the overall interface layout, including padding and gaps."
                    action={
                      <RangeValueControl
                        value={uiScale}
                        onChange={setUiScale}
                        min={0.75}
                        max={1.25}
                        step={0.05}
                        ariaLabel="UI Scale"
                        formatValue={(v) => `${Math.round(v * 100)}%`}
                      />
                    }
                  />
                </>
              ) : null}
              {displaySectionTitleMatch || showScrollbarRowMatch ? (
                <Row
                  title={t("settings.showScrollbar")}
                  description={t("settings.showScrollbarDescription")}
                  action={
                    <SelectControl
                      value={showScrollbar ? "yes" : "no"}
                      onChange={(value) => setShowScrollbar(value === "yes")}
                      options={[
                        { value: "yes", label: t("settings.optionYes") },
                        { value: "no", label: t("settings.optionNo") },
                      ]}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || sidebarStyleRowMatch ? (
                <Row
                  title={t("settings.sidebarStyle")}
                  description={t("settings.sidebarStyleDescription")}
                  action={
                    <SelectControl
                      value={sidebarStyle}
                      onChange={(value) => setSidebarStyle(value as typeof sidebarStyle)}
                      options={[
                        { value: "classic", label: t("settings.sidebarStyleClassic") },
                        { value: "artwork", label: t("settings.sidebarStyleArtwork") },
                      ]}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || rightPanelStyleRowMatch ? (
                <Row
                  title={t("settings.rightPanelStyle")}
                  description={t("settings.rightPanelStyleDescription")}
                  action={
                    <SelectControl
                      value={rightPanelStyle}
                      onChange={(value) => setRightPanelStyle(value as typeof rightPanelStyle)}
                      options={[
                        { value: "classic", label: t("settings.rightPanelStyleClassic") },
                        { value: "artwork", label: t("settings.rightPanelStyleArtwork") },
                      ]}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || rightPanelAutoOpenRowMatch ? (
                <Row
                  title={t("settings.rightPanelAutoOpen")}
                  description={t("settings.rightPanelAutoOpenDescription")}
                  action={
                    <SelectControl
                      value={rightPanelAutoOpen}
                      onChange={(value) => setRightPanelAutoOpen(value as typeof rightPanelAutoOpen)}
                      options={[
                        { value: "always", label: t("settings.rightPanelAutoOpenAlways") },
                        { value: "while-playing", label: t("settings.rightPanelAutoOpenWhilePlaying") },
                        { value: "never", label: t("settings.rightPanelAutoOpenNever") },
                      ]}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || bottomPlayerStyleRowMatch ? (
                <Row
                  title={t("settings.bottomPlayerStyle")}
                  description={t("settings.bottomPlayerStyleDescription")}
                  action={
                    <SelectControl
                      value={bottomPlayerStyle}
                      onChange={(value) => setBottomPlayerStyle(value as typeof bottomPlayerStyle)}
                      options={[
                        { value: "current", label: t("settings.bottomPlayerStyleCurrent") },
                        { value: "black", label: t("settings.bottomPlayerStyleBlack") },
                      ]}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || qualityBadgeRowMatch ? (
                <Row
                  title={t("settings.qualityBadge")}
                  description={t("settings.qualityBadgeDescription")}
                  action={
                    <SelectControl
                      value={qualityBadgeVisibility}
                      onChange={(value) => setQualityBadgeVisibility(value as typeof qualityBadgeVisibility)}
                      options={[
                        { value: "show", label: t("settings.optionShow") },
                        { value: "hide", label: t("settings.optionHide") },
                      ]}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || seekbarStyleRowMatch ? (
                <Row
                  title={t("settings.seekbarStyle")}
                  description={t("settings.seekbarStyleDescription")}
                  action={
                    <SelectControl
                      value={seekbarStyle}
                      onChange={(value) => setSeekbarStyle(value as typeof seekbarStyle)}
                      options={[
                        { value: "visualizer", label: t("settings.seekbarStyleVisualizer") },
                        { value: "capsule", label: t("settings.seekbarStyleCapsule") },
                        { value: "material", label: t("settings.seekbarStyleMaterial") },
                      ]}
                    />
                  }
                />
              ) : null}

              {displaySectionTitleMatch || fullScreenLyricsRowMatch ? (
                <Row
                  title={t("settings.fullScreenLyrics")}
                  description={t("settings.fullScreenLyricsDescription")}
                  action={
                    <ToggleControl
                      checked={showFullScreenLyrics}
                      onCheckedChange={setShowFullScreenLyrics}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || fullScreenBackgroundColorRowMatch ? (
                <Row
                  title={t("settings.fullScreenBackgroundColor")}
                  description={t("settings.fullScreenBackgroundColorDescription")}
                  action={
                    <SelectControl
                      value={fullScreenBackgroundColor}
                      onChange={(value) => setFullScreenBackgroundColor(value as typeof fullScreenBackgroundColor)}
                      options={[
                        { value: "black", label: t("settings.fullScreenBackgroundColorBlack") },
                        { value: "artwork", label: t("settings.fullScreenBackgroundColorArtwork") },
                        { value: "custom", label: t("settings.fullScreenBackgroundColorCustom") },
                      ]}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || fullScreenBackgroundCustomColorRowMatch || fullScreenBackgroundColor === "custom" ? (
                <Row
                  title={t("settings.fullScreenBackgroundCustomColor")}
                  description={t("settings.fullScreenBackgroundCustomColorDescription")}
                  className={fullScreenBackgroundColor !== "custom" ? "opacity-45" : ""}
                  action={
                    <ColorControl
                      value={fullScreenBackgroundCustomColor}
                      onChange={setFullScreenBackgroundCustomColor}
                      ariaLabel={t("settings.fullScreenBackgroundCustomColor")}
                      disabled={fullScreenBackgroundColor !== "custom"}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || fullScreenBackgroundBlurRowMatch || fullScreenBackgroundColorRowMatch ? (
                <Row
                  title={t("settings.fullScreenBackgroundBlur")}
                  description={t("settings.fullScreenBackgroundBlurDescription")}
                  action={
                    <VolumeStyleControl
                      value={fullScreenBackgroundBlur}
                      onChange={setFullScreenBackgroundBlur}
                      ariaLabel={t("settings.fullScreenBackgroundBlur")}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || fullScreenBackgroundDarknessRowMatch ? (
                <Row
                  title={t("settings.fullScreenBackgroundDarkness")}
                  description={t("settings.fullScreenBackgroundDarknessDescription")}
                  action={
                    <VolumeStyleControl
                      value={fullScreenBackgroundDarkness}
                      onChange={setFullScreenBackgroundDarkness}
                      ariaLabel={t("settings.fullScreenBackgroundDarkness")}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || dynamicBackdropIntensityRowMatch ? (
                <Row
                  title="Dynamic backdrop intensity"
                  description="Control the movement intensity of the animated background."
                  action={
                    <RangeValueControl
                      value={dynamicBackdropIntensity}
                      onChange={setDynamicBackdropIntensity}
                      min={0}
                      max={100}
                      ariaLabel="Dynamic backdrop intensity"
                      formatValue={(value) => `${value}%`}
                    />
                  }
                />
              ) : null}
              {displaySectionTitleMatch || showLockScreenArtworkRowMatch ? (
                <Row
                  title="Show lock screen artwork"
                  description="Display track art on the system lock screen."
                  action={<ToggleControl checked={showLockScreenArtwork} onCheckedChange={setShowLockScreenArtwork} />}
                />
              ) : null}
              {displaySectionTitleMatch || keyboardShortcutsRowMatch ? (
                <Row
                  title={t("settings.keyboardShortcuts")}
                  description={t("settings.keyboardShortcutsDescription")}
                  action={
                    <Button
                      type="button"
                      variant="outline"
                      className={SETTINGS_ACTION_BUTTON_CLASS}
                      onClick={() => setShortcutGuideOpen(true)}
                    >
                      {t("settings.viewShortcuts")}
                    </Button>
                  }
                />
              ) : null}
            </Section>
          ) : null}

              {isCategoryActive("downloads") && downloadsSectionVisible ? (
                <Section title={downloadsSectionTitle} onBack={hasSettingsSearchQuery ? undefined : () => setActiveCategory(null)}>
              {downloadsSectionTitleMatch || bulkDownloadMethodRowMatch ? (
                <Row
                  title={t("settings.bulkDownloadMethod")}
                  description={t("settings.bulkDownloadMethodDescription")}
                  action={
                    <SelectControl
                      value={bulkDownloadMethod}
                      onChange={(value) => setBulkDownloadMethod(value as typeof bulkDownloadMethod)}
                      options={bulkDownloadMethodOptions}
                    />
                  }
                />
              ) : null}
              {downloadsSectionTitleMatch || forceZipAsBlobRowMatch ? (
                <Row
                  title={t("settings.forceZipAsBlob")}
                  description={t("settings.forceZipAsBlobDescription")}
                  action={<ToggleControl checked={forceZipAsBlob} onCheckedChange={setForceZipAsBlob} />}
                />
              ) : null}
              {downloadsSectionTitleMatch || downloadLyricsRowMatch ? (
                <Row
                  title={t("settings.downloadLyrics")}
                  description={t("settings.downloadLyricsDescription")}
                  action={<ToggleControl checked={downloadLyrics} onCheckedChange={setDownloadLyrics} />}
                />
              ) : null}
              {downloadsSectionTitleMatch || romajiLyricsRowMatch ? (
                <Row
                  title={t("settings.romajiLyrics")}
                  description={t("settings.romajiLyricsDescription")}
                  action={<ToggleControl checked={downloadRomajiLyrics} onCheckedChange={setDownloadRomajiLyrics} />}
                />
              ) : null}
              {downloadsSectionTitleMatch || downloadQualityRowMatch ? (
                <Row
                  title={t("settings.downloadQuality")}
                  description={t("settings.downloadQualityDescription")}
                  action={
                    <SelectControl
                      value={downloadQuality}
                      onChange={(value) => setDownloadQuality(value as typeof downloadQuality)}
                      options={downloadQualityOptions}
                    />
                  }
                />
              ) : null}
              {downloadsSectionTitleMatch || losslessContainerRowMatch ? (
                <Row
                  title={t("settings.losslessContainer")}
                  description={t("settings.losslessContainerDescription")}
                  action={
                    <SelectControl
                      value={losslessContainer}
                      onChange={(value) => setLosslessContainer(value as typeof losslessContainer)}
                      options={losslessContainerOptions}
                    />
                  }
                />
              ) : null}
              {downloadsSectionTitleMatch || coverArtSizeRowMatch ? (
                <Row
                  title={t("settings.coverArtSize")}
                  description={t("settings.coverArtSizeDescription")}
                  action={
                    <NumberInputControl
                      value={downloadCoverArtSize}
                      onChange={setDownloadCoverArtSize}
                      min={128}
                      max={4000}
                    />
                  }
                />
              ) : null}
              {downloadsSectionTitleMatch || filenameTemplateRowMatch ? (
                <Row
                  title={t("settings.filenameTemplate")}
                  description={(
                    <>
                      <p>{t("settings.filenameTemplateDescription")}</p>
                      <p>{t("settings.filenameTemplateTokens")}</p>
                    </>
                  )}
                  action={(
                    <TextInputControl
                      value={downloadFilenameTemplate}
                      onChange={setDownloadFilenameTemplate}
                    />
                  )}
                  className="lg:items-start"
                />
              ) : null}
              {downloadsSectionTitleMatch || folderTemplateRowMatch ? (
                <Row
                  title={t("settings.folderTemplate")}
                  description={(
                    <>
                      <p>{t("settings.folderTemplateDescription")}</p>
                      <p>{t("settings.folderTemplateTokens")}</p>
                    </>
                  )}
                  action={(
                    <TextInputControl
                      value={downloadFolderTemplate}
                      onChange={setDownloadFolderTemplate}
                    />
                  )}
                  className="lg:items-start"
                />
              ) : null}
              {downloadsSectionTitleMatch || generateM3URowMatch ? (
                <Row
                  title={t("settings.generateM3U")}
                  description={t("settings.generateM3UDescription")}
                  action={<ToggleControl checked={generateM3U} onCheckedChange={setGenerateM3U} />}
                />
              ) : null}
              {downloadsSectionTitleMatch || generateM3U8RowMatch ? (
                <Row
                  title={t("settings.generateM3U8")}
                  description={t("settings.generateM3U8Description")}
                  action={<ToggleControl checked={generateM3U8} onCheckedChange={setGenerateM3U8} />}
                />
              ) : null}
              {downloadsSectionTitleMatch || generateCueRowMatch ? (
                <Row
                  title={t("settings.generateCue")}
                  description={t("settings.generateCueDescription")}
                  action={<ToggleControl checked={generateCue} onCheckedChange={setGenerateCue} />}
                />
              ) : null}
              {downloadsSectionTitleMatch || generateNfoRowMatch ? (
                <Row
                  title={t("settings.generateNfo")}
                  description={t("settings.generateNfoDescription")}
                  action={<ToggleControl checked={generateNfo} onCheckedChange={setGenerateNfo} />}
                />
              ) : null}
              {downloadsSectionTitleMatch || generateJsonRowMatch ? (
                <Row
                  title={t("settings.generateJson")}
                  description={t("settings.generateJsonDescription")}
                  action={<ToggleControl checked={generateJson} onCheckedChange={setGenerateJson} />}
                />
              ) : null}
              {downloadsSectionTitleMatch || relativePathsRowMatch ? (
                <Row
                  title={t("settings.relativePaths")}
                  description={t("settings.relativePathsDescription")}
                  action={<ToggleControl checked={relativePaths} onCheckedChange={setRelativePaths} />}
                />
              ) : null}
              {downloadsSectionTitleMatch || separateDiscsRowMatch ? (
                <Row
                  title={t("settings.separateDiscs")}
                  description={t("settings.separateDiscsDescription")}
                  action={<ToggleControl checked={separateDiscs} onCheckedChange={setSeparateDiscs} />}
                />
              ) : null}
              {downloadsSectionTitleMatch || includeCoverFileRowMatch ? (
                <Row
                  title={t("settings.includeCoverFile")}
                  description={t("settings.includeCoverFileDescription")}
                  action={<ToggleControl checked={includeCoverFile} onCheckedChange={setIncludeCoverFile} />}
                />
              ) : null}
            </Section>
          ) : null}

              {isCategoryActive("library") && librarySectionVisible ? (
                <Section title={librarySectionTitle} onBack={hasSettingsSearchQuery ? undefined : () => setActiveCategory(null)}>
              {librarySectionTitleMatch || showLocalFilesRowMatch ? (
                <Row
                  title={t("settings.showLocalFiles")}
                  description={t("settings.showLocalFilesDescription")}
                  action={<ToggleControl checked={showLocalFiles} onCheckedChange={setShowLocalFiles} />}
                />
              ) : null}
              {librarySectionTitleMatch || localFilesSummaryRowMatch ? (
                <Row
                  title={t("settings.localFilesCount", { count: localFiles.length })}
                  description={t("settings.localFilesStorage", { size: formatBytes(totalBytes) })}
                  action={
                    <Button
                      variant="outline"
                      className={SETTINGS_ACTION_BUTTON_CLASS}
                      onClick={() => navigate("/local-files")}
                    >
                      {t("settings.openLocalFiles")}
                    </Button>
                  }
                />
              ) : null}
              {librarySectionTitleMatch || libraryCardStyleRowMatch ? (
                <Row
                  title={t("settings.libraryCardStyle")}
                  description={t("settings.libraryCardStyleDescription")}
                  action={
                    <SelectControl
                      value={libraryItemStyle}
                      onChange={(value) => setLibraryItemStyle(value as typeof libraryItemStyle)}
                      options={[
                        { value: "cover", label: t("settings.libraryCardStyleCover") },
                        { value: "list", label: t("settings.libraryCardStyleList") },
                      ]}
                    />
                  }
                />
              ) : null}
              {librarySectionTitleMatch || cardSizeRowMatch ? (
                <Row
                  title={t("settings.cardSize")}
                  description={t("settings.cardSizeDescription")}
                  action={
                    <SelectControl
                      value={cardSize}
                      onChange={(value) => setCardSize(value as typeof cardSize)}
                      options={[
                        { value: "smaller", label: t("settings.sizeSmaller") },
                        { value: "small", label: t("settings.sizeSmall") },
                        { value: "default", label: t("settings.sizeDefault") },
                        { value: "big", label: t("settings.sizeBig") },
                        { value: "bigger", label: t("settings.sizeBigger") },
                      ]}
                    />
                  }
                />
              ) : null}
              {librarySectionTitleMatch || dynamicCardsRowMatch ? (
                <Row
                  title={t("settings.dynamicCards")}
                  description={t("settings.dynamicCardsDescription")}
                  action={
                    <SelectControl
                      value={dynamicCardsEnabled ? "dynamic" : "normal"}
                      onChange={(value) => setDynamicCardsEnabled(value === "dynamic")}
                      options={[
                        { value: "dynamic", label: t("settings.dynamicCardsEnabledOption") },
                        { value: "normal", label: t("settings.dynamicCardsDisabledOption") },
                      ]}
                    />
                  }
                />
              ) : null}
            </Section>
          ) : null}

          {isCategoryActive("admin") && isAdmin ? (
            <Section title={adminSectionTitle} onBack={hasSettingsSearchQuery ? undefined : () => setActiveCategory(null)}>
              {adminSectionTitleMatch || adminRowMatch ? (
                <Row
                  title="Open privacy audit"
                  description="Review user accounts through the secured admin audit surface."
                  action={
                    <Button
                      variant="outline"
                      className={SETTINGS_ACTION_BUTTON_CLASS}
                      onClick={() => navigate("/admin")}
                    >
                      Open audit <Shield className="ml-2 h-4 w-4" />
                    </Button>
                  }
                />
              ) : null}
            </Section>
          ) : null}

              {isCategoryActive("storage") && storageSectionVisible ? (
                <Section title={storageSectionTitle} onBack={hasSettingsSearchQuery ? undefined : () => setActiveCategory(null)}>
                  {storageSectionTitleMatch || offlineAppRowMatch ? (
                    <Row
                      title={t("settings.offlineApp")}
                      description={serviceWorkerReady ? t("settings.offlineAppReady") : t("settings.offlineAppPending")}
                      action={serviceWorkerReady ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />}
                    />
                  ) : null}
                  {storageSectionTitleMatch || storageUsageRowMatch ? (
                    <Row
                      title={t("settings.storageUsage")}
                      description={t("settings.storageUsageDescription", {
                        used: formatBytes(resolvedStorageUsageBytes),
                        quota: resolvedStorageQuotaBytes ? ` of ${formatBytes(resolvedStorageQuotaBytes)}` : "",
                      })}
                      action={browserStorageSnapshot.persistenceSupported ? (
                        <div className="flex flex-col gap-2 sm:items-end">
                          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-center text-xs font-semibold text-white/80">
                            {browserStorageSnapshot.persisted ? t("settings.storagePersistent") : t("settings.storageTemporary")}
                          </span>
                          {!browserStorageSnapshot.persisted ? (
                            <Button
                              type="button"
                              variant="outline"
                              className={SETTINGS_ACTION_BUTTON_CLASS}
                              onClick={() => {
                                void requestPersistentStorage();
                              }}
                            >
                              {t("settings.keepOfflineData")}
                            </Button>
                          ) : null}
                        </div>
                      ) : undefined}
                    />
                  ) : null}
                  {storageSectionTitleMatch || storageLocalFilesRowMatch ? (
                    <Row
                      title={t("settings.localFilesCount", { count: localFiles.length })}
                      description={t("settings.localFilesStorage", { size: formatBytes(totalBytes) })}
                      action={
                        <Button
                          variant="outline"
                          className={SETTINGS_ACTION_BUTTON_CLASS}
                          onClick={() => navigate("/local-files")}
                        >
                          {t("settings.openLocalFiles")}
                        </Button>
                      }
                    />
                  ) : null}
                  {storageSectionTitleMatch || cacheRowMatch ? (
                    <Row
                      title={t("settings.cacheSize", { size: (resolvedCacheBytes / (1024 * 1024)).toFixed(1) })}
                      description={t("settings.cacheDescription")}
                      action={
                        <Button
                          variant="destructive"
                          className={SETTINGS_DESTRUCTIVE_BUTTON_CLASS}
                          onClick={clearCache}
                        >
                          {t("settings.clearCache")}
                        </Button>
                      }
                    />
                  ) : null}
                  {storageSectionTitleMatch || storageLocationRowMatch ? (
                    <Row
                      title={t("settings.offlineStorageLocation")}
                      description={`${window.location.origin} · IndexedDB + Cache Storage`}
                      action={
                        <div className="flex items-center justify-end">
                          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-white/80">
                            {isOnline ? t("settings.storageOnline") : t("settings.storageOffline")}
                          </span>
                        </div>
                      }
                    />
                  ) : null}
                </Section>
              ) : null}

              {hasSettingsSearchQuery && !hasVisibleSearchResults ? (
                <UtilityPagePanel className={cn("px-5 py-6 text-sm text-muted-foreground", PANEL_SURFACE_CLASS)}>
                  {t("settings.searchNoResults")}
                </UtilityPagePanel>
              ) : null}
            </div>
          )}
        </div>
      </PageTransition>

      <Dialog
        open={deleteAccountDialogOpen}
        onOpenChange={(open) => {
          setDeleteAccountDialogOpen(open);
          if (!open) {
            setDeleteAccountPassword("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete account</DialogTitle>
            <DialogDescription>
              This permanently removes your Knobb account, profile, and account-scoped library data. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {deleteAccountNeedsPassword ? (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  Enter your current password to confirm account deletion.
                </p>
                <Input
                  type="password"
                  value={deleteAccountPassword}
                  onChange={(event) => setDeleteAccountPassword(event.target.value)}
                  placeholder="Current password"
                  autoComplete="current-password"
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                This account uses social sign-in. Secure self-serve deletion is not available yet because Settings does
                not have a provider reauthentication step for this sign-in method.
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              className={SETTINGS_ACTION_BUTTON_CLASS}
              onClick={() => setDeleteAccountDialogOpen(false)}
              disabled={accountAction === "delete-account"}
            >
              {deleteAccountSelfServeSupported ? "Cancel" : "Close"}
            </Button>
            {deleteAccountSelfServeSupported ? (
              <Button
                variant="destructive"
                className={SETTINGS_DESTRUCTIVE_BUTTON_CLASS}
                onClick={() => {
                  void handleDeleteAccount();
                }}
                disabled={accountAction === "delete-account" || (deleteAccountNeedsPassword && !deleteAccountPassword)}
              >
                {accountAction === "delete-account" ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  "Delete account"
                )}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <KeyboardShortcutsDialog
        open={shortcutGuideOpen}
        onOpenChange={setShortcutGuideOpen}
      />
    </UtilityPageLayout>
  );
}

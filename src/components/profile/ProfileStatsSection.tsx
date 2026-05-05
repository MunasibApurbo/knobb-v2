import { BarChart3, Clock, Disc3, Music, TrendingUp, User } from "@/lib/icons/lucide-wrapper";
import { ArtistLink } from "@/components/artist/ArtistLink";
import { ArtistContextMenu } from "@/components/context-menu/ArtistContextMenu";
import { TrackContextMenu } from "@/components/context-menu/TrackContextMenu";
import { UtilityPagePanel } from "@/components/layout/UtilityPageLayout";
import type { ListeningStats, StatsRange } from "@/lib/history/listeningIntelligence";
import type { Track } from "@/types/music";

type ProfileStatsSectionProps = {
  range: StatsRange;
  stats: ListeningStats;
  maxHour: number;
  artistImages: Record<string, string>;
  onRangeChange: (range: StatsRange) => void;
  onArtistSelect: (artist: string) => void;
  onTrackSelect: (track: Track) => void;
};

function formatListenedMinutes(listenedSeconds: number) {
  return `${Math.max(1, Math.round(listenedSeconds / 60))} min`;
}

function formatPeakHour(hour: number) {
  const normalizedHour = ((hour % 24) + 24) % 24;
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(2026, 0, 1, normalizedHour, 0, 0));
}

export function ProfileStatsSection({
  range,
  stats,
  maxHour,
  artistImages,
  onRangeChange,
  onArtistSelect,
  onTrackSelect,
}: ProfileStatsSectionProps) {
  const topTracksQueue = stats.topTracks.map(({ track }) => track);
  const hasListeningData =
    stats.totalCountedPlays > 0 ||
    stats.totalMinutes > 0 ||
    stats.topArtists.length > 0 ||
    stats.topTracks.length > 0 ||
    stats.hourCounts.some((count) => count > 0);

  return (
    <UtilityPagePanel className="profile-stats-panel flex w-full flex-col overflow-hidden p-0 !bg-black">
      <div className="flex flex-col gap-3 border-b border-white/10 bg-black px-4 py-4 sm:flex-row sm:items-center sm:justify-between md:px-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
          <BarChart3 className="w-5 h-5" style={{ color: "hsl(var(--dynamic-accent))" }} />
          Listening Stats
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { value: "7d", label: "7D" },
            { value: "30d", label: "30D" },
            { value: "all", label: "All" },
          ].map((option) => (
            <button
              key={option.value}
              onClick={() => onRangeChange(option.value as StatsRange)}
              className={`menu-sweep-hover relative overflow-hidden px-3 py-1 text-xs font-semibold rounded-[var(--control-radius)] transition-colors ${range === option.value
                ? "text-black"
                : "text-muted-foreground"
              }`}
              style={range === option.value ? { backgroundColor: "hsl(var(--player-waveform))" } : undefined}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {!hasListeningData ? (
        <div className="flex min-h-[20rem] flex-col items-center justify-center gap-4 px-6 py-12 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]">
            <BarChart3 className="h-7 w-7 text-muted-foreground" />
          </div>
          <div className="space-y-2">
            <h3 className="text-xl font-semibold text-foreground">No listening stats yet</h3>
            <p className="max-w-xl text-sm leading-6 text-muted-foreground">
              Start playing a few songs and we&apos;ll fill this page with your counted plays, favorite artists, top tracks, and activity patterns.
            </p>
          </div>
        </div>
      ) : (
        <>
      <div className="profile-stats-metrics grid grid-cols-1 border border-white/5 bg-black sm:grid-cols-3">
        {[
          { icon: Music, label: "Counted Plays", value: stats.totalCountedPlays.toString() },
          { icon: Clock, label: "Minutes Listened", value: stats.totalMinutes.toString() },
          { icon: TrendingUp, label: "Peak Hour", value: formatPeakHour(stats.peakHour) },
        ].map(({ icon: Icon, label, value }) => (
          <div
            key={label}
            className="group menu-sweep-hover relative flex aspect-video flex-col items-center justify-center gap-3 border-r border-white/5 bg-[#0a0a0a] last:border-r-0 p-6 text-center transition-all duration-300 active:scale-[0.98]"
          >
            <div className="flex h-10 w-10 items-center justify-center transition-all duration-300 group-hover:scale-110">
              <Icon className="h-6 w-6 text-muted-foreground transition-colors group-hover:text-black" />
            </div>
            <div className="space-y-1">
              <p className="text-2xl font-black tracking-tight text-foreground transition-colors group-hover:text-black sm:text-3xl">{value}</p>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground/60 transition-colors group-hover:text-black/60">{label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col border-white/10 bg-black group">
        <div className="flex min-h-14 items-center px-4 py-4 md:px-6">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.15em] text-muted-foreground/60 flex items-center gap-2">
            <Clock className="w-4 h-4" style={{ color: "hsl(var(--dynamic-accent))" }} />
            Activity by Hour
          </h2>
        </div>
        <div className="px-4 md:px-6 py-4 pb-6">
          <div className="flex h-24 items-end gap-1 sm:h-40">
            {stats.hourCounts.map((count, index) => (
              <div key={index} className="flex-1 flex flex-col items-center group/bar cursor-default h-full justify-end">
                <div
                  className="w-full transition-all duration-500 group-hover/bar:bg-[hsl(var(--dynamic-accent))] group-hover/bar:scale-y-[1.04] origin-bottom rounded-t-full"
                  style={{
                    height: `${(count / maxHour) * 100}%`,
                    minHeight: count > 0 ? 3 : 1,
                    backgroundColor: `hsl(var(--dynamic-accent) / ${0.28 + (count / maxHour) * 0.72})`,
                  }}
                />
              </div>
            ))}
          </div>
          <div className="flex justify-between text-[10px] text-muted-foreground/40 pt-4 font-mono uppercase tracking-widest">
            <span>12am</span>
            <span>6am</span>
            <span>12pm</span>
            <span>6pm</span>
            <span>11pm</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-0 bg-black md:grid-cols-2">
        <div className="flex flex-col px-2 md:px-3">
          <div className="flex min-h-14 items-center px-2 py-4 md:px-3">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.15em] text-muted-foreground/60 flex items-center gap-2">
              <Disc3 className="w-4 h-4" style={{ color: "hsl(var(--dynamic-accent))" }} />
              Top Artists
            </h2>
          </div>
          {stats.topArtists.length === 0 ? (
            <div className="p-6">
              <p className="text-sm text-muted-foreground">No data yet.</p>
            </div>
          ) : (
            <div className="profile-stats-list flex flex-col gap-1 pb-6">
              {stats.topArtists.map(({ artist, listenedSeconds }, index) => (
                <ArtistContextMenu key={artist} artistName={artist} artistImageUrl={artistImages[artist]}>
                  <button
                    type="button"
                    className="profile-stats-row group relative overflow-hidden flex w-full items-center gap-4 px-4 py-2.5 text-left rounded-[var(--control-radius)] transition-all duration-200 menu-sweep-row"
                    onClick={() => onArtistSelect(artist)}
                  >
                    <span className="relative z-10 w-4 text-[10px] font-mono tabular-nums text-muted-foreground/60 transition-colors group-hover:text-[hsl(var(--dynamic-accent-foreground))]">{index + 1}.</span>
                    {artistImages[artist] ? (
                      <img src={artistImages[artist]} alt={artist} loading="lazy" decoding="async" className="relative z-10 h-10 w-10 shrink-0 rounded-full object-cover" />
                    ) : (
                      <div className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/5">
                        <User className="h-5 w-5 text-muted-foreground/60 transition-colors group-hover:text-[hsl(var(--dynamic-accent-foreground)/0.7)]" />
                      </div>
                    )}
                    <div className="relative z-10 min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-white transition-colors group-hover:text-[hsl(var(--dynamic-accent-foreground))]">{artist}</p>
                    </div>
                    <span className="relative z-10 text-[10px] font-mono font-medium text-muted-foreground/50 sm:text-[11px] group-hover:text-[hsl(var(--dynamic-accent-foreground)/0.7)]">{formatListenedMinutes(listenedSeconds)}</span>
                  </button>
                </ArtistContextMenu>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col px-2 md:px-3">
          <div className="flex min-h-14 items-center px-2 py-4 md:px-3">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.15em] text-muted-foreground/60 flex items-center gap-2">
              <Music className="w-4 h-4" style={{ color: "hsl(var(--dynamic-accent))" }} />
              Top Tracks
            </h2>
          </div>
          {stats.topTracks.length === 0 ? (
            <div className="p-6">
              <p className="text-sm text-muted-foreground">No data yet.</p>
            </div>
          ) : (
            <div className="profile-stats-list flex flex-col gap-1 pb-6">
              {stats.topTracks.map(({ track, listenedSeconds }, index) => (
                <TrackContextMenu key={track.id} track={track} tracks={topTracksQueue} touchMenuMode="swipe-left">
                  <button
                    type="button"
                    className="profile-stats-row content-visibility-list group relative overflow-hidden flex w-full items-center gap-4 px-4 py-2.5 text-left rounded-[var(--control-radius)] transition-all duration-200 menu-sweep-row"
                    onClick={() => onTrackSelect(track)}
                  >
                    <span className="relative z-10 w-4 text-[10px] font-mono tabular-nums text-muted-foreground/60 transition-colors group-hover:text-[hsl(var(--dynamic-accent-foreground))]">{index + 1}.</span>
                    <img src={track.coverUrl} alt="" loading="lazy" decoding="async" className="relative z-10 h-10 w-10 shrink-0 rounded-full object-cover" />
                    <div className="relative z-10 min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-white transition-colors group-hover:text-[hsl(var(--dynamic-accent-foreground))]">{track.title}</p>
                      <ArtistLink
                        name={track.artist}
                        artistId={track.artistId}
                        className="block truncate text-[11px] font-medium text-muted-foreground/60 transition-colors group-hover:text-[hsl(var(--dynamic-accent-foreground)/0.8)]"
                        onClick={(event) => event.stopPropagation()}
                      />
                    </div>
                    <span className="relative z-10 text-[10px] font-mono font-medium text-muted-foreground/50 sm:text-[11px] group-hover:text-[hsl(var(--dynamic-accent-foreground)/0.7)]">{formatListenedMinutes(listenedSeconds)}</span>
                  </button>
                </TrackContextMenu>
              ))}
            </div>
          )}
        </div>
      </div>
        </>
      )}
    </UtilityPagePanel>
  );
}

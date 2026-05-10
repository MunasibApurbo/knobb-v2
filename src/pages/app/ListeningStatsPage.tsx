import { useAuth } from "@/contexts/AuthContext";
import { PlayHistoryEntry, usePlayHistory } from "@/hooks/library/usePlayHistory";
import { BarChart3, Clock, Music, Disc3, TrendingUp } from "@/lib/icons/lucide-wrapper";
import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { PageTransition } from "@/components/layout/PageTransition";
import { UtilityPageLayout, UtilityPagePanel } from "@/components/layout/UtilityPageLayout";
import { useNavigate } from "react-router-dom";
import { StatsRange, computeListeningStats, filterHistoryByRange } from "@/lib/history/listeningIntelligence";
import { buildTrackAlbumPath } from "@/lib/ui/mediaNavigation";
import { DEFAULT_SCROBBLE_PERCENT } from "@/lib/history/playHistoryDefaults";
import { ArtistLink } from "@/components/artist/ArtistLink";
import { ArtistContextMenu } from "@/components/context-menu/ArtistContextMenu";
import { TrackContextMenu } from "@/components/context-menu/TrackContextMenu";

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

export default function ListeningStatsPage() {
  const { user } = useAuth();
  const { getHistory } = usePlayHistory();
  const navigate = useNavigate();
  const [history, setHistory] = useState<PlayHistoryEntry[]>([]);
  const [range, setRange] = useState<StatsRange>("30d");

  useEffect(() => {
    if (!user) {
      return;
    }
    getHistory(1000).then(setHistory);
  }, [user, getHistory]);

  const filteredHistory = useMemo(
    () => filterHistoryByRange(history, range),
    [history, range]
  );

  const stats = useMemo(
    () => computeListeningStats(filteredHistory, DEFAULT_SCROBBLE_PERCENT),
    [filteredHistory]
  );
  const topTracksQueue = useMemo(() => stats.topTracks.map(({ track }) => track), [stats.topTracks]);

  if (!user) {
    return (
      <PageTransition>
        <UtilityPageLayout
          eyebrow="Stats"
          title="Listening Stats"
          description="Tracked listening patterns, top artists, and top songs show up here."
        >
          <UtilityPagePanel className="flex flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
            <BarChart3 className="mb-4 h-12 w-12 text-muted-foreground" />
            <p className="mb-4 text-muted-foreground">Sign in to see your listening stats.</p>
            <Button onClick={() => navigate("/auth")}>Sign In</Button>
          </UtilityPagePanel>
        </UtilityPageLayout>
      </PageTransition>
    );
  }

  const maxHour = Math.max(...stats.hourCounts, 1);

  return (
    <PageTransition>
      <UtilityPageLayout
        eyebrow="Stats"
        title="Listening Stats"
        description="Tracked listening patterns, top artists, and your most played songs."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {[
              { value: "7d", label: "7D" },
              { value: "30d", label: "30D" },
              { value: "all", label: "All" },
            ].map((option) => (
              <button
                key={option.value}
                onClick={() => setRange(option.value as StatsRange)}
                className={`menu-sweep-hover relative overflow-hidden px-3 py-2 text-xs font-semibold rounded-[var(--control-radius)] transition-colors ${
                  range === option.value
                    ? "text-black"
                    : "text-muted-foreground"
                }`}
                style={range === option.value ? { backgroundColor: "hsl(var(--player-waveform))" } : undefined}
              >
                {option.label}
              </button>
            ))}
          </div>
        }
      >
        <div className="grid grid-cols-1 border border-white/5 bg-black sm:grid-cols-3">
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

        <UtilityPagePanel className="space-y-3 px-4 py-5 sm:px-5">
          <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.15em] text-muted-foreground/60">
            <Clock className="h-4 w-4" style={{ color: `hsl(var(--dynamic-accent))` }} />
            Activity by Hour
          </h2>
          <div className="flex h-24 items-end gap-1 sm:h-32">
            {stats.hourCounts.map((count, index) => (
              <div key={index} className="flex flex-1 flex-col items-center gap-0.5">
                <div
                  className="w-full transition-all duration-500 ease-out rounded-t-full origin-bottom"
                  style={{
                    height: `${(count / maxHour) * 100}%`,
                    minHeight: count > 0 ? 3 : 1,
                    backgroundColor: `hsl(var(--dynamic-accent) / ${0.3 + (count / maxHour) * 0.7})`,
                  }}
                />
              </div>
            ))}
          </div>
          <div className="flex justify-between text-[10px] uppercase tracking-wider text-muted-foreground sm:text-xs">
            <span>12am</span>
            <span>6am</span>
            <span>12pm</span>
            <span>6pm</span>
            <span>11pm</span>
          </div>
        </UtilityPagePanel>

        <UtilityPagePanel className="space-y-3 px-4 py-5 sm:px-5">
          <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.15em] text-muted-foreground/60">
            <Disc3 className="h-4 w-4" style={{ color: `hsl(var(--dynamic-accent))` }} />
            Top Artists
          </h2>
          {stats.topArtists.length === 0 ? (
            <p className="text-sm text-muted-foreground">No data yet.</p>
          ) : (
            <div className="flex flex-col gap-1">
              {stats.topArtists.map(({ artist, listenedSeconds }, index) => (
                <ArtistContextMenu key={artist} artistName={artist}>
                  <button
                    type="button"
                    onClick={() => navigate(`/search?q=${encodeURIComponent(artist)}`)}
                    className="menu-sweep-hover flex w-full items-center gap-3 rounded-[var(--control-radius)] px-4 py-2.5 text-left transition-all duration-200"
                  >
                    <span className="w-5 shrink-0 text-[10px] font-mono font-medium text-muted-foreground/60">{index + 1}.</span>
                    <div className="min-w-0 flex-1">
                      <ArtistLink
                        name={artist}
                        className="block truncate text-sm font-bold text-white"
                        onClick={(event) => event.stopPropagation()}
                      />
                    </div>
                    <span className="text-[10px] font-mono font-medium text-muted-foreground/50 sm:text-[11px]">{formatListenedMinutes(listenedSeconds)}</span>
                  </button>
                </ArtistContextMenu>
              ))}
            </div>
          )}
        </UtilityPagePanel>

        <UtilityPagePanel className="space-y-3 px-4 py-5 sm:px-5">
          <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.15em] text-muted-foreground/60">
            <Music className="h-4 w-4" style={{ color: `hsl(var(--dynamic-accent))` }} />
            Top Tracks
          </h2>
          {stats.topTracks.length === 0 ? (
            <p className="text-sm text-muted-foreground">No data yet.</p>
          ) : (
            <div className="flex flex-col gap-1">
              {stats.topTracks.map(({ track, listenedSeconds }, index) => (
                <TrackContextMenu key={track.id} track={track} tracks={topTracksQueue} touchMenuMode="swipe-left">
                  <button
                    type="button"
                    onClick={() => {
                      const albumPath = buildTrackAlbumPath(track);
                      if (albumPath) navigate(albumPath);
                    }}
                    className="menu-sweep-hover content-visibility-list flex w-full items-center gap-4 rounded-[var(--control-radius)] px-4 py-2.5 text-left transition-all duration-200"
                  >
                    <span className="w-5 shrink-0 text-[10px] font-mono font-medium text-muted-foreground/60">{index + 1}.</span>
                    <img src={track.coverUrl} alt="" loading="lazy" decoding="async" className="h-10 w-10 shrink-0 rounded-[var(--control-radius)] object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-foreground">{track.title}</p>
                      <ArtistLink
                        name={track.artist}
                        artistId={track.artistId}
                        className="block truncate text-[11px] font-medium text-muted-foreground/60"
                        onClick={(event) => event.stopPropagation()}
                      />
                    </div>
                    <span className="text-[10px] font-mono font-medium text-muted-foreground/50 sm:text-[11px]">{formatListenedMinutes(listenedSeconds)}</span>
                  </button>
                </TrackContextMenu>
              ))}
            </div>
          )}
        </UtilityPagePanel>
      </UtilityPageLayout>
    </PageTransition>
  );
}

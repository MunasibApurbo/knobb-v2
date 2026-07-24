import { useEffect, useRef, useState } from "react";
import { getVideoPlaybackSource } from "@/lib/api/musicApi";

type DetailHeroVideoProps = {
  videoId: number | string;
  onReady?: () => void;
};

export function DetailHeroVideo({ videoId, onReady }: DetailHeroVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let hlsPlayer: any = null;
    let dashPlayer: any = null;
    let active = true;

    // Reset state
    setIsPlaying(false);
    video.src = "";
    video.removeAttribute("src");

    const setupStream = async () => {
      try {
        const id = typeof videoId === "string" ? Number(videoId.replace(/^(tidal-|qobuz-|ytm-)/, "")) : videoId;
        if (Number.isNaN(id) || id <= 0) return;

        const playbackSource = await getVideoPlaybackSource(id);
        if (!active || !playbackSource) return;

        const { url, type } = playbackSource;

        if (type === "hls") {
          const Hls = (await import("hls.js")).default;
          if (Hls.isSupported()) {
            hlsPlayer = new Hls({
              autoStartLoad: true,
              maxBufferLength: 20,
            });
            hlsPlayer.loadSource(url);
            hlsPlayer.attachMedia(video);
            hlsPlayer.on(Hls.Events.MANIFEST_PARSED, () => {
              // Force the highest quality level immediately on manifest parsed
              hlsPlayer.currentLevel = hlsPlayer.levels.length - 1;
              video.play().catch(() => undefined);
            });
          } else if (
            Boolean(video.canPlayType("application/vnd.apple.mpegurl")) ||
            Boolean(video.canPlayType("audio/mpegurl"))
          ) {
            video.src = url;
            video.load();
            video.play().catch(() => undefined);
          }
        } else if (type === "dash") {
          const dashjs = await import("dashjs");
          dashPlayer = dashjs.MediaPlayer().create();
          dashPlayer.initialize(video, url, true);
          dashPlayer.updateSettings({
            streaming: {
              buffer: {
                stableBufferTime: 8,
              },
              abr: {
                initialBitrate: {
                  video: 10000000 // 10 Mbps (forces high resolution stream)
                }
              }
            },
          });
        } else {
          // Direct source
          video.src = url;
          video.load();
          video.play().catch(() => undefined);
        }
      } catch (err) {
        console.error("Failed to load video for DetailHero banner:", err);
      }
    };

    void setupStream();

    const handlePlaying = () => {
      setIsPlaying(true);
      if (onReady) onReady();
    };

    video.addEventListener("playing", handlePlaying);

    return () => {
      active = false;
      video.removeEventListener("playing", handlePlaying);

      if (hlsPlayer) {
        try {
          hlsPlayer.destroy();
        } catch {}
      }
      if (dashPlayer) {
        try {
          dashPlayer.reset();
        } catch {}
      }
    };
  }, [videoId, onReady]);

  return (
    <video
      ref={videoRef}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
        isPlaying ? "opacity-100" : "opacity-0"
      }`}
      muted
      loop
      autoPlay
      playsInline
      controls={false}
      preload="auto"
      style={{
        transform: "scale(1.02)",
      }}
    />
  );
}

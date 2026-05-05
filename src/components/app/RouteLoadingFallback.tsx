import { useEffect } from "react";

type RouteLoadingFallbackProps = {
  title?: string;
  detail?: string;
  variant?: "fullscreen" | "section";
};

export function RouteLoadingFallback({
  title = "Loading Knobb",
  detail = "Preparing the next view.",
  variant = "fullscreen",
}: RouteLoadingFallbackProps) {
  const isFullscreen = variant === "fullscreen";

  return (
    <div
      className={
        isFullscreen
          ? "flex min-h-screen w-full items-center justify-center bg-black px-6 py-10 text-white"
          : "flex min-h-[45vh] w-full items-center justify-center px-6 py-10 text-white"
      }
    >
      <div className="w-full max-w-xl rounded-[28px] border border-white/10 bg-black/40 p-6 text-center shadow-[0_30px_120px_rgba(0,0,0,0.42)] backdrop-blur-xl">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.28em] text-white/46">
          Knobb Status
        </p>
        <h1 className="mt-4 text-[clamp(1.8rem,4vw,2.6rem)] font-black tracking-[-0.05em] text-white">
          {title}
        </h1>
        <p className="mt-3 text-sm leading-6 text-white/68">
          {detail}
        </p>
      </div>
    </div>
  );
}

export function AppBootReadySignal() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.__KNOBB_MARK_BOOT_READY__?.();
  }, []);

  return null;
}

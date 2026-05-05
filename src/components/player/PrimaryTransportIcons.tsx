import type { SVGProps } from "react";
import { cn } from "@/lib/utils/utils";

type PrimaryTransportIconProps = SVGProps<SVGSVGElement>;
type PrimaryTransportGlyphProps = {
  busyClassName?: string;
  isBusy?: boolean;
  isPlaying: boolean;
  pauseClassName?: string;
  playClassName?: string;
};

function joinClasses(...values: Array<string | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function PrimaryPauseIcon({ className, ...props }: PrimaryTransportIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={joinClasses("primary-transport-icon primary-transport-icon-pause", className)}
      shapeRendering="geometricPrecision"
      {...props}
    >
      <rect x="6" y="4" width="4" height="16" rx="2" />
      <rect x="14" y="4" width="4" height="16" rx="2" />
    </svg>
  );
}


export function PrimaryPlayIcon({ className, ...props }: PrimaryTransportIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={joinClasses("primary-transport-icon primary-transport-icon-play", className)}
      shapeRendering="geometricPrecision"
      {...props}
    >
      <path d="M8 4V20L19 12L8 4Z" />
    </svg>
  );
}


export function PrimaryTransportBusyIcon({ className, ...props }: PrimaryTransportIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={joinClasses("primary-transport-icon primary-transport-icon-busy animate-weighted-spin", className)}
      shapeRendering="geometricPrecision"
      {...props}
    >
      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L21 8" />
      <path d="M21 2v6h-6" />
    </svg>
  );
}


export function PrimaryTransportGlyph({
  busyClassName,
  isBusy = false,
  isPlaying,
  pauseClassName,
  playClassName,
}: PrimaryTransportGlyphProps) {
  return (
    <span className="relative inline-flex items-center justify-center">
      {isBusy ? (
        <PrimaryTransportBusyIcon className={joinClasses("h-full w-full", busyClassName)} />
      ) : isPlaying ? (
        <PrimaryPauseIcon className={pauseClassName} />
      ) : (
        <PrimaryPlayIcon className={playClassName} />
      )}
    </span>
  );
}

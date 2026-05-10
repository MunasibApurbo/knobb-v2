import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils/utils";

export const DETAIL_ACTION_BUTTON_CLASS =
  "detail-action-button hero-action-btn menu-sweep-hover group relative flex h-14 items-center justify-center overflow-hidden border-r border-white/5 bg-transparent px-4 font-semibold text-sm transition-colors last:border-r-0 hover:text-black md:px-5 md:text-base [&>*]:relative [&>*]:z-10";

export const DETAIL_PRIMARY_ACTION_BUTTON_CLASS =
  "detail-action-button hero-action-btn group relative flex h-14 items-center justify-center overflow-hidden border-r border-white/5 bg-[hsl(var(--player-waveform)/0.96)] px-4 font-bold text-sm text-black transition-all last:border-r-0 hover:brightness-105 md:px-5 md:text-base [&>*]:relative [&>*]:z-10";

export const DETAIL_DESTRUCTIVE_ACTION_BUTTON_CLASS =
  "detail-action-button hero-action-btn destructive-sweep-hover group relative flex h-14 items-center justify-center overflow-hidden border-r border-white/5 bg-rose-500/[0.08] px-4 font-semibold text-sm text-rose-200 transition-colors last:border-r-0 hover:text-white md:px-5 md:text-base [&_svg]:text-rose-300 [&>*]:relative [&>*]:z-10";

interface DetailActionBarProps {
  children: ReactNode;
  className?: string;
  columns?: number;
}

export function DetailActionBar({
  children,
  className,
  columns = 4,
}: DetailActionBarProps) {
  return (
    <section
      className={cn(
        "detail-action-bar grid overflow-hidden rounded-[var(--control-radius)] border border-white/10 bg-black/24 shadow-[inset_0_1px_0_rgba(255,255,255,0.035)] grid-cols-2 md:[grid-template-columns:repeat(var(--detail-action-columns),minmax(0,1fr))]",
        className,
      )}
      style={{ "--detail-action-columns": columns } as CSSProperties}
    >
      {children}
    </section>
  );
}

import { memo } from "react";

import { WaveformVisualizer } from "./WaveformVisualizer";

type VisualizerSelectorProps = {
  className?: string;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  trackId: string;
};

function VisualizerSelectorComponent({
  className = "",
  currentTime,
  duration,
  isPlaying,
  trackId,
}: VisualizerSelectorProps) {
  return (
    <div className={`relative ${className}`}>
      <div className="h-full w-full">
        <WaveformVisualizer
          currentTime={currentTime}
          duration={duration}
          isPlaying={isPlaying}
          trackId={trackId}
        />
      </div>
    </div>
  );
}

export const VisualizerSelector = memo(VisualizerSelectorComponent);

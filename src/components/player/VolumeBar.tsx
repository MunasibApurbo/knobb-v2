import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { motion } from "framer-motion";

import { useOptionalSettings } from "@/contexts/SettingsContext";
import { useMotionPreferences } from "@/hooks/ui/useMotionPreferences";
import { MOTION_SPRING } from "@/lib/ui/motion";

type VolumeBarVariant = "inherit" | "visualizer" | "capsule" | "material" | "wavy" | "straight";

interface VolumeBarProps {
  volume: number;
  onChange: (v: number) => void;
  ariaLabel: string;
  ariaValueText?: (value: number) => string;
  className?: string;
  variant?: VolumeBarVariant;
}

const BAR_COUNT = 16;
const KEYBOARD_STEP = 0.05;
const PAGE_STEP = 0.1;
const MATERIAL_TRACK_HEIGHT = 24;
const MATERIAL_TRACK_PADDING_X = 6;
const MATERIAL_TRACK_CENTER_Y = 12;
const MATERIAL_TRACK_WAVELENGTH = 30;
const MATERIAL_TRACK_AMPLITUDE = 3.4;
const MATERIAL_TRACK_SAMPLE_STEP = 3;

function clamp(value: number, min = 0, max = 1) {
  return Math.min(Math.max(value, min), max);
}

function buildMaterialWavePath(
  startX: number,
  endX: number,
  centerY: number,
  amplitude: number,
  phaseOffset: number,
) {
  const width = Math.max(endX - startX, 0);
  if (width <= 0.01) {
    return {
      path: `M ${startX} ${centerY}`,
      endY: centerY,
    };
  }

  if (width < 10) {
    return {
      path: `M ${startX} ${centerY} L ${endX} ${centerY}`,
      endY: centerY,
    };
  }

  const pointCount = Math.max(Math.ceil(width / MATERIAL_TRACK_SAMPLE_STEP), 12);
  let path = "";
  let endY = centerY;

  for (let index = 0; index <= pointCount; index += 1) {
    const ratio = index / pointCount;
    const x = startX + (width * ratio);
    const waveAngle = (((x - startX) / MATERIAL_TRACK_WAVELENGTH) * Math.PI * 2) + phaseOffset;
    const y = centerY + (Math.sin(waveAngle) * amplitude);
    endY = y;
    path += `${index === 0 ? "M" : " L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
  }

  return {
    path,
    endY,
  };
}

function resolveVolumeBarVariant(
  variant: VolumeBarVariant,
  inheritedVariant: "visualizer" | "capsule" | "material",
) {
  if (variant === "inherit") return inheritedVariant;
  if (variant === "wavy") return "visualizer";
  if (variant === "straight") return "capsule";
  return variant;
}

export function VolumeBar({
  volume,
  onChange,
  ariaLabel,
  ariaValueText,
  className = "",
  variant = "inherit",
}: VolumeBarProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const materialTrackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [materialTrackWidth, setMaterialTrackWidth] = useState(240);
  const { motionEnabled } = useMotionPreferences();
  const inheritedSeekbarStyle = useOptionalSettings()?.seekbarStyle ?? "visualizer";
  const safeVolume = clamp(Number.isFinite(volume) ? volume : 0);
  const resolvedVariant = resolveVolumeBarVariant(variant, inheritedSeekbarStyle);
  const useVisualizerVariant = resolvedVariant === "visualizer";
  const useCapsuleVariant = resolvedVariant === "capsule";
  const useMaterialVariant = resolvedVariant === "material";

  const handleInteraction = useCallback((clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = clamp((clientX - rect.left) / rect.width);
    onChange(pct);
  }, [onChange]);

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    handleInteraction(e.clientX);
  }, [handleInteraction]);

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    handleInteraction(e.clientX);
  }, [handleInteraction]);

  const stopDragging = useCallback(() => {
    draggingRef.current = false;
    setDragging(false);
  }, []);

  useEffect(() => {
    if (!dragging) return;

    const handleGlobalPointerEnd = () => {
      stopDragging();
    };

    window.addEventListener("pointerup", handleGlobalPointerEnd);
    window.addEventListener("pointercancel", handleGlobalPointerEnd);
    window.addEventListener("blur", handleGlobalPointerEnd);

    return () => {
      window.removeEventListener("pointerup", handleGlobalPointerEnd);
      window.removeEventListener("pointercancel", handleGlobalPointerEnd);
      window.removeEventListener("blur", handleGlobalPointerEnd);
    };
  }, [dragging, stopDragging]);

  useEffect(() => {
    if (!useMaterialVariant) return;

    const element = materialTrackRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;

    const updateWidth = () => {
      const nextWidth = element.getBoundingClientRect().width;
      if (nextWidth > 0) {
        setMaterialTrackWidth(nextWidth);
      }
    };

    updateWidth();

    const observer = new ResizeObserver(() => {
      updateWidth();
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [useMaterialVariant]);

  const handleKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    let nextValue: number | null = null;

    switch (event.key) {
      case "ArrowLeft":
      case "ArrowDown":
        nextValue = safeVolume - KEYBOARD_STEP;
        break;
      case "ArrowRight":
      case "ArrowUp":
        nextValue = safeVolume + KEYBOARD_STEP;
        break;
      case "PageDown":
        nextValue = safeVolume - PAGE_STEP;
        break;
      case "PageUp":
        nextValue = safeVolume + PAGE_STEP;
        break;
      case "Home":
        nextValue = 0;
        break;
      case "End":
        nextValue = 1;
        break;
      default:
        break;
    }

    if (nextValue === null) return;

    event.preventDefault();
    onChange(clamp(nextValue));
  }, [onChange, safeVolume]);

  const materialTrackGeometry = useMemo(() => {
    const safeTrackWidth = Math.max(materialTrackWidth, MATERIAL_TRACK_PADDING_X * 2);
    const trackStartX = MATERIAL_TRACK_PADDING_X;
    const trackEndX = safeTrackWidth - MATERIAL_TRACK_PADDING_X;
    const thumbX = trackStartX + ((trackEndX - trackStartX) * safeVolume);
    const phaseOffset = dragging ? safeVolume * 10 : safeVolume * 6;
    const { path: activePath, endY: thumbY } = buildMaterialWavePath(
      trackStartX,
      thumbX,
      MATERIAL_TRACK_CENTER_Y,
      MATERIAL_TRACK_AMPLITUDE,
      phaseOffset,
    );

    return {
      activePath,
      baseTrackStartX: Math.min(thumbX + 7, trackEndX),
      thumbX,
      thumbY,
      trackEndX,
      trackWidth: safeTrackWidth,
    };
  }, [dragging, materialTrackWidth, safeVolume]);

  return (
    <motion.div
      ref={containerRef}
      className={`relative cursor-pointer ${useVisualizerVariant ? "flex h-5 items-end gap-[2px]" : "flex h-5 items-center"} ${className}`}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(safeVolume * 100)}
      aria-valuetext={ariaValueText?.(safeVolume) ?? `${Math.round(safeVolume * 100)}%`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      onKeyDown={handleKeyDown}
      onPointerLeave={() => {
        if (!draggingRef.current) {
          setHovered(false);
        }
      }}
      onPointerEnter={() => setHovered(true)}
      style={{ touchAction: "none" }}
      animate={motionEnabled ? { scaleY: dragging ? 1.08 : hovered ? 1.03 : 1 } : undefined}
      transition={MOTION_SPRING.control}
    >
      {useVisualizerVariant ? Array.from({ length: BAR_COUNT }).map((_, i) => {
        const barPosition = (i + 0.5) / BAR_COUNT;
        const isActive = barPosition <= safeVolume;
        const wave = Math.sin((i / (BAR_COUNT - 1)) * Math.PI);
        let heightPct = isActive
          ? Math.max(0.3, 0.3 + (wave * 0.26) + ((i / (BAR_COUNT - 1)) * 0.26))
          : hovered ? 0.2 : 0.15;

        if (isActive && (hovered || dragging)) {
          heightPct = Math.min(0.98, heightPct + 0.07);
        }

        return (
          <motion.div
            key={i}
            className={`volume-bar-segment flex-1 rounded-full origin-bottom ${isActive ? "volume-bar-segment-active" : "volume-bar-segment-inactive"}`}
            animate={{
              scaleY: heightPct,
              opacity: isActive ? 1 : 0.6,
            }}
            transition={{
              scaleY: MOTION_SPRING.control,
              opacity: { duration: motionEnabled ? 0.18 : 0 },
            }}
            style={{
              height: "100%",
              backgroundColor: isActive
                ? "var(--volume-active-color, hsl(var(--player-waveform)))"
                : "var(--volume-inactive-color, hsl(var(--muted-foreground) / 0.3))",
            }}
          />
        );
      }) : null}
      {useCapsuleVariant ? (
        <div className="pointer-events-none w-full rounded-full border border-white/8 bg-white/[0.08] px-[3px] py-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
          <div className="relative h-[0.7rem] w-full overflow-hidden rounded-full bg-black/28">
            <div
              className="absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${safeVolume * 100}%`,
                backgroundColor: "var(--volume-active-color, hsl(var(--player-waveform)))",
                boxShadow: "0 0 14px hsl(var(--player-waveform) / 0.18)",
              }}
            />
            <div className="absolute inset-0 rounded-full bg-white/5" />
          </div>
        </div>
      ) : null}
      {useMaterialVariant ? (
        <div ref={materialTrackRef} className="pointer-events-none flex h-full w-full items-center px-1">
          <svg
            aria-hidden="true"
            className="h-full w-full overflow-visible"
            viewBox={`0 0 ${Math.max(materialTrackGeometry.trackWidth, 1)} ${MATERIAL_TRACK_HEIGHT}`}
          >
            <path
              d={`M ${materialTrackGeometry.baseTrackStartX} ${MATERIAL_TRACK_CENTER_Y} L ${materialTrackGeometry.trackEndX} ${MATERIAL_TRACK_CENTER_Y}`}
              fill="none"
              stroke="var(--volume-inactive-color, hsl(var(--muted-foreground) / 0.3))"
              strokeLinecap="round"
              strokeWidth="3"
            />
            <path
              d={materialTrackGeometry.activePath}
              fill="none"
              stroke="var(--volume-active-color, hsl(var(--player-waveform)))"
              strokeOpacity="0.18"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="6"
            />
            <path
              d={materialTrackGeometry.activePath}
              fill="none"
              stroke="var(--volume-active-color, hsl(var(--player-waveform)))"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="3"
            />
            <circle
              cx={materialTrackGeometry.thumbX}
              cy={materialTrackGeometry.thumbY}
              r="8"
              fill="var(--volume-active-color, hsl(var(--player-waveform)))"
              fillOpacity="0.14"
            />
            <circle
              cx={materialTrackGeometry.thumbX}
              cy={materialTrackGeometry.thumbY}
              r="6.5"
              fill="var(--volume-active-color, hsl(var(--player-waveform)))"
              stroke="rgba(255, 255, 255, 0.28)"
              strokeWidth="1"
            />
          </svg>
        </div>
      ) : null}
    </motion.div>
  );
}

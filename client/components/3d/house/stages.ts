// The eight construction stages shown by the house model. Stage n is fully built at progress n
// (progress runs 0 → STAGE_COUNT; see model.ts). Stage labels are translations (namespace "house",
// key "stages"), in the same order as this list.

export type HouseStage = {
  /** Camera framing: azimuth (rad, 0 = straight at the street facade), elevation (rad), target height (m), distance factor. */
  pose: [az: number, el: number, targetY: number, zoom: number];
};

export const HOUSE_STAGES: HouseStage[] = [
  { pose: [0.5, 0.6, 2.0, 1.05] }, // Foundation
  { pose: [0.6, 0.46, 6.0, 1] }, // Structural frame
  { pose: [0.36, 0.4, 6.5, 1] }, // Walls & envelope
  { pose: [0.55, 0.52, 7.0, 1] }, // Roof
  { pose: [0.3, 0.34, 6.0, 0.96] }, // Windows, doors & facade
  { pose: [0.42, 0.4, 6.5, 1] }, // Completed
];

export const STAGE_COUNT = HOUSE_STAGES.length;

/** The stage being worked on at build progress p (1-based; p = 0 is the start of stage 1). */
export const stageAt = (p: number) => Math.min(STAGE_COUNT, Math.max(1, Math.ceil(p - 1e-4)));

/** Seconds the automatic build spends on one stage (it eases through each stage boundary). */
export const STAGE_SECONDS = 2.3;

/**
 * Build progress shared by the viewer UI and the 3D scene. A plain mutable object rather than React
 * state: the scene advances it every frame, and the UI writes it directly when the visitor seeks,
 * so no React render happens per frame.
 */
export type BuildState = {
  /** Current progress, 0 (empty plot) → STAGE_COUNT (finished house). */
  p: number;
  /** Advancing on its own (the automatic build). */
  playing: boolean;
  /** Animated seek in progress toward this value, if any (stage navigation). */
  target: number | null;
  /** Requests a frame; set by the scene while it is mounted. */
  invalidate: () => void;
};

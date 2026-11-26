// The six construction stages shown by the house model. Stage n is fully built at progress n.
// Stage labels are translations (namespace "house", key "stages"), in the same order as this list.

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

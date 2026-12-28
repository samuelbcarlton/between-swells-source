export const spots = [
  { id: "washout", name: "Folly Beach Washout" },
  { id: "folly-pier", name: "Folly Beach Pier" },
  { id: "56th", name: "Isle of Palms 56th Street" },
  { id: "iop-pier", name: "IOP Pier/Windjammer" },
] as const;

export type SurfSpot = (typeof spots)[number];
export type SpotId = SurfSpot["id"];

export const tideStages = ["Rising", "Falling", "High", "Low"] as const;
export type TideStage = (typeof tideStages)[number];

type SpotRules = {
  preferredBreakingFt: readonly [min: number, max: number];
  preferredPeriodSeconds: readonly [min: number, max: number];
  swellFromDeg: number;
  offshoreWindFromDeg: number;
  preferredTides: readonly TideStage[];
};

// Provisional examples only. See docs/forecast-sources.md for validation needs.
export const provisionalRules: Record<SpotId, SpotRules> = {
  washout: {
    preferredBreakingFt: [3, 5], preferredPeriodSeconds: [10, 14],
    swellFromDeg: 135, offshoreWindFromDeg: 315, preferredTides: ["Rising"],
  },
  "folly-pier": {
    preferredBreakingFt: [2, 4], preferredPeriodSeconds: [9, 13],
    swellFromDeg: 135, offshoreWindFromDeg: 315, preferredTides: ["Rising", "Falling"],
  },
  "56th": {
    preferredBreakingFt: [2, 4], preferredPeriodSeconds: [9, 14],
    swellFromDeg: 112.5, offshoreWindFromDeg: 315, preferredTides: ["Rising"],
  },
  "iop-pier": {
    preferredBreakingFt: [1, 3], preferredPeriodSeconds: [8, 12],
    swellFromDeg: 112.5, offshoreWindFromDeg: 315, preferredTides: ["Falling"],
  },
};

// 3A /points lookups and offshore sampling points. Recheck grids if anchors move.
type Point = readonly [latitude: number, longitude: number];
type Location = {
  beach: Point;
  offshore: Point;
  grid: string;
  station: string;
  proxy: "river" | "ocean";
};

export const locations = {
  washout: {
    beach: [32.6737, -79.9002], offshore: [32.6337, -79.8702],
    grid: "CHS/89,72", station: "8666467", proxy: "river",
  },
  "folly-pier": {
    beach: [32.6552, -79.9398], offshore: [32.6152, -79.9098],
    grid: "CHS/87,71", station: "8666652", proxy: "river",
  },
  "56th": {
    beach: [32.8027, -79.7412], offshore: [32.7627, -79.7112],
    grid: "CHS/94,78", station: "8665494", proxy: "ocean",
  },
  "iop-pier": {
    beach: [32.7833, -79.7850], offshore: [32.7433, -79.7550],
    grid: "CHS/92,77", station: "8665494", proxy: "ocean",
  },
} as const satisfies Record<SpotId, Location>;

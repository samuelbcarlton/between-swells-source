import { spots, tideStages, type SpotId, type TideStage } from "./spots.ts";

export const charlestonZone = "America/New_York";
export const charlestonDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: charlestonZone, year: "numeric", month: "2-digit", day: "2-digit",
});
export const charlestonDate = new Intl.DateTimeFormat("en-US", {
  weekday: "short", month: "short", day: "numeric", timeZone: charlestonZone,
});
export const charlestonTime = new Intl.DateTimeFormat("en-US", {
  hour: "numeric", minute: "2-digit", timeZone: charlestonZone,
});

const compass = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
export type Compass = (typeof compass)[number];

export function compassToDegrees(direction: Compass) {
  const index = compass.indexOf(direction);
  if (index < 0) throw new RangeError("Unknown compass direction");
  return index * 45;
}

function isBearing(value: number) {
  return Number.isFinite(value) && value >= 0 && value < 360;
}

export function compassLabel(degrees: number): Compass {
  if (!isBearing(degrees)) throw new RangeError("Expected degrees in [0, 360)");
  return compass[Math.round(degrees / 45) % compass.length];
}

// Null means unknown. Bearings are clockwise from true north toward the source.
export type Observations = {
  breakingWaveFt: readonly [min: number, max: number] | null;
  offshoreSignificantWaveFt: number | null;
  offshoreSwellFt: number | null;
  swellFromDeg: number | null;
  swellPeriodSeconds: number | null;
  windMph: number | null;
  windFromDeg: number | null;
  tide: TideStage | null;
};

// Half-open interval [startISO, endISO) in canonical UTC (Date.toISOString).
export type ForecastInterval = Observations & {
  spotId: SpotId;
  source: "simulated";
  startISO: string;
  endISO: string;
};

function validInstant(iso: string) {
  return Number.isFinite(Date.parse(iso)) && new Date(iso).toISOString() === iso;
}

// Invalid values are reported separately from explicit gaps. Eligibility belongs to 2B.
export function validateInterval(row: ForecastInterval) {
  const invalid: (keyof ForecastInterval)[] = [];
  const missing: (keyof Observations)[] = [];
  if (!spots.some((spot) => spot.id === row.spotId)) invalid.push("spotId");
  if (row.source !== "simulated") invalid.push("source");
  if (!validInstant(row.startISO)) invalid.push("startISO");
  if (!validInstant(row.endISO) || Date.parse(row.endISO) <= Date.parse(row.startISO)) {
    invalid.push("endISO");
  }

  const nonnegative = (value: number) => Number.isFinite(value) && value >= 0;
  function check<K extends keyof Observations>(
    field: K, valid: (value: NonNullable<Observations[K]>) => boolean,
  ) {
    const value = row[field];
    if (value === null) missing.push(field);
    else if (value === undefined || !valid(value)) invalid.push(field);
  }

  check("breakingWaveFt", (range) => Array.isArray(range) && range.length === 2 &&
    nonnegative(range[0]) && nonnegative(range[1]) && range[0] <= range[1]);
  check("offshoreSignificantWaveFt", nonnegative);
  check("offshoreSwellFt", nonnegative);
  check("swellFromDeg", isBearing);
  check("swellPeriodSeconds", (seconds) => Number.isFinite(seconds) && seconds > 0);
  check("windMph", nonnegative);
  check("windFromDeg", isBearing);
  check("tide", (stage) => tideStages.includes(stage));
  return { invalid, missing };
}

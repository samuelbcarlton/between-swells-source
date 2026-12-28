import { compassToDegrees, type Compass, type ForecastInterval } from "./forecast.ts";
import { spots, type SpotId, type TideStage } from "./spots.ts";

type Baseline = [minFt: number, swell: Compass, periodSeconds: number, windMph: number, wind: Compass];
type Phase = {
  hour: number;
  waveChangeFt: number;
  windChangeMph: number;
  wind?: Compass;
  tide: TideStage;
};

type Scenario = {
  start: string;
  baseline: Record<SpotId, Baseline>;
  phases: Phase[];
};

// Fixed September dates in Charleston daylight time. Changes are relative to
// each break's baseline, with one-foot-wide simulated breaking ranges.
const scenarios: Scenario[] = [
  {
    start: "2026-09-18T06:00:00-04:00",
    baseline: {
      washout: [3, "SE", 11, 5, "NW"],
      "folly-pier": [2, "SE", 10, 6, "NW"],
      "56th": [2, "E", 9, 7, "N"],
      "iop-pier": [1, "E", 9, 6, "N"],
    },
    phases: [
      { hour: 6, waveChangeFt: -1, windChangeMph: -2, tide: "Low" },
      { hour: 7, waveChangeFt: 0, windChangeMph: 0, tide: "Rising" },
      { hour: 10, waveChangeFt: 0, windChangeMph: 4, wind: "NE", tide: "Rising" },
      { hour: 12, waveChangeFt: 0, windChangeMph: 7, wind: "E", tide: "High" },
      { hour: 13, waveChangeFt: -1, windChangeMph: 9, wind: "E", tide: "Falling" },
      { hour: 18, waveChangeFt: -1, windChangeMph: 5, wind: "S", tide: "Low" },
    ],
  },
  {
    start: "2026-09-19T06:00:00-04:00",
    baseline: {
      washout: [3, "SE", 10, 12, "E"],
      "folly-pier": [2, "SE", 9, 10, "E"],
      "56th": [2, "E", 10, 4, "NW"],
      "iop-pier": [1, "E", 9, 5, "NW"],
    },
    phases: [
      { hour: 6, waveChangeFt: -1, windChangeMph: 2, tide: "Low" },
      { hour: 8, waveChangeFt: 0, windChangeMph: 0, tide: "Rising" },
      { hour: 11, waveChangeFt: 0, windChangeMph: 4, wind: "NE", tide: "Rising" },
      { hour: 13, waveChangeFt: 1, windChangeMph: 6, wind: "E", tide: "High" },
      { hour: 14, waveChangeFt: 0, windChangeMph: 5, wind: "SE", tide: "Falling" },
      { hour: 19, waveChangeFt: -1, windChangeMph: 3, wind: "S", tide: "Low" },
    ],
  },
  {
    start: "2026-09-20T06:00:00-04:00",
    baseline: {
      washout: [2, "SE", 11, 9, "SW"],
      "folly-pier": [2, "SE", 12, 5, "W"],
      "56th": [1, "E", 9, 8, "S"],
      "iop-pier": [1, "E", 8, 7, "S"],
    },
    phases: [
      { hour: 6, waveChangeFt: -1, windChangeMph: 7, wind: "E", tide: "Falling" },
      { hour: 8, waveChangeFt: -1, windChangeMph: 8, wind: "SE", tide: "Low" },
      { hour: 9, waveChangeFt: -1, windChangeMph: 6, wind: "SE", tide: "Rising" },
      { hour: 14, waveChangeFt: 0, windChangeMph: 3, wind: "S", tide: "High" },
      { hour: 15.5, waveChangeFt: 0, windChangeMph: 0, tide: "Falling" },
      { hour: 18, waveChangeFt: -1, windChangeMph: 2, tide: "Falling" },
    ],
  },
];

const openingHour = 6;
const closingHour = 20;
const halfHourMs = 30 * 60_000;

export function simulatedForecasts(): ForecastInterval[] {
  const rows: ForecastInterval[] = [];
  for (const { start, baseline, phases } of scenarios) {
    const opening = Date.parse(start);
    for (let hour = openingHour; hour < closingHour; hour += 0.5) {
      const instant = opening + (hour - openingHour) * 2 * halfHourMs;
      const phase = phases.findLast((change) => change.hour <= hour);
      if (!phase) throw new Error("Missing opening simulation phase");

      for (const { id } of spots) {
        const [height, swell, period, speed, wind] = baseline[id];
        const min = height + phase.waveChangeFt;
        rows.push({
          source: "simulated",
          spotId: id,
          startISO: new Date(instant).toISOString(),
          endISO: new Date(instant + halfHourMs).toISOString(),
          breakingWaveFt: [min, min + 1],
          offshoreSignificantWaveFt: null,
          offshoreSwellFt: null,
          swellFromDeg: compassToDegrees(swell),
          swellPeriodSeconds: period,
          windMph: speed + phase.windChangeMph,
          windFromDeg: compassToDegrees(phase.wind ?? wind),
          tide: phase.tide,
        });
      }
    }
  }
  return rows;
}

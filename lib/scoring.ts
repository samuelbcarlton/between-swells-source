import { compassLabel, validateInterval, type ForecastInterval } from "./forecast.ts";
import { provisionalRules } from "./spots.ts";

// All suitability assumptions are provisional. See docs/scoring.md.
export const defaults = {
  weights: { wind: 30, waves: 30, period: 15, swell: 15, tide: 10 },
  minimumScore: 70,
  factorThreshold: 80,
  minimumWindAndWaveScore: 1,
  minimumMinutes: 90,
  weakestShare: 0.2,
  waveFalloffFt: 2,
  periodFalloffSeconds: 5,
  swellFalloffDeg: 120,
  lightWindMph: 3,
  offshoreLimitMph: 28,
  onshoreLimitMph: 11,
  otherTideScore: 45,
};

export type Settings = typeof defaults;
export type Factor = keyof Settings["weights"];
const factors = Object.keys(defaults.weights) as Factor[];

export function validateSettings(s: Settings) {
  const weights = factors.map((key) => s.weights[key]);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (!Number.isFinite(total) || total <= 0 || weights.some((w) => w < 0)) {
    throw new RangeError("Weights must be finite and nonnegative with a positive total");
  }
  if (![s.minimumScore, s.factorThreshold, s.minimumWindAndWaveScore, s.otherTideScore].every((n) => n >= 0 && n <= 100) ||
      !(s.weakestShare >= 0 && s.weakestShare <= 1) ||
      !Number.isSafeInteger(s.minimumMinutes) || s.minimumMinutes <= 0 ||
      ![s.waveFalloffFt, s.periodFalloffSeconds, s.swellFalloffDeg].every((n) => Number.isFinite(n) && n > 0) ||
      !(0 <= s.lightWindMph && s.lightWindMph < s.onshoreLimitMph &&
        s.onshoreLimitMph <= s.offshoreLimitMph && Number.isFinite(s.offshoreLimitMph))) {
    throw new RangeError("Invalid suitability or session thresholds");
  }
  return total;
}

export function angularDistance(a: number, b: number) {
  const delta = Math.abs(a - b);
  return Math.min(delta, 360 - delta);
}

export function falloff(distance: number, limit: number) {
  return 100 * Math.max(0, 1 - distance / limit);
}

export function rangeScore(value: number, [low, high]: readonly number[], limit: number) {
  return falloff(Math.max(0, low - value, value - high), limit);
}

export function windScore(windMph: number | null, windFromDeg: number | null, offshore: number,
  s: Pick<Settings, "lightWindMph" | "offshoreLimitMph" | "onshoreLimitMph">) {
  let wind = null;
  if (windMph === 0) wind = 100;
  else if (windMph !== null && windFromDeg !== null) {
    const angle = angularDistance(windFromDeg, offshore);
    const limit = s.offshoreLimitMph + (s.onshoreLimitMph - s.offshoreLimitMph) * angle / 180;
    wind = falloff(Math.max(0, windMph - s.lightWindMph), limit - s.lightWindMph);
  }
  return wind;
}

function assessFactors(row: ForecastInterval, s: Settings) {
  const rule = provisionalRules[row.spotId];
  const { breakingWaveFt: range, windMph, windFromDeg, swellFromDeg, swellPeriodSeconds, tide } = row;
  let waves = null;
  if (range) {
    const [low, high] = range;
    const values = [low, low / 2 + high / 2, high];
    waves = values.reduce((sum, ft) =>
      sum + rangeScore(ft, rule.preferredBreakingFt, s.waveFalloffFt), 0) / 3;
  }

  const wind = windScore(windMph, windFromDeg, rule.offshoreWindFromDeg, s);

  return {
    wind, waves,
    period: swellPeriodSeconds === null ? null :
      rangeScore(swellPeriodSeconds, rule.preferredPeriodSeconds, s.periodFalloffSeconds),
    swell: swellFromDeg === null ? null :
      falloff(angularDistance(swellFromDeg, rule.swellFromDeg), s.swellFalloffDeg),
    tide: tide === null ? null : rule.preferredTides.includes(tide) ? 100 : s.otherTideScore,
  };
}

const labels = {
  wind: "wind", waves: "breaking height", period: "swell period",
  swell: "swell direction", tide: "tide",
};

function describe(row: ForecastInterval, factor: Factor) {
  switch (factor) {
    case "waves": return `${row.breakingWaveFt?.join("–")} ft surf`;
    case "wind": return row.windMph === 0 ? "calm wind" :
      `${compassLabel(row.windFromDeg!)} wind at ${row.windMph} mph`;
    case "period": return `${row.swellPeriodSeconds} s period`;
    case "swell": return `${compassLabel(row.swellFromDeg!)} swell`;
    case "tide": return `${row.tide?.toLowerCase()} tide`;
  }
}

type Evidence = {
  factor: Factor | "magnitude";
  score: number | null;
  weight: number;
  points: number | null;
  observation: string;
};

export function scoreInterval(row: ForecastInterval, settings = defaults) {
  const total = validateSettings(settings);
  const { invalid, missing } = validateInterval(row);
  if (invalid.length) {
    return { row, invalid, missing, favorable: false, conditionScore: null, factors: [],
      explanation: `Invalid forecast fields: ${invalid.join(", ")}.` };
  }
  const scores = assessFactors(row, settings);
  const breakdown = factors.map((factor) => {
    const score = scores[factor];
    const weight = settings.weights[factor] / total;
    return {
      factor, score, weight,
      points: score === null ? null : score * weight,
      observation: score === null ? labels[factor] : describe(row, factor),
    };
  });
  const unknown = breakdown.filter((f) => f.score === null);
  const conditionScore = unknown.length ? null :
    Math.min(100, breakdown.reduce((sum, f) => sum + (f.points ?? 0), 0));
  const flat = row.breakingWaveFt?.[1] === 0;
  const blocked = breakdown.find((f) => (f.factor === "waves" || f.factor === "wind") &&
    f.score !== null && f.score < settings.minimumWindAndWaveScore);
  const favorable = conditionScore !== null && conditionScore >= settings.minimumScore &&
    !flat && !blocked;
  let explanation = explain(breakdown, settings.factorThreshold);
  if (unknown.length) {
    explanation = `Missing ${unknown.map((f) => f.observation).join(", ")}. Overall score withheld.`;
  } else if (flat) {
    explanation = "Flat surf. No session available.";
  } else if (blocked) {
    explanation = `Below minimum ${labels[blocked.factor]} suitability: ${blocked.observation}.`;
  }
  return { row, invalid, missing, conditionScore, favorable, factors: breakdown, explanation };
}

export type Assessment = ReturnType<typeof scoreInterval>;

// Each entry represents an observed value. Use the weakest example per factor
// across a session so that a brief deterioration remains visible.
export function explain(entries: Evidence[], threshold: number) {
  const weakest = new Map<Evidence["factor"], Evidence & { score: number; points: number }>();
  for (const entry of entries) {
    const { score, points, factor } = entry;
    if (score === null || points === null || !entry.weight) continue;
    if (score < (weakest.get(factor)?.score ?? Infinity)) {
      weakest.set(factor, { ...entry, score, points });
    }
  }
  const observations = [...weakest.values()];
  const strengths = observations.filter((f) => f.score >= threshold && f.score > 0)
    .sort((a, b) => b.points - a.points).slice(0, 2);
  const drawbacks = observations.filter((f) => f.score < threshold || f.score === 0)
    .sort((a, b) => (100 - b.score) * b.weight - (100 - a.score) * a.weight);
  return [
    strengths.length && `Favorable: ${strengths.map((f) => f.observation).join(" and ")}.`,
    drawbacks.length && `Limiting: ${drawbacks[0].observation}.`,
  ].filter(Boolean).join(" ");
}

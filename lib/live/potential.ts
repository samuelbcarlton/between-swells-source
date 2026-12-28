import { inDaylight, type Availability } from "../availability.ts";
import { charlestonDay, compassLabel } from "../forecast.ts";
import { rank } from "../recommendations.ts";
import { angularDistance, defaults, explain, falloff, rangeScore, windScore } from "../scoring.ts";
import { provisionalRules, spots } from "../spots.ts";
import type { LiveInterval, loadForecast } from "./pipeline.ts";

export type Snapshot = Awaited<ReturnType<typeof loadForecast>>;
type Sources = Pick<Snapshot["spots"][number], "marine" | "wind">;

// Provisional offshore signal only. No breaking-height conversion or tide adjustment.
export const potential = {
  method: "offshore-potential-v1",
  weights: { wind: 35, magnitude: 25, period: 20, swell: 20 },
  minimumHours: 2, minimumWindScore: 20, minimumSwellFt: 1, fullSwellFt: 3,
  excellent: 85, good: 70, fair: 55,
  weakestShare: defaults.weakestShare, factorThreshold: defaults.factorThreshold,
  lightWindMph: defaults.lightWindMph, offshoreLimitMph: defaults.offshoreLimitMph,
  onshoreLimitMph: defaults.onshoreLimitMph, periodFalloffSeconds: defaults.periodFalloffSeconds,
  swellFalloffDeg: defaults.swellFalloffDeg,
} as const;

export function magnitude(ft: number) {
  return 100 * Math.min(1, Math.max(0, ft / potential.fullSwellFt));
}

function category(score: number) {
  if (score >= potential.excellent) return "Excellent";
  if (score >= potential.good) return "Good";
  return score >= potential.fair ? "Fair" : "Poor";
}

const hour = 3600000;
const bearing = (n: number | null) => n !== null && n >= 0 && n < 360;

export function assessPotential(row: LiveInterval, sources: Sources) {
  const { offshoreSwellFt: ft, swellPeriodSeconds: period, swellFromDeg: from, windMph, windFromDeg } = row;
  const p = potential;
  const rule = provisionalRules[row.spotId];
  const problem = sources.marine.status !== "fresh" ? "Marine data " + sources.marine.status :
    sources.wind.status !== "fresh" ? "Wind data " + sources.wind.status :
    "Missing or invalid primary swell or wind";
  if (sources.marine.status !== "fresh" || sources.wind.status !== "fresh" ||
    row.source !== "live" || Date.parse(row.endISO) - Date.parse(row.startISO) !== hour ||
    ft === null || !Number.isFinite(ft) || ft < 0 || period === null || !Number.isFinite(period) ||
    period <= 0 || from === null || !bearing(from) || windMph === null || !Number.isFinite(windMph) ||
    windMph < 0 || (windMph !== 0 && !bearing(windFromDeg))) {
    return { row, conditionScore: null, label: "Insufficient data", explanation: problem, favorable: false } as const;
  }
  const scores = {
    wind: windScore(windMph, windFromDeg, rule.offshoreWindFromDeg, p)!,
    magnitude: magnitude(ft),
    period: rangeScore(period, rule.preferredPeriodSeconds, p.periodFalloffSeconds),
    swell: falloff(angularDistance(from, rule.swellFromDeg), p.swellFalloffDeg),
  };
  const observations = {
    wind: windMph === 0 ? "calm wind" : compassLabel(windFromDeg!) + " wind at " + Math.round(windMph) + " mph",
    magnitude: ft.toFixed(1) + " ft offshore swell",
    period: period.toFixed(1) + " s period",
    swell: compassLabel(from) + " swell",
  };
  const factors = (Object.keys(scores) as (keyof typeof scores)[]).map((factor) => {
    const weight = p.weights[factor] / 100;
    return { factor, score: scores[factor], weight, points: scores[factor] * weight, observation: observations[factor] };
  });
  const conditionScore = Math.min(100, factors.reduce((sum, f) => sum + f.points, 0));
  const blocked = ft < p.minimumSwellFt ? "Primary swell below " + p.minimumSwellFt + " ft" :
    scores.wind < p.minimumWindScore ? "Wind below minimum suitability" : null;
  return {
    row, conditionScore, factors, label: blocked ? "Poor" : category(conditionScore),
    explanation: blocked ?? explain(factors, p.factorThreshold),
    favorable: !blocked && conditionScore >= p.good,
  };
}

type Hour = ReturnType<typeof assessPotential> & { available: boolean };
type Rated = Extract<Hour, { conditionScore: number }>;

function session(run: Rated[], index: number, durationHours: number) {
  const p = potential;
  const slice = run.slice(index, index + durationHours);
  const first = slice[0].row;
  const mean = (fn: (item: Rated) => number) => slice.reduce((sum, item) => sum + fn(item), 0) / slice.length;
  const averageScore = mean((a) => a.conditionScore);
  const minimumScore = Math.min(...slice.map((a) => a.conditionScore));
  const conditionScore = averageScore + p.weakestShare * (minimumScore - averageScore);
  return {
    spotId: first.spotId, startISO: first.startISO, endISO: slice.at(-1)!.row.endISO,
    windowStartISO: run[0].row.startISO, windowEndISO: run.at(-1)!.row.endISO,
    durationMinutes: slice.length * 60, weakestShare: p.weakestShare,
    averageScore, minimumScore, conditionScore, label: category(conditionScore),
    explanation: explain(slice.flatMap((a) => a.factors), p.factorThreshold),
    factors: slice[0].factors.map(({ factor, weight }, i) => ({
      factor, weight, score: mean((a) => a.factors[i].score), points: mean((a) => a.factors[i].points),
    })),
    first, intervals: slice.map((a) => a.row),
  };
}

// Pipeline rows are hourly. Only fully available hours may extend a run.
function candidates(hours: Hour[], durationHours: number) {
  const results: ReturnType<typeof session>[] = [];
  let run: Rated[] = [];
  function finish() {
    for (let i = 0; i + durationHours <= run.length; i++) results.push(session(run, i, durationHours));
    run = [];
  }
  const ordered = hours.slice().sort((a, b) => a.row.startISO.localeCompare(b.row.startISO));
  for (const [i, a] of ordered.entries()) {
    const previous = ordered[i - 1]?.row;
    const next = ordered[i + 1]?.row;
    const conflict = previous?.endISO > a.row.startISO || next?.startISO < a.row.endISO;
    const eligible = a.available && a.favorable && !conflict;
    if (previous?.endISO !== a.row.startISO || !eligible) finish();
    if (eligible && a.conditionScore !== null) run.push(a);
  }
  finish();
  return results;
}

const dayOf = (iso: string) => charlestonDay.format(Date.parse(iso));

export function liveDashboard(snapshot: Snapshot, available: Availability = inDaylight, durationHours: number = potential.minimumHours) {
  if (!Number.isSafeInteger(durationHours) || durationHours < 1) throw new RangeError("Live sessions require whole hours");
  const series = snapshot.spots.map(({ intervals, ...source }) => {
    const hours = intervals.map((row) => ({ ...assessPotential(row, source), daylight: inDaylight(row), available: available(row) }));
    const sessions = candidates(hours, durationHours);
    const overall = available === inDaylight ? sessions :
      candidates(hours.map((a) => ({ ...a, available: a.daylight })), durationHours);
    return { source, hours, sessions, overall };
  });
  const ranked = series.flatMap((s) => s.sessions).sort(rank);
  const overall = series.flatMap((s) => s.overall).sort(rank);
  const times = [...new Set(series.flatMap((s) => s.hours.map((a) => a.row.startISO)))].sort();
  const days = [...new Set(times.map(dayOf))].map((key) => {
    const starts = times.filter((t) => dayOf(t) === key);
    const sessions = ranked.filter((s) => dayOf(s.startISO) === key);
    const featured = sessions[0] ?? null;
    const unrestricted = overall.find((s) => dayOf(s.startISO) === key);
    const comparisons = series.map(({ source, hours }) => {
      const spot = spots.find((s) => s.id === source.spotId)!;
      const best = sessions.find((s) => s.spotId === spot.id) ?? null;
      const observations = hours.filter((a) => dayOf(a.row.startISO) === key);
      const incomplete = observations.length < starts.length || observations.some((a) => a.conditionScore === null);
      const shared = series.filter((s) => source.marine.grid && s.source.spotId !== spot.id &&
        String(s.source.marine.grid) === String(source.marine.grid)).map((s) => s.source.spotId);
      return {
        spot, best, incomplete, shared,
        scheduleMiss: !best && overall.some((s) => s.spotId === spot.id && dayOf(s.startISO) === key),
        hours: observations.map(({ row, label, explanation, available, daylight, conditionScore }) =>
          ({ row, label, explanation, available, daylight, conditionScore })),
      };
    }).sort((a, b) => a.best && b.best ? rank(a.best, b.best) : Number(!!b.best) - Number(!!a.best));
    const incomplete = comparisons.some((c) => c.incomplete);
    return { key, starts, featured, comparisons, incomplete, overall: unrestricted, scheduleMiss: !featured && !!unrestricted };
  });
  return {
    method: potential.method, asOfISO: snapshot.asOfISO, reviewISO: snapshot.reviewISO,
    sources: series.map((s) => s.source),
    durationMinutes: durationHours * 60, days, bestDay: ranked.length ? dayOf(ranked[0].startISO) : null,
  };
}

export type LiveDashboardData = ReturnType<typeof liveDashboard>;
export type LiveSession = ReturnType<typeof session>;

import assert from "node:assert/strict";
import test from "node:test";
import type { ForecastInterval } from "../lib/forecast.ts";
import { recommend } from "../lib/recommendations.ts";
import { angularDistance, defaults, scoreInterval, type Factor } from "../lib/scoring.ts";
import { simulatedForecasts } from "../lib/simulated.ts";

const base = Date.parse("2026-09-18T12:00:00Z");
const iso = (offset: number) => new Date(base + offset * 60_000).toISOString();
function row(start = 0, end = 90, changes: Partial<ForecastInterval> = {}): ForecastInterval {
  return {
    source: "simulated", spotId: "washout", startISO: iso(start), endISO: iso(end),
    breakingWaveFt: [3, 4], offshoreSwellFt: null, offshoreSignificantWaveFt: null,
    swellFromDeg: 135, swellPeriodSeconds: 11, windMph: 3, windFromDeg: 315,
    tide: "Rising", ...changes,
  };
}

function factor(key: Factor, changes: Partial<ForecastInterval>) {
  return scoreInterval(row(0, 90, changes)).factors.find((f) => f.factor === key)?.score;
}

test("wind rewards offshore orientation and attenuates even strong offshore wind", () => {
  assert.equal(factor("wind", { windMph: 8 }), 80);
  assert.equal(factor("wind", { windMph: 8, windFromDeg: 135 }), 37.5);
  assert.equal(factor("wind", { windMph: 28 }), 0);
  assert.equal(factor("wind", { windMph: 0, windFromDeg: null }), 100);
  assert.equal(factor("wind", { windMph: 1, windFromDeg: null }), null);
});

test("circular distance and spot-specific swell exposure, period, tide and range", () => {
  assert.equal(angularDistance(350, 10), 20);
  assert.equal(angularDistance(10, 350), 20);
  assert.equal(factor("wind", { windFromDeg: 0, windMph: 8 }),
    factor("wind", { windFromDeg: 270, windMph: 8 }));
  assert.equal(factor("swell", {}), 100);
  assert.equal(factor("swell", { swellFromDeg: 315 }), 0);
  assert.equal(factor("swell", { spotId: "56th" }), 81.25);
  assert.equal(factor("period", { swellPeriodSeconds: 5 }), 0);
  assert.equal(factor("period", { swellPeriodSeconds: 14 }), 100);
  assert.equal(factor("period", { swellPeriodSeconds: 19 }), 0);
  assert.equal(factor("waves", { breakingWaveFt: [1, 7] }), 100 / 3);
  assert.equal(factor("tide", { tide: "Falling" }), 45);
  assert.equal(factor("tide", { tide: "Falling", spotId: "folly-pier" }), 100);
});

test("normalize weights without mutating defaults or redistributing missing factors", () => {
  const weights = { wind: 3, waves: 3, period: 0, swell: 0, tide: 0 };
  const sample = row(0, 90, { windMph: 8 });
  assert.equal(scoreInterval(sample, { ...defaults, weights }).conditionScore, 90);
  assert.equal(scoreInterval(sample).conditionScore, 94);
  assert.equal(scoreInterval({ ...sample, tide: null }, { ...defaults, weights }).conditionScore, null);
  for (const wind of [-1, NaN, Infinity]) {
    assert.throws(() => scoreInterval(sample, { ...defaults, weights: { ...weights, wind } }), RangeError);
  }
  assert.throws(() => recommend([], { ...defaults, weights: { ...weights, wind: 0, waves: 0 } }), RangeError);
  for (const bad of [{ minimumScore: 101 }, { minimumMinutes: 0 }, { weakestShare: -1 },
    { onshoreLimitMph: 3 }, { swellFalloffDeg: 0 }]) {
    assert.throws(() => recommend([], { ...defaults, ...bad }), RangeError);
  }
});

test("offshore data never replaces missing breaking height, other evidence survives", () => {
  const sample = row(0, 90, { breakingWaveFt: null, offshoreSwellFt: 3, offshoreSignificantWaveFt: 4 });
  const result = recommend([sample]);
  assert.equal(result.status, "insufficient-data");
  const [assessment] = result.assessments;
  assert.equal(assessment.conditionScore, null);
  assert.equal(assessment.factors.find((f) => f.factor === "wind")?.score, 100);
  assert.match(assessment.explanation, /Missing breaking height/);
  assert.equal(result.sessions.length, 0);
});

test("unfavorable conditions, missing observations and invalid data are distinct", () => {
  assert.equal(recommend([]).status, "insufficient-data");
  for (const change of [{ windMph: NaN }, { swellPeriodSeconds: -1 }, { startISO: "bad" }]) {
    const r = recommend([row(0, 90, change)]);
    assert.equal(r.status, "insufficient-data");
    assert.match(r.assessments[0].explanation, /Invalid/);
  }
  for (const change of [{ windMph: 11, windFromDeg: 135 }, { breakingWaveFt: [0, 0] as const }]) {
    const r = recommend([row(0, 90, change)]);
    assert.equal(r.assessments[0].conditionScore, 70);
    assert.equal(r.status, "no-favorable-window");
    assert.equal(r.sessions.length, 0);
  }
  const partial = recommend([row(), row(0, 90, { spotId: "56th", tide: null })]);
  assert.equal(partial.incomplete, true);
  assert.equal(partial.sessions.length, 1);
  assert.deepEqual(partial.absentSpots.map((spot) => spot.id), ["folly-pier", "iop-pier"]);
});

test("exact elapsed time and unrounded score thresholds are inclusive", () => {
  assert.equal(recommend([row(0, 89)]).sessions.length, 0);
  assert.equal(recommend([row(0, 89)], { ...defaults, minimumMinutes: 89 }).sessions.length, 1);
  const rows = [row(0, 90, { windMph: 8 })];
  assert.equal(recommend(rows, { ...defaults, minimumScore: 94 }).sessions.length, 1);
  assert.equal(recommend(rows, { ...defaults, minimumScore: 94.01 }).sessions.length, 0);
});

test("unequal intervals give time-weighted quality, minimum, and consistency", () => {
  const [s] = recommend([row(0, 30), row(30, 90, { windMph: 13 })]).sessions;
  assert.equal(s.averageScore, 92);
  assert.equal(s.minimumScore, 88);
  assert.equal(s.consistency, 88);
  assert.equal(s.conditionScore, 91.2);
  assert.match(s.explanation, /Limiting: NW wind at 13 mph/);
  assert.match(s.explanation, /3–4 ft surf/);
});

test("best session can start inside an interval and end at a change in conditions", () => {
  const [s] = recommend([row(0, 60, { windMph: 8 }), row(60, 105), row(105, 140, { windMph: 13 })]).sessions;
  assert.equal(s.startISO, iso(15));
  assert.equal(s.endISO, iso(105));
  assert.equal(s.averageScore, 97);
  assert.equal(s.durationMinutes, 90);
  assert.equal(s.windowStartISO, iso(0));
  assert.equal(s.windowEndISO, iso(140));
  assert.equal(s.intervals.length, 2);
  assert.doesNotMatch(s.explanation, /13 mph/);
});

test("gaps, rejected observations, duplicates and overlaps break runs", () => {
  for (const middle of [[], [row(45, 60, { windMph: null })], [row(45, 60, { tide: null })],
    [row(45, 60, { windMph: -1 })], [row(45, 60, { windMph: 30 })]]) {
    assert.equal(recommend([row(0, 45), ...middle, row(60, 105)]).sessions.length, 0);
  }
  for (const conflict of [row(), row(20, 30), row(80, 180)]) {
    const r = recommend([row(), conflict, row(180, 270)]);
    assert.equal(r.overlaps.length, 2);
    assert.equal(r.sessions.length, 1);
    assert.equal(r.sessions[0].startISO, iso(180));
  }
});

test("rank by quality, then weakest interval, earliest start and stable spot ID", () => {
  const rows = [row(0, 90, { spotId: "folly-pier" }), row(), row(100, 190),
    row(300, 390, { windMph: 8 }), row(200, 245), row(245, 290, { windMph: 13 })];
  const settings = { ...defaults, weakestShare: 0 };
  const sessions = recommend(rows, settings).sessions;
  assert.deepEqual(sessions, recommend([...rows].reverse(), settings).sessions);
  assert.deepEqual(sessions.map((s) => s.spotId), ["folly-pier", "washout", "washout", "washout", "washout"]);
  assert.deepEqual(sessions.map((s) => s.startISO), [0, 0, 100, 300, 200].map(iso));
  assert.equal(sessions[3].averageScore, sessions[4].averageScore);
});

test("sessions group by Charleston day and measure elapsed time over DST", () => {
  for (const startISO of ["2026-03-08T06:30:00.000Z", "2026-11-01T05:30:00.000Z"]) {
    const endISO = new Date(Date.parse(startISO) + 90 * 60_000).toISOString();
    const rows = [row(0, 90, { startISO, endISO })];
    assert.equal(recommend(rows).sessions.length, 0);
    // Keep the elapsed-time regression independent of the default daylight rule.
    const [s] = recommend(rows, defaults, () => true).sessions;
    assert.equal(s.endISO, endISO);
  }
  const result = recommend([row(870, 960), row(960, 1050)], defaults, () => true);
  assert.deepEqual(result.sessions.map((s) => s.localDay), ["2026-09-18", "2026-09-19"]);
});

test("2A scenarios produce reproducible general rankings and bounded factor scores", () => {
  const rows = simulatedForecasts();
  const original = structuredClone(rows);
  const result = recommend(rows);
  assert.deepEqual(rows, original);
  assert.equal(result.incomplete, false);
  assert.equal(result.rankingMode, "general");
  assert.equal(result.assessments.length, 336);
  assert.deepEqual(result.sessions, recommend(rows.reverse()).sessions);
  for (const a of result.assessments) {
    assert.ok(a.conditionScore !== null && a.conditionScore >= 0 && a.conditionScore <= 100);
    for (const f of a.factors) assert.ok(f.score !== null && f.score >= 0 && f.score <= 100);
  }
  assert.deepEqual(result.sessions.slice(0, 4).map((s) => [s.spotId, s.localDay]), [
    ["washout", "2026-09-18"], ["folly-pier", "2026-09-20"],
    ["folly-pier", "2026-09-18"], ["56th", "2026-09-19"],
  ]);
});

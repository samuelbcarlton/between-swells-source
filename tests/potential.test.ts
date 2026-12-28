import assert from "node:assert/strict";
import test from "node:test";
import { loadForecast, type LiveInterval } from "../lib/live/pipeline.ts";
import { assessPotential, liveDashboard, magnitude, potential } from "../lib/live/potential.ts";
import { hour } from "../lib/live/providers.ts";
import { provisionalRules } from "../lib/spots.ts";
import { scoreInterval } from "../lib/scoring.ts";
import { simulatedForecasts } from "../lib/simulated.ts";

// Start with a real 72-hour outage timeline and supply only the readings under test.
async function sample(count = 3, start = "2026-12-25T13:00Z") {
  const snapshot = await loadForecast(async () => { throw new Error("offline"); }, Date.parse(start));
  for (const source of snapshot.spots) {
    source.marine.status = source.wind.status = "fresh";
    source.intervals = source.intervals.slice(0, count).map((row) => ({
      ...row, offshoreSwellFt: 3, swellPeriodSeconds: 11,
      swellFromDeg: provisionalRules[row.spotId].swellFromDeg, windMph: 3, windFromDeg: 315,
    }));
  }
  return snapshot;
}

test("independent primary magnitude curve and hard wind/swell floors", async () => {
  assert.deepEqual([0, 1.5, 3, 8].map(magnitude), [0, 50, 100, 100]);
  const [source] = (await sample()).spots;
  const assess = (changes: Partial<LiveInterval>) => assessPotential({ ...source.intervals[0], ...changes }, source);
  assert.equal(assess({}).conditionScore, 100);
  assert.equal(assess({ offshoreSwellFt: 0.99 }).favorable, false);
  assert.equal(assess({ offshoreSwellFt: 1 }).favorable, true);
  assert.equal(assess({ windMph: 10, windFromDeg: 135 }).label, "Poor");
  assert.equal(assess({ windMph: 10, windFromDeg: 315 }).favorable, true);
  assert.equal(assess({ windMph: 0, windFromDeg: null }).conditionScore, 100);
  assert.equal(assess({ windMph: 11, windFromDeg: 135 }).favorable, false);
  assert.equal(assess({ windMph: 10, swellPeriodSeconds: 5 }).label, "Good");
  assert.equal(assess({ windMph: 12, swellPeriodSeconds: 5 }).label, "Fair");
});

test("period, local exposure, wraparound and bounded weighted contributions", async () => {
  const [washout, , iop] = (await sample()).spots;
  const score = (source: typeof washout, changes: Partial<LiveInterval>) =>
    assessPotential({ ...source.intervals[0], ...changes }, source).conditionScore!;
  assert.equal(score(washout, { swellPeriodSeconds: 5 }), 80);
  assert.equal(score(washout, { swellFromDeg: 255 }), 80);
  assert.ok(score(iop, { swellFromDeg: 112.5 }) > score(washout, { swellFromDeg: 112.5 }));
  assert.equal(score(washout, { windMph: 10, windFromDeg: 5 }), score(washout, { windMph: 10, windFromDeg: 265 }));
  for (const windMph of [0, 5, 35]) for (const offshoreSwellFt of [0, 2, 20]) {
    const value = score(washout, { windMph, offshoreSwellFt });
    assert.ok(value >= 0 && value <= 100);
  }
  assert.equal(score(washout, { tide: "Low", secondarySwellFt: 8, windWaveFt: 6 }), 100);
});

test("two consecutive hours, flexible window, deterministic ties and cross-midnight start date", async () => {
  const snapshot = await sample(3, "2026-12-26T04:00Z");
  const daylight = liveDashboard(snapshot);
  assert.equal(daylight.bestDay, null);
  assert.ok(daylight.days.every((d) => !d.featured && !d.incomplete));
  const hours = daylight.days.flatMap((d) => d.comparisons[0].hours);
  assert.equal(hours.length, 3);
  assert.ok(hours.every((h) => h.label === "Excellent" && !h.available));
  // Exercise the original overnight ranking with an explicit unrestricted calendar.
  const result = liveDashboard(snapshot, () => true);
  const s = result.days[0].featured!;
  assert.equal(result.bestDay, "2026-12-25");
  assert.equal(s.spotId, "56th");
  assert.equal(s.durationMinutes, 120);
  assert.equal(Date.parse(s.endISO) - Date.parse(s.startISO), 2 * hour);
  assert.equal(Date.parse(s.windowEndISO) - Date.parse(s.windowStartISO), 3 * hour);
  assert.deepEqual(s.factors.map((f) => f.points), [35, 25, 20, 20]);
  assert.equal(result.days[1].featured?.startISO, "2026-12-26T05:00:00.000Z");
  assert.deepEqual(liveDashboard(snapshot, () => true).days, result.days);
  assert.equal(liveDashboard(await sample(1)).bestDay, null);
});

test("gaps, overlaps and unfavorable hours interrupt a run", async () => {
  for (const change of ["gap", "duplicate", "poor"]) {
    const snapshot = await sample();
    for (const { intervals } of snapshot.spots) {
      if (change === "gap") intervals.splice(1, 1);
      if (change === "duplicate") intervals.push(intervals[1]);
      if (change === "poor") intervals[1].windMph = 35;
    }
    const result = liveDashboard(snapshot);
    assert.equal(result.bestDay, null);
    if (change === "poor") assert.equal(result.days[0].incomplete, false);
  }
});

test("invalid, missing, unknown, stale and expired essentials withhold the whole score", async () => {
  const [source] = (await sample()).spots;
  for (const key of ["windMph", "windFromDeg", "offshoreSwellFt", "swellPeriodSeconds", "swellFromDeg"]) {
    for (const value of [null, NaN, -1]) {
      assert.equal(assessPotential({ ...source.intervals[0], [key]: value }, source).conditionScore, null);
    }
  }
  for (const status of ["stale", "expired", "unknown", "unavailable"] as const) {
    for (const key of ["marine", "wind"] as const) {
      source[key].status = status;
      assert.equal(assessPotential(source.intervals[0], source).label, "Insufficient data");
      source[key].status = "fresh";
    }
  }
});

test("shared marine grid retains independent wind, partial failures and method metadata", async () => {
  const snapshot = await sample(72);
  const [a, b] = snapshot.spots;
  a.marine.grid = b.marine.grid = [32.625, -79.87499];
  a.wind.status = "expired";
  const result = liveDashboard(snapshot);
  assert.equal(result.method, potential.method);
  assert.equal(result.sources[0].wind.status, "expired");
  assert.equal(result.days.flatMap((day) => day.starts).length, 72);
  const first = result.days[0];
  assert.ok(first.incomplete && first.featured);
  assert.equal(first.comparisons.find((c) => c.spot.id === a.spotId)?.best, null);
  const other = first.comparisons.find((c) => c.spot.id === b.spotId)!;
  assert.deepEqual(other.shared, [a.spotId]);
  assert.ok(other.best);
  for (const s of snapshot.spots) s.marine.status = "unavailable";
  assert.ok(liveDashboard(snapshot).days.every((day) => day.incomplete && !day.featured));
});

test("Demo and Live scoring cannot use each other's data", async () => {
  const [source] = (await sample()).spots;
  const demo = simulatedForecasts()[0];
  assert.equal(scoreInterval(demo).row.source, "simulated");
  // @ts-expect-error The runtime check also rejects a simulated record at the live boundary.
  assert.equal(assessPotential(demo, source).conditionScore, null);
  // @ts-expect-error Live observations cannot enter the breaking-wave scorer.
  assert.equal(scoreInterval(source.intervals[0]).conditionScore, null);
});

test("winter live windows retain all 24 hours but exclude partial sunrise and sunset slots", async () => {
  const snapshot = await sample(24, "2026-12-25T05:00Z");
  const day = liveDashboard(snapshot).days[0];
  for (const { best, hours } of day.comparisons) {
    assert.equal(hours.length, 24);
    assert.ok(best);
    assert.equal(best.startISO, "2026-12-25T13:00:00.000Z");
    assert.equal(best.endISO, "2026-12-25T15:00:00.000Z");
    assert.equal(best.windowStartISO, best.startISO);
    assert.equal(best.windowEndISO, "2026-12-25T22:00:00.000Z");
    assert.ok(!hours[7].available && hours[8].available && hours[16].available && !hours[17].available);
  }
  for (const start of ["2026-12-25T12:00Z", "2026-12-25T21:00Z"]) {
    assert.equal(liveDashboard(await sample(2, start)).bestDay, null);
  }
});

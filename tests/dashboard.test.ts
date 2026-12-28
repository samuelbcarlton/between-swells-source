import assert from "node:assert/strict";
import test from "node:test";
import { dashboardDays } from "../lib/dashboard.ts";
import { charlestonTime, type ForecastInterval } from "../lib/forecast.ts";
import { recommend } from "../lib/recommendations.ts";
import { simulatedForecasts } from "../lib/simulated.ts";
import { spots } from "../lib/spots.ts";

const rows = simulatedForecasts();
const friday = rows.slice(0, 112);

test("all three day selections and twelve break comparisons follow engine rankings", () => {
  const { sessions } = recommend(rows);
  const days = dashboardDays([...rows].reverse());
  assert.deepEqual(days.map((day) => [
    day.featuredName, charlestonTime.format(new Date(day.featured!.startISO)),
    Math.round(day.featured!.conditionScore),
  ]), [
    ["Folly Beach Washout", "7:30 AM", 98],
    ["Isle of Palms 56th Street", "8:00 AM", 96],
    ["Folly Beach Pier", "3:30 PM", 97],
  ]);
  for (const day of days) {
    const ranked = sessions.filter((s) => s.localDay === day.key);
    assert.deepEqual(day.featured, ranked[0]);
    assert.equal(day.comparisons.length, 4);
    assert.equal(day.incomplete, false);
    for (const { spot, snapshot, best } of day.comparisons) {
      assert.equal(snapshot?.startISO, ranked[0].startISO);
      assert.equal(snapshot?.spotId, spot.id);
      const winner = ranked.find((s) => s.spotId === spot.id)!;
      assert.equal(best?.startISO, winner.startISO);
      assert.equal(best?.conditionScore, winner.conditionScore);
      assert.equal(best?.explanation, winner.explanation);
    }
  }
});

test("a break's best time can differ from the common snapshot", () => {
  const [day] = dashboardDays(friday.map((r) =>
    r.spotId === "folly-pier" && r.startISO < "2026-09-18T12:00:00.000Z"
      ? { ...r, windMph: 35 } : r));
  const pier = day.comparisons.find((c) => c.spot.id === "folly-pier")!;
  assert.equal(pier.snapshot?.windMph, 35);
  assert.equal(pier.snapshot?.startISO, day.featured?.startISO);
  assert.equal(pier.best?.startISO, "2026-09-18T12:00:00.000Z");
});

test("factor contributions respect clipped intervals and explain the mean before the weakest share", () => {
  const sample = friday.find((r) => r.spotId === "washout" && r.windMph === 5 && r.startISO >= "2026-09-18T11:30:00.000Z")!;
  const interval = (minute: number, end: number, windMph: number): ForecastInterval => ({
    ...sample, windMph,
    startISO: new Date(Date.parse(sample.startISO) + minute * 60_000).toISOString(),
    endISO: new Date(Date.parse(sample.startISO) + end * 60_000).toISOString(),
  });
  const [day] = dashboardDays([interval(0, 60, 8), interval(60, 120, 3)]);
  const s = day.featured!;
  assert.equal(s.factors.length, 5);
  assert.equal(s.factors.find((f) => f.factor === "wind")?.points, 28);
  assert.equal(s.factors.reduce((sum, f) => sum + f.points, 0), s.averageScore);
  assert.equal(s.averageScore, 98);
  assert.equal(s.conditionScore, 97.2);
});

test("empty, unfavorable and unknown days never manufacture picks or replace missing surf", () => {
  assert.deepEqual(dashboardDays([]), []);
  const [poor, missing, complete] = dashboardDays(rows.map((r, i) => {
    if (i < 112) return { ...r, windMph: 40 };
    if (i < 224) return { ...r, breakingWaveFt: null, offshoreSwellFt: 3 };
    return r;
  }));
  assert.equal(poor.status, "no-favorable-window");
  assert.equal(missing.status, "insufficient-data");
  assert.equal(complete.status, "recommended");
  for (const day of [poor, missing]) {
    assert.equal(day.featured, null);
    assert.ok(day.message);
    assert.ok(day.comparisons.every((c) => !c.best && c.unavailable));
  }
});

test("unobserved and overlapping breaks remain visible without misleading comparisons", () => {
  const pier = friday.find((r) => r.spotId === "folly-pier" && r.startISO === "2026-09-18T11:30:00.000Z")!;
  const [day] = dashboardDays([...friday.filter((r) => r.spotId !== "56th"), pier]);
  assert.equal(day.incomplete, true);
  assert.equal(day.comparisons.length, spots.length);
  assert.equal(day.comparisons.find((c) => c.spot.id === "56th")?.best, null);
  assert.equal(day.comparisons.find((c) => c.spot.id === "folly-pier")?.snapshot, null);
});

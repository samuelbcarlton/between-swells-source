import test from "node:test";
import assert from "node:assert/strict";
import { dashboardDays } from "../lib/dashboard.ts";
import { bearingText, timeline } from "../lib/explorer.ts";
import { liveDashboard } from "../lib/live/potential.ts";
import { loadForecast } from "../lib/live/pipeline.ts";
import { defaultPreferences } from "../lib/preferences.ts";
import { simulatedForecasts } from "../lib/simulated.ts";

const [friday] = dashboardDays(simulatedForecasts());
const readings = friday.comparisons[0].readings;

test("Explorer preserves engine scores and separates schedule, daylight and session", () => {
  const slots = timeline(readings, defaultPreferences, friday.featured);
  assert.equal(slots.length, 28);
  assert.equal(slots[0].daylight, false);
  assert.equal(slots.filter((s) => s.recommended).length, 3);
  assert.equal(slots.find((s) => s.recommended)?.startISO, friday.featured!.startISO);
  const custom = timeline(readings, {
    ...defaultPreferences, scheduled: true, weekdays: [{ start: "08:15", end: "10:00" }],
  }, null);
  assert.equal(custom.filter((s) => s.eligible).length, 3);
  assert.deepEqual(custom.map((s) => s.reading?.conditionScore), slots.map((s) => s.reading?.conditionScore));
  assert.ok(custom.every((s) => !s.recommended));
  assert.ok(timeline(friday.comparisons[1].readings, defaultPreferences, friday.featured).every((s) => !s.recommended));
});

test("missing, conflicting, unscored and zero intervals stay distinct", () => {
  const data = [readings[0], readings[0], { ...readings[2], conditionScore: null }, { ...readings[3], conditionScore: 0 }];
  const slots = timeline(data.reverse(), defaultPreferences, null);
  assert.deepEqual(slots.map((s) => s.reading?.conditionScore), [undefined, undefined, null, 0]);
  assert.deepEqual(timeline([], defaultPreferences, null), []);
});

test("Live retains hourly gaps in evidence and repeated Charleston hours at DST fallback", async () => {
  const snapshot = await loadForecast(async () => { throw Error("offline"); }, Date.parse("2026-11-01T03:00Z"));
  const day = liveDashboard(snapshot).days.find((day) => day.key === "2026-11-01")!;
  const slots = timeline(day.comparisons[0].hours, defaultPreferences, null);
  assert.equal(slots.length, 25);
  assert.ok(slots.every((s) => s.reading?.conditionScore === null && Date.parse(s.endISO) - Date.parse(s.startISO) === 3600000));
});

test("compass labels show true source bearings and withhold invalid directions", () => {
  assert.equal(bearingText(359), "N 359°");
  assert.equal(bearingText(112.5), "SE 112.5°");
  for (const value of [null, -1, 360, NaN]) assert.equal(bearingText(value), "Unknown");
});

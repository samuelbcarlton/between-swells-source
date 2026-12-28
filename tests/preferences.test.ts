import assert from "node:assert/strict";
import test from "node:test";
import { defaultPreferences, restorePreferences, scheduleAvailability, sessionMinutes, validPreferences, type Preferences } from "../lib/preferences.ts";
import { dashboardDays } from "../lib/dashboard.ts";
import { simulatedForecasts } from "../lib/simulated.ts";
import { loadForecast } from "../lib/live/pipeline.ts";
import { liveDashboard } from "../lib/live/potential.ts";
import { provisionalRules } from "../lib/spots.ts";

const p: Preferences = {
  ...defaultPreferences, scheduled: true, minutes: 90,
  weekdays: [{ start: "15:00", end: "16:30" }, { start: "08:00", end: "10:00" }],
  weekends: [{ start: "11:00", end: "13:00" }],
};
const slot = (startISO: string, endISO: string) => ({ spotId: "washout" as const, startISO, endISO });

test("Charleston weekday and weekend windows include both edges, excluding gaps and darkness", () => {
  const fits = scheduleAvailability(p);
  assert.ok(fits(slot("2026-09-18T12:00Z", "2026-09-18T14:00Z")));
  assert.ok(fits(slot("2026-09-18T19:00Z", "2026-09-18T20:30Z")));
  assert.ok(!fits(slot("2026-09-18T13:30Z", "2026-09-18T19:30Z")));
  assert.ok(!fits(slot("2026-09-18T11:59Z", "2026-09-18T14:00Z")));
  assert.ok(!fits(slot("2026-09-19T12:00Z", "2026-09-19T14:00Z")));
  assert.ok(fits(slot("2026-09-19T15:00Z", "2026-09-19T17:00Z")));
  const all = scheduleAvailability({ ...p, weekdays: [{ start: "00:00", end: "23:59" }] });
  assert.ok(!all(slot("2026-09-18T10:00Z", "2026-09-18T12:00Z")));
  assert.ok(!all(slot("2026-09-18T23:00Z", "2026-09-19T00:00Z")));
});

test("same weekend wall time follows Eastern DST in both directions", () => {
  const fits = scheduleAvailability(p);
  for (const [day, hour] of [["03-07", 16], ["03-08", 15], ["10-31", 15], ["11-01", 16]] as const) {
    const at = (h: number) => "2026-" + day + "T" + h + ":00Z";
    assert.ok(fits(slot(at(hour), at(hour + 2))));
    assert.ok(!fits(slot(at(hour - 1), at(hour + 1))));
  }
});

test("persisted data rejects malformed, outdated, overlapping and reversed settings", () => {
  assert.deepEqual(restorePreferences(JSON.stringify(p)).preferences, p);
  assert.equal(restorePreferences(null).message, "");
  assert.match(restorePreferences(undefined).message, /unavailable/);
  assert.equal(restorePreferences("{").preferences, defaultPreferences);
  for (const change of [
    { version: 0 }, { scheduled: "true" }, { minutes: 75 }, { minutes: "90" }, { weekdays: null },
    { weekends: [null] }, { weekends: [{ start: "9:00", end: "24:00" }] },
    { weekends: [{ start: "23:00", end: "08:00" }] },
    { weekdays: [{ start: "09:00", end: "09:00" }] },
    { weekdays: [...p.weekdays, { start: "09:30", end: "10:30" }] },
  ]) {
    const value = { ...p, ...change };
    assert.ok(!validPreferences(value));
    const restored = restorePreferences(JSON.stringify(value));
    assert.equal(restored.preferences, defaultPreferences);
    assert.ok(restored.message);
  }
});

test("adjacent windows join, an empty group blocks that group and daylight defaults remain unrestricted", () => {
  const row = slot("2026-09-18T12:00Z", "2026-09-18T14:00Z");
  assert.ok(scheduleAvailability({ ...p, weekdays: [{ start: "09:00", end: "10:00" }, { start: "08:00", end: "09:00" }] })(row));
  assert.ok(!scheduleAvailability({ ...p, weekdays: [] })(row));
  assert.ok(scheduleAvailability(defaultPreferences)(row));
  assert.equal(sessionMinutes(defaultPreferences, false), 90);
  assert.equal(sessionMinutes(defaultPreferences, true), 120);
});

test("Demo finds the best full half-hour slots without changing unfiltered scores", () => {
  const rows = simulatedForecasts();
  const unrestricted = dashboardDays(rows);
  const days = dashboardDays(rows, { ...p, weekdays: [{ start: "08:15", end: "10:00" }], weekends: [] });
  const [fri, sat] = days;
  assert.equal(fri.featured?.startISO, "2026-09-18T12:30:00.000Z");
  assert.equal(fri.featured?.endISO, "2026-09-18T14:00:00.000Z");
  assert.equal(fri.featured?.durationMinutes, 90);
  assert.deepEqual(fri.overall, unrestricted[0].featured);
  assert.equal(sat.featured, null);
  assert.ok(sat.scheduleMiss && sat.overall);
  assert.ok(sat.comparisons.every((c) => c.snapshot && !c.best));
  const [long] = dashboardDays(rows, { ...p, minutes: 180 });
  assert.equal(long.featured, null);
  assert.equal(long.overall?.durationMinutes, 180);
});

test("Live rounds duration up, keeps hourly observations and cannot join disjoint slots", async () => {
  const snapshot = await loadForecast(async () => { throw new Error("offline"); }, Date.parse("2026-12-25T05:00Z"));
  for (const s of snapshot.spots) {
    s.wind.status = s.marine.status = "fresh";
    for (const row of s.intervals) Object.assign(row, {
      windMph: 0, offshoreSwellFt: 3, swellPeriodSeconds: 11, swellFromDeg: provisionalRules[row.spotId].swellFromDeg,
    });
  }
  const plan = (pref: Preferences) => liveDashboard(snapshot, scheduleAvailability(pref), sessionMinutes(pref, true) / 60);
  assert.throws(() => liveDashboard(snapshot, scheduleAvailability(p), 1.5));
  const [fri, sat] = plan(p).days;
  assert.equal(fri.featured?.durationMinutes, 120);
  assert.equal(sat.overall?.startISO, "2026-12-26T13:00:00.000Z");
  assert.equal(sat.featured?.startISO, "2026-12-26T16:00:00.000Z");
  assert.equal(sat.featured?.conditionScore, sat.overall?.conditionScore);
  assert.equal(sat.comparisons[0].hours.length, 24);
  assert.equal(plan({ ...p, minutes: 150 }).bestDay, null);
  assert.equal(plan({ ...p, minutes: 60 }).days[0].featured?.durationMinutes, 60);
  const split = plan({ ...p, weekdays: [{ start: "08:30", end: "10:00" }, { start: "11:00", end: "12:00" }] });
  assert.ok(split.days[0].scheduleMiss && !split.days[0].featured);
  assert.ok(split.days[0].comparisons.every((c) => c.scheduleMiss));
  assert.ok(fri.comparisons.every((c) => !c.scheduleMiss));
  snapshot.spots[0].wind.status = "stale";
  const limited = plan({ ...p, weekdays: [] }).days[0].comparisons;
  assert.ok(limited.some((c) => c.incomplete && !c.scheduleMiss));
  assert.ok(limited.some((c) => !c.incomplete && c.scheduleMiss));
});

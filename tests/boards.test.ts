import assert from "node:assert/strict";
import test from "node:test";
import { changeBoard, emptyProfile, exampleProfile, suggestBoards, validProfile, type Board } from "../lib/boards.ts";
import { dashboardDays } from "../lib/dashboard.ts";
import { loadForecast } from "../lib/live/pipeline.ts";
import { liveDashboard } from "../lib/live/potential.ts";
import { defaultPreferences, restorePreferences, scheduleKey, validPreferences } from "../lib/preferences.ts";
import { simulatedForecasts } from "../lib/simulated.ts";

const legacy = {
  version: 1, scheduled: true, minutes: 150,
  weekdays: [{ start: "08:00", end: "12:00" }, { start: "15:00", end: "18:00" }],
  weekends: [],
};
const restore = (input: unknown) => restorePreferences(JSON.stringify(input));
const [hybrid, fish] = exampleProfile.boards;

test("4A schedules migrate in place and survive saving a quiver and reloading", () => {
  const { preferences, message } = restore(legacy);
  assert.equal(message, "");
  assert.deepEqual(preferences, { ...legacy, version: 2, profile: emptyProfile });
  const saved = { ...preferences, profile: exampleProfile };
  assert.ok(validPreferences(saved));
  assert.deepEqual(restore(saved).preferences, saved);
  assert.equal(scheduleKey(preferences), scheduleKey(saved));
  assert.equal(restore({ ...legacy, minutes: 50 }).preferences, defaultPreferences);
});

test("reject invalid profiles without losing valid schedule fields", () => {
  for (const profile of [null, {}, { ...emptyProfile, experience: "invented" },
    { ...emptyProfile, stance: 3 }, { ...emptyProfile, preferredWaves: [] },
    ...[null, { ...fish, name: "  " }, { ...fish, category: "unknown" }, { ...fish, dimensions: 5 },
      { ...fish, liters: 0 }, { ...fish, liters: "30" }].map((b) => ({ ...emptyProfile, boards: [b] }))]) {
    const { preferences, message } = restore({ ...legacy, version: 2, profile });
    assert.match(message, /Invalid profile/);
    assert.deepEqual(preferences, { ...legacy, version: 2, profile: emptyProfile });
  }
  assert.deepEqual(restore({ ...defaultPreferences, profile: exampleProfile, minutes: -5 }).preferences.profile, exampleProfile);
});

test("add, edit and remove preserve the other boards and the example profile", () => {
  const added = changeBoard(emptyProfile, 0, hybrid);
  const two = changeBoard(added, 1, fish);
  const edited = changeBoard(two, 0, { ...hybrid, name: "My hybrid", dimensions: "6 ft", liters: 33.5 });
  assert.ok(validProfile(edited));
  assert.deepEqual(two, exampleProfile);
  assert.equal(hybrid.liters, null);
  assert.equal(hybrid.dimensions, "");
  assert.equal(fish.dimensions, "5'11\"");
  assert.equal(fish.liters, null);
  assert.deepEqual(changeBoard(edited, 0, null).boards, [fish]);
  assert.deepEqual(changeBoard(added, 0, null), emptyProfile);
});

test("empty quiver or unsupported category has no forced pick", () => {
  const rows = simulatedForecasts();
  assert.deepEqual(suggestBoards([], rows).choices, []);
  assert.deepEqual(suggestBoards(exampleProfile.boards, []).choices, []);
  assert.deepEqual(suggestBoards([{ ...fish, category: "Other" }], [rows[0]]).choices, []);
});

test("Demo uses full simulated breaking ranges, ignores offshore values and keeps all matches", () => {
  const row = simulatedForecasts()[0];
  const small = { ...row, breakingWaveFt: [1, 2] as const };
  const middle = { ...row, breakingWaveFt: [3, 4] as const, offshoreSwellFt: 30 };
  const bigger = { ...row, breakingWaveFt: [4, 5] as const };
  const long: Board = { ...fish, name: "Glider", category: "Longboard" };
  const boards = [long, hybrid, fish];
  assert.deepEqual(suggestBoards(boards, [small]).choices, [long]);
  assert.deepEqual(suggestBoards(boards, [middle]).choices, [hybrid, fish]);
  assert.deepEqual(suggestBoards(boards, [middle, bigger]).choices, [hybrid]);
  assert.deepEqual(suggestBoards(boards, [middle, { ...middle, breakingWaveFt: null }]).choices, []);
  assert.deepEqual(suggestBoards(boards, [small, bigger]).choices, []);
});

test("Live uses offshore evidence across every session hour, with no breaking conversion", async () => {
  const snapshot = await loadForecast(async () => { throw new Error("offline"); }, Date.parse("2026-12-25T13:00Z"));
  const source = snapshot.spots[0];
  source.marine.status = source.wind.status = "fresh";
  source.intervals = source.intervals.slice(0, 2).map((row) => ({
    ...row, offshoreSwellFt: 1.9, swellPeriodSeconds: 9, swellFromDeg: 135, windMph: 0,
  }));
  const rows = liveDashboard(snapshot).days[0].featured!.intervals;
  assert.equal(rows.length, 2);
  const weak = suggestBoards(exampleProfile.boards, rows);
  assert.deepEqual(weak.choices, [fish]);
  assert.match(weak.reason, /offshore swell/);
  const strong = { ...rows[0], offshoreSwellFt: 2.5, swellPeriodSeconds: 11 };
  assert.deepEqual(suggestBoards(exampleProfile.boards, [strong]).choices, [hybrid]);
  assert.deepEqual(suggestBoards(exampleProfile.boards, [strong, rows[1]]).choices, []);
  for (const missing of [{ offshoreSwellFt: null }, { swellPeriodSeconds: null }, { swellPeriodSeconds: 0 },
    { offshoreSwellFt: NaN }, { offshoreSwellFt: 6 }]) {
    assert.deepEqual(suggestBoards(exampleProfile.boards, [strong, { ...strong, ...missing }]).choices, []);
  }
  assert.deepEqual(suggestBoards(exampleProfile.boards, [strong, simulatedForecasts()[0]]).choices, []);
});

test("profile data cannot change sessions or condition scoring", () => {
  const profile = { ...exampleProfile, experience: "Advanced", stance: "Goofy", preferredWaves: "Peeling" } as const;
  const rows = simulatedForecasts();
  assert.deepEqual(dashboardDays(rows, { ...defaultPreferences, profile }), dashboardDays(rows));
});

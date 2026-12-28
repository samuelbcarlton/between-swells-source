import assert from "node:assert/strict";
import test from "node:test";
import {
  charlestonDate, charlestonTime, compassLabel, compassToDegrees, validateInterval,
  type ForecastInterval,
} from "../lib/forecast.ts";
import { simulatedForecasts } from "../lib/simulated.ts";
import { provisionalRules, spots } from "../lib/spots.ts";

const rows = simulatedForecasts();
const first = rows[0];

test("three reproducible days with synchronized, continuous 06:00–20:00 ET coverage", () => {
  assert.deepEqual(rows, simulatedForecasts());
  assert.equal(rows.length, 336);
  assert.equal(spots.length, 4);
  for (const { id } of spots) {
    const series = rows.filter((row) => row.spotId === id);
    assert.equal(series.length, 84);
    for (const [i, row] of series.entries()) {
      const day = 18 + Math.floor(i / 28);
      const expected = Date.UTC(2026, 8, day, 10, (i % 28) * 30);
      assert.equal(Date.parse(row.startISO), expected);
      assert.equal(Date.parse(row.endISO), expected + 30 * 60_000);
      assert.deepEqual(validateInterval(row), {
        invalid: [], missing: ["offshoreSignificantWaveFt", "offshoreSwellFt"],
      });
    }
    assert.ok(new Set(series.map((row) => row.windMph)).size > 1);
    assert.ok(new Set(series.map((row) => row.tide)).size > 1);
  }
});

test("provisional rules cover each spot with ordered ranges and valid bearings", () => {
  for (const { id } of spots) {
    const rule = provisionalRules[id];
    for (const [min, max] of [rule.preferredBreakingFt, rule.preferredPeriodSeconds]) {
      assert.ok(min >= 0 && min <= max);
    }
    assert.ok(rule.preferredTides.length);
    compassLabel(rule.swellFromDeg);
    compassLabel(rule.offshoreWindFromDeg);
  }
});

test("unknown surf stays missing even with offshore data, calm wind and zero waves are valid", () => {
  const result = validateInterval({
    ...first, offshoreSignificantWaveFt: 4, offshoreSwellFt: 3,
    breakingWaveFt: null, windMph: 0, windFromDeg: null, tide: null,
  });
  assert.deepEqual(result, { invalid: [], missing: ["breakingWaveFt", "windFromDeg", "tide"] });
  assert.deepEqual(validateInterval({ ...first, breakingWaveFt: [0, 0] }).invalid, []);
});

test("invalid measurements are distinct from nulls", () => {
  const cases: Partial<ForecastInterval>[] = [
    { breakingWaveFt: [-1, 2] }, { breakingWaveFt: [4, 2] }, { breakingWaveFt: [1, Infinity] },
    { offshoreSignificantWaveFt: -2 }, { offshoreSwellFt: NaN }, { swellPeriodSeconds: 0 },
    { windMph: -1 }, { windMph: Infinity }, { swellFromDeg: 360 }, { windFromDeg: -1 },
  ];
  for (const value of cases) {
    assert.deepEqual(validateInterval({ ...first, ...value }).invalid, Object.keys(value));
  }
  const malformed = { ...first, tide: "Slack", spotId: "missing" } as unknown as ForecastInterval;
  assert.deepEqual(validateInterval(malformed).invalid, ["spotId", "tide"]);
});

test("intervals require canonical instants and positive duration without imposing a cadence", () => {
  for (const endISO of [first.startISO, "2026-09-17T10:00:00.000Z", "invalid", "2026-09-18T11:00:00"]) {
    assert.deepEqual(validateInterval({ ...first, endISO }).invalid, ["endISO"]);
  }
  assert.deepEqual(validateInterval({ ...first, startISO: "2026-02-30T00:00:00.000Z" }).invalid, ["startISO"]);
  assert.deepEqual(validateInterval({ ...first, endISO: "2026-09-18T13:00:00.000Z" }).invalid, []);
});

test("bearings use incoming directions and wrap across north", () => {
  assert.equal(compassToDegrees("NW"), 315);
  assert.equal(compassToDegrees("SE"), 135);
  for (let degrees = 0; degrees < 360; degrees += 45) {
    assert.equal(compassToDegrees(compassLabel(degrees)), degrees);
  }
  assert.equal(compassLabel(337.5), "N");
  assert.equal(compassLabel(359), "N");
  assert.throws(() => compassLabel(NaN), RangeError);
});

test("Charleston dates and times respect midnight and both DST transitions", () => {
  const local = (iso: string) => charlestonTime.format(new Date(iso));
  assert.equal(charlestonDate.format(new Date("2026-09-19T03:30Z")), "Fri, Sep 18");
  assert.equal(local("2026-03-08T06:30Z"), "1:30 AM");
  assert.equal(local("2026-03-08T07:00Z"), "3:00 AM");
  assert.equal(local("2026-11-01T05:30Z"), "1:30 AM");
  assert.equal(local("2026-11-01T06:30Z"), "1:30 AM");
});

test("the original three dashboard snapshots remain in the simulation", () => {
  for (const [start, id, height, speed] of [
    ["2026-09-18T11:00:00.000Z", "washout", [3, 4], 5],
    ["2026-09-19T12:30:00.000Z", "56th", [2, 3], 4],
    ["2026-09-20T20:00:00.000Z", "folly-pier", [2, 3], 5],
  ] as const) {
    const snapshot = rows.find((row) => row.startISO === start && row.spotId === id);
    assert.deepEqual(snapshot?.breakingWaveFt, height);
    assert.equal(snapshot?.windMph, speed);
  }
});

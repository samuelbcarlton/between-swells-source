import assert from "node:assert/strict";
import test from "node:test";
import { daylightBounds, inDaylight } from "../lib/availability.ts";
import { charlestonTime } from "../lib/forecast.ts";
import { recommend } from "../lib/recommendations.ts";
import { simulatedForecasts } from "../lib/simulated.ts";
import { spots } from "../lib/spots.ts";

const iso = (ms: number) => new Date(ms).toISOString();

// USNO one-day service, Washout (32.6737, -79.9002), tz=0.
// https://aa.usno.navy.mil/api/rstt/oneday?date=2026-03-08&coords=32.6737,-79.9002&tz=0
test("Washout solar times agree with USNO within a minute across seasons and both DST changes", () => {
  for (const [day, rise, set, localRise] of [
    ["03-08", "03-08T11:39Z", "03-08T23:22Z", "7:39 AM"],
    ["06-21", "06-21T10:12Z", "06-22T00:31Z", "6:12 AM"],
    ["11-01", "11-01T11:37Z", "11-01T22:29Z", "6:37 AM"],
    ["12-25", "12-25T12:20Z", "12-25T22:20Z", "7:20 AM"],
  ]) {
    const { sunrise, sunset } = daylightBounds("washout", "2026-" + day);
    assert.ok(Math.abs(sunrise - Date.parse("2026-" + rise)) < 60000);
    assert.ok(Math.abs(sunset - Date.parse("2026-" + set)) < 60000);
    assert.equal(charlestonTime.format(Math.round(sunrise / 60000) * 60000), localRise);
  }
});

test("exact boundaries qualify at every break, including summer sunset after UTC midnight", () => {
  for (const { id: spotId } of spots) {
    const { sunrise, sunset } = daylightBounds(spotId, "2026-06-21");
    const fits = (a: number, b: number) => inDaylight({ spotId, startISO: iso(a), endISO: iso(b) });
    assert.ok(fits(sunrise, sunset));
    assert.ok(fits(Date.parse("2026-06-22T00:00Z"), sunset));
    assert.ok(!fits(sunrise - 1, sunset));
    assert.ok(!fits(sunrise, sunset + 1));
    assert.ok(!fits(sunrise, sunrise));
  }
});

test("Demo retains every observation and constrains both the pick and the surrounding run", () => {
  const rows = simulatedForecasts();
  const { assessments, sessions } = recommend(rows);
  assert.equal(assessments.length, rows.length);
  assert.ok(assessments.some((a) => a.favorable && !inDaylight(a.row)));
  assert.ok(sessions.length);
  for (const s of sessions) {
    assert.ok(inDaylight(s));
    assert.equal(Date.parse(s.endISO) - Date.parse(s.startISO), 90 * 60000);
    assert.ok(inDaylight({ spotId: s.spotId, startISO: s.windowStartISO, endISO: s.windowEndISO }));
  }
});

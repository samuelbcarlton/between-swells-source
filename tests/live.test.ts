import test from "node:test";
import assert from "node:assert/strict";
import fixture from "./fixtures/live.json" with { type: "json" };
import { charlestonTime } from "../lib/forecast.ts";
import { liveEnabled } from "../lib/live/access.ts";
import { loadForecast } from "../lib/live/pipeline.ts";
import { hour, iso, marineCell, marineRun, tideAt, tideEvents, windGrid } from "../lib/live/providers.ts";
import { cacheReads, createReader, freshness } from "../lib/live/request.ts";

const noon = Date.parse("2026-12-25T12:00Z");
const gridId = "CHS/89,72";

test("Live deployment targets require distinct explicit switches", () => {
  assert.equal(liveEnabled({ node: "development", local: "1" }), true);
  assert.equal(liveEnabled({ node: "development" }), false);
  assert.equal(liveEnabled({ node: "development", vercel: "1", local: "1" }), false);
  assert.equal(liveEnabled({ node: "development", target: "preview", local: "1" }), false);
  assert.equal(liveEnabled({ node: "production", local: "1", preview: "1", production: "1" }), false);
  const preview = { node: "production", vercel: "1", target: "preview" };
  const production = { ...preview, target: "production" };
  assert.equal(liveEnabled({ ...preview, local: "1", production: "1" }), false);
  assert.equal(liveEnabled({ ...preview, preview: "01" }), false);
  assert.equal(liveEnabled({ ...preview, preview: "1" }), true);
  assert.equal(liveEnabled({ ...production, local: "1", preview: "1" }), false);
  assert.equal(liveEnabled({ ...production, production: "1" }), true);
  assert.equal(liveEnabled({ ...production, target: "development", production: "1" }), false);
});

test("hourly marine cells share offshore data and preserve partitions and gaps", () => {
  const a = marineCell(fixture.marine, 0);
  const b = marineCell(fixture.marine, 1);
  assert.deepEqual(a.grid, b.grid);
  assert.deepEqual(a.at(noon, []), b.at(noon, []));
  const row = a.at(noon, []);
  assert.equal(row.offshoreSignificantWaveFt, 1.26 / 0.3048);
  assert.equal(row.offshoreSwellFt, 0.96 / 0.3048);
  assert.equal(row.secondarySwellFromDeg, 227);
  assert.equal(row.windWaveFt, 0.8 / 0.3048);
  assert.equal(a.at(noon + 2 * hour, []).offshoreSwellFt, null);
});

test("bad units and measurements are flagged separately from missing readings", () => {
  const copy = structuredClone(fixture.marine);
  const cell = copy[0];
  cell.hourly_units.wave_height = "ft";
  cell.hourly.swell_wave_period[0] = -1;
  cell.hourly.swell_wave_direction[0] = 360;
  Object.assign(cell.hourly.secondary_swell_wave_height, { 0: null });
  const invalid: string[] = [];
  const row = marineCell(copy, 0).at(noon, invalid);
  assert.deepEqual(invalid, ["offshoreSignificantWaveFt", "swellPeriodSeconds"]);
  assert.equal(row.offshoreSignificantWaveFt, null);
  assert.equal(row.secondarySwellFt, null);
  assert.equal(row.swellFromDeg, 0);
  cell.hourly.time[0] = "2026-02-30T00:00";
  assert.throws(() => marineCell(copy, 0));
  assert.throws(() => marineRun({ temporal_resolution_seconds: 10800, last_run_initialisation_time: 1e15 }));
});

test("NWS validTime covers whole slots independently for each wind component", () => {
  const wind = windGrid(fixture.grid, gridId);
  const row = wind.at(noon + hour, []);
  assert.equal(row.windMph, 38.892 / 1.609344);
  assert.equal(row.speedValidity?.endISO, iso(noon + 2 * hour));
  assert.equal(wind.at(noon + 2 * hour, []).windMph, null);
  assert.equal(wind.at(noon + 2 * hour, []).windFromDeg, 290);
  assert.equal(wind.at(noon + 3 * hour, []).windFromDeg, null);
  const copy = structuredClone(fixture.grid);
  const speed = copy.properties.windSpeed;
  speed.values[0].validTime = "2026-12-25T07:00:00-05:00/PT1H30M";
  assert.equal(windGrid(copy, gridId).at(noon + hour, []).windMph, null);
  speed.values.push(speed.values[0]);
  assert.throws(() => windGrid(copy, gridId), /Overlapping/);
  speed.uom = "mph";
  assert.throws(() => windGrid(copy, gridId), /unit/);
  assert.throws(() => windGrid(copy, "CHS/1,1"), /grid/);
});

test("NOAA events give stages at slot start only with valid brackets", () => {
  const events = tideEvents(fixture.tide);
  assert.equal(events[1].event.heightFtMLLW, -0.988);
  assert.equal(tideAt(events, events[1].time, []), "Low");
  assert.equal(tideAt(events, noon, []), "Rising");
  assert.equal(tideAt(events, events[2].time, []), "High");
  assert.equal(tideAt(events, noon + 2 * hour, []), "Falling");
  assert.equal(tideAt(events, noon + 12 * hour, []), null);
  assert.equal(tideAt([events[0], events[2]], noon, []), null);
  assert.throws(() => tideEvents({ predictions: [...fixture.tide.predictions].reverse() }));
});

test("HTTP errors, embedded NOAA errors, timeouts and host-specific Retry-After", async () => {
  let now = noon;
  let calls = 0;
  const read = createReader(async () => {
    calls++;
    if (calls === 1) return new Response(null, { status: 429, headers: { "Retry-After": "120" } });
    if (calls === 2) return Response.json(fixture.error);
    if (calls === 3) return new Response("broken");
    throw new DOMException("timeout", "TimeoutError");
  }, () => now);
  const url = "https://example.org/grid";
  assert.equal((await read("wind", url)).retryISO, iso(noon + 120000));
  assert.equal((await read("wind", url)).error, "Cooldown");
  assert.equal((await read("marine", "https://example.net")).error, "Provider error");
  now += 120000;
  assert.equal((await read("wind", url)).error, "Invalid JSON");
  assert.equal((await read("wind", url)).error, "Timeout");
  assert.equal(calls, 4);
});

test("concurrent wind grid misses queue on their host and obey HTTP-date Retry-After", async () => {
  const retry = new Date(noon + 15 * 60_000);
  const calls: string[] = [];
  const read = createReader(async (url) => {
    calls.push(url);
    return new Response(null, { status: 429, headers: { "Retry-After": retry.toUTCString() } });
  }, () => noon);
  const [first, second] = await Promise.all([
    read("wind", "https://weather.example/grid-1"),
    read("wind", "https://weather.example/grid-2"),
  ]);
  assert.deepEqual(calls, ["https://weather.example/grid-1"]);
  assert.equal(first.error, "HTTP 429");
  assert.equal(second.error, "Cooldown");
  assert.equal(second.retryISO, retry.toISOString());
});

test("wind cache payload retains all evidence used by the normalizer", async () => {
  const { properties } = fixture.grid;
  const read = createReader(async () => Response.json({
    ...fixture.grid, properties: { ...properties, extraForecast: [1, 2, 3] },
  }), () => noon);
  const { body } = await read("wind", "https://weather.example/grid");
  assert.ok(!JSON.stringify(body).includes("extraForecast"));
  assert.deepEqual(windGrid(body, gridId).at(noon, []), windGrid(fixture.grid, gridId).at(noon, []));
  assert.deepEqual(windGrid(body, gridId).polygon, windGrid(fixture.grid, gridId).polygon);
});

test("in-flight and warm reads share provider traffic and stale data expires after failed refreshes", async () => {
  let now = noon;
  let calls = 0;
  const url = "https://marine.example/forecast";
  const read = cacheReads(async () => {
    const retrievedISO = iso(now);
    calls++;
    if (calls === 1 || calls === 4) return { retrievedISO, body: fixture.marine };
    if (calls === 2) return {
      retrievedISO, body: null, error: "HTTP 429", retryISO: iso(now + 15 * 60_000),
    };
    return { retrievedISO, body: null, error: "Timeout" };
  }, () => now);

  const concurrent = await Promise.all(Array.from({ length: 8 }, () => read("marine", url)));
  assert.equal(calls, 1);
  assert.ok(concurrent.every((result) => result.retrievedISO === iso(noon)));
  now += 59 * 60_000;
  assert.equal((await read("marine", url)).retrievedISO, iso(noon));
  assert.equal(calls, 1);

  now = noon + hour;
  const stale = await read("marine", url);
  assert.equal(calls, 2);
  assert.equal(stale.retrievedISO, iso(noon));
  assert.equal(stale.refreshError, "HTTP 429");
  assert.equal(stale.retryISO, iso(now + 15 * 60_000));
  now += 5 * 60_000;
  const snapshot = await loadForecast(async (product, forecastUrl) => {
    if (product === "marine" && !forecastUrl.endsWith("meta.json")) return read(product, url);
    throw new Error("unavailable");
  }, now);
  assert.equal(calls, 2);
  assert.equal(snapshot.spots[0].marine.status, "stale");
  assert.equal(snapshot.spots[0].marine.error, "HTTP 429");
  assert.equal(snapshot.spots[0].marine.retrievedISO, iso(noon));

  now = noon + 6 * hour;
  assert.equal((await read("marine", url)).body, null);
  assert.equal((await read("marine", url)).retryISO, iso(now + 5 * 60_000));
  assert.equal(calls, 3);
  now += 5 * 60_000;
  assert.equal((await read("marine", url)).retrievedISO, iso(now));
  assert.equal(calls, 4);
});

test("retrieval and model ages independently limit freshness", () => {
  assert.equal(freshness("marine", noon, noon, noon - 24 * hour), "stale");
  assert.equal(freshness("marine", noon, noon, noon - 30 * hour), "expired");
  assert.equal(freshness("marine", noon, noon, null), "unknown");
  assert.equal(freshness("wind", noon, noon - hour, noon), "stale");
  assert.equal(freshness("wind", noon, noon, noon - 12 * hour), "expired");
  assert.equal(freshness("tide", noon, noon - 24 * hour, null), "stale");
  assert.equal(freshness("tide", noon, noon - 48 * hour, null), "expired");
});

test("one batch, four grids, three stations and metadata survive partial failures", async () => {
  const urls: string[] = [];
  const result = await loadForecast(async (product, url) => {
    urls.push(url);
    if (url.endsWith("meta.json")) throw new Error("offline");
    const body = product === "marine" ? fixture.marine : product === "wind" ? fixture.grid : fixture.tide;
    return { body, retrievedISO: iso(noon) };
  }, noon - 1);
  assert.equal(new Set(urls).size, 9);
  assert.equal(urls.length, 9);
  assert.ok(urls.some((url) => url.includes("models=meteofrance_wave")));
  assert.ok(urls.some((url) => url.includes("begin_date=20261224&end_date=20261230")));
  const [a, b, c] = result.spots;
  assert.equal(a.marine.status, "unknown");
  assert.equal(a.wind.status, "expired");
  assert.equal(b.wind.status, "invalid");
  assert.equal(a.intervals[0].windMph, null);
  assert.equal(a.intervals[0].breakingWaveFt, null);
  assert.equal(a.intervals[0].offshoreSwellFt, 0.96 / 0.3048);
  assert.equal(c.intervals[0].tide, "Rising");
  assert.equal(c.intervals[0].offshoreSwellFt, null);
  assert.equal(c.marine.status, "invalid");
});

test("complete outage preserves 72 distinct hours through Charleston DST changes", async () => {
  for (const [date, expected] of [["2026-03-08T06:00Z", "3:00 AM"], ["2026-11-01T05:00Z", "1:00 AM"]]) {
    const { spots } = await loadForecast(async () => { throw new Error("offline"); }, Date.parse(date));
    assert.equal(spots.length, 4);
    for (const { intervals, tide } of spots) {
      assert.equal(tide.status, "unavailable");
      assert.equal(new Set(intervals.map((row) => row.startISO)).size, 72);
      assert.ok(intervals.every((row) => row.tide === null && row.windMph === null && row.offshoreSwellFt === null));
      assert.equal(charlestonTime.format(Date.parse(intervals[1].startISO)), expected);
    }
  }
});

test("open live views need review at the next hour or earlier source transition", async () => {
  const now = noon + 10 * 60000;
  const outage = await loadForecast(async () => { throw new Error("offline"); }, now);
  assert.equal(outage.reviewISO, iso(noon + hour));
  const snapshot = await loadForecast(async () => ({
    body: fixture.tide, retrievedISO: iso(now - 24 * hour + 60000),
  }), now);
  assert.equal(snapshot.reviewISO, iso(now + 60000));

  const missingMetadata = await loadForecast(async (product, url) => {
    if (product !== "marine" || url.endsWith("meta.json")) throw new Error("offline");
    return { body: fixture.marine, retrievedISO: iso(now - hour + 60_000) };
  }, now);
  assert.equal(missingMetadata.spots[0].marine.status, "unknown");
  assert.equal(missingMetadata.reviewISO, iso(now + 60_000));
});

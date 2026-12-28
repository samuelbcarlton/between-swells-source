// Explicit local probe only. Bypasses Next's cache and never runs in the test suite.
import { liveDashboard } from "../lib/live/potential.ts";
import { loadForecast } from "../lib/live/pipeline.ts";
import { request } from "../lib/live/request.ts";

const result = await loadForecast(request);
console.log(result.asOfISO);
for (const { spotId, intervals, marine, wind, tide } of result.spots) {
  const { turns, ...station } = tide;
  const counts = ["offshoreSwellFt", "windMph", "windFromDeg", "tide"].map(
    (field) => intervals.filter((row) => row[field] !== null).length,
  );
  console.log(JSON.stringify({ spotId, marine, wind, station, turns: turns.length, counts, first: intervals[0] }));
  if (counts.includes(0) || [marine, wind, tide].some((s) => s.status !== "fresh")) process.exitCode = 1;
}

const dashboard = liveDashboard(result);
console.log(dashboard.method, "Best day", dashboard.bestDay);
for (const { key, featured, comparisons } of dashboard.days) {
  console.log(key, featured?.spotId ?? "No recommendation", comparisons.map(({ spot, best, incomplete }) =>
    [spot.id, best?.label ?? (incomplete ? "Insufficient data" : "No favorable window"),
      best?.startISO, best?.endISO, best?.conditionScore.toFixed(1), best?.explanation]));
}

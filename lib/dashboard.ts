import { charlestonDay, type ForecastInterval } from "./forecast.ts";
import { defaultPreferences, scheduleAvailability, sessionMinutes } from "./preferences.ts";
import { defaults } from "./scoring.ts";
import { recommend } from "./recommendations.ts";
import { spots } from "./spots.ts";

// Keep each day's coverage warnings local and send only display data to React.
export function dashboardDays(rows: readonly ForecastInterval[], preferences = defaultPreferences) {
  const settings = { ...defaults, minimumMinutes: sessionMinutes(preferences, false) };
  const available = scheduleAvailability(preferences);
  const evaluate = (data: ForecastInterval[]) => recommend(data, settings, available);
  const groups = new Map<string, ForecastInterval[]>();
  for (const row of rows) {
    const start = Date.parse(row.startISO);
    if (!Number.isFinite(start)) continue;
    const key = charlestonDay.format(start);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }

  return [...groups.keys()].sort().map((key) => {
    const daily = groups.get(key)!;
    const result = evaluate(daily);
    const featured = result.sessions[0] ?? null;
    const overall = preferences.scheduled ? recommend(daily, settings).sessions[0] : featured;
    const scheduleMiss = !featured && !!overall;
    const at = featured?.startISO ?? overall?.startISO;
    const featuredName = spots.find((spot) => spot.id === featured?.spotId)?.name;
    const comparisons = spots.map((spot) => {
      const best = result.sessions.find((s) => s.spotId === spot.id);
      const observations = result.assessments.filter((a) => a.row.spotId === spot.id);
      const snapshot = at ? observations.find(({ row }) =>
        row.startISO <= at && at < row.endISO) : undefined;
      const conflict = snapshot && result.overlaps.includes(snapshot.row);
      const available = snapshot && !conflict && snapshot.conditionScore !== null;
      const missing = observations.find((a) => a.conditionScore === null);
      return {
        spot,
        readings: observations.filter((a) => !a.invalid.length).map(({ row, conditionScore }) => ({ row, conditionScore })),
        snapshot: available ? snapshot.row : null,
        issue: available ? null : conflict ? "Overlapping observations" :
          snapshot ? snapshot.explanation : "No observation at this time",
        best: best ? {
          startISO: best.startISO, endISO: best.endISO,
          conditionScore: best.conditionScore, explanation: best.explanation,
        } : null,
        unavailable: best ? null : missing?.explanation ?? (preferences.scheduled ?
          "No qualifying session fits your schedule." :
          evaluate(observations.map((a) => a.row)).message),
      };
    });
    // Preserve engine tie-breaking in the independently optimized view.
    const order = result.sessions.map((s) => s.spotId);
    const rank = (id: typeof order[number]) => order.includes(id) ? order.indexOf(id) : order.length;
    comparisons.sort((a, b) => rank(a.spot.id) - rank(b.spot.id));
    return {
      key, dateISO: daily[0].startISO, featured, featuredName, comparisons,
      overall, scheduleMiss, comparisonTime: at,
      status: result.status, message: scheduleMiss ?
        "No full session fits your availability. Try another time window or a shorter duration." : result.message,
      incomplete: result.incomplete || result.absentSpots.length > 0 ||
        Boolean(featured && comparisons.some((c) => !c.snapshot)),
    };
  });
}

export type DashboardDay = ReturnType<typeof dashboardDays>[number];

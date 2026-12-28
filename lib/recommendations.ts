import { inDaylight, type Availability } from "./availability.ts";
import { charlestonDay, type ForecastInterval } from "./forecast.ts";
import {
  defaults, explain, scoreInterval, validateSettings,
  type Assessment, type Settings } from "./scoring.ts";
import { spots } from "./spots.ts";

const minute = 60_000;

type Eligible = Assessment & { conditionScore: number; start: number; end: number };

function session(run: Eligible[], start: number, settings: Settings) {
  const duration = settings.minimumMinutes * minute;
  const end = start + duration;
  const covered = run.filter((a) => a.start < end && a.end > start);
  function average(read: (interval: Eligible) => number) {
    return covered.reduce((sum, a) => {
      const elapsed = Math.min(a.end, end) - Math.max(a.start, start);
      return sum + elapsed * read(a);
    }, 0) / duration;
  }
  // Scores and points use the same clipped interval lengths as the session mean.
  const factors = covered[0].factors.map(({ factor, weight }, index) => ({
    factor, weight,
    score: average((a) => a.factors[index].score!),
    points: average((a) => a.factors[index].points!),
  }));
  const minimumScore = Math.min(...covered.map((a) => a.conditionScore));
  const maximumScore = Math.max(...covered.map((a) => a.conditionScore));
  const averageScore = Math.max(minimumScore, Math.min(maximumScore, average((a) => a.conditionScore)));
  return {
    spotId: run[0].row.spotId,
    localDay: charlestonDay.format(start),
    startISO: new Date(start).toISOString(),
    endISO: new Date(end).toISOString(),
    durationMinutes: settings.minimumMinutes,
    factors,
    weakestShare: settings.weakestShare,
    averageScore,
    minimumScore,
    consistency: 100 - (maximumScore - minimumScore),
    conditionScore: averageScore + settings.weakestShare * (minimumScore - averageScore),
    explanation: explain(covered.flatMap((a) => a.factors), settings.factorThreshold),
    intervals: covered.map((a) => a.row),
    windowStartISO: run[0].row.startISO,
    windowEndISO: run[run.length - 1].row.endISO,
  };
}

export type Session = ReturnType<typeof session>;

type Ranked = Pick<Session, "conditionScore" | "minimumScore" | "startISO" | "spotId">;

export function rank(a: Ranked, b: Ranked) {
  return b.conditionScore - a.conditionScore || b.minimumScore - a.minimumScore ||
    Date.parse(a.startISO) - Date.parse(b.startISO) ||
    (a.spotId < b.spotId ? -1 : a.spotId > b.spotId ? 1 : 0);
}

// A fixed-length window over stepwise forecasts can peak at either edge
// of a measurement. Include end-aligned starts even for irregular cadences.
function bestSession(run: Eligible[], settings: Settings) {
  if (!run.length) return;
  const duration = settings.minimumMinutes * minute;
  const starts = new Set(run.flatMap((a) => [a.start, a.end - duration]));
  let best: Session | undefined;
  for (const start of starts) {
    if (start < run[0].start || start + duration > run[run.length - 1].end) continue;
    const candidate = session(run, start, settings);
    if (!best || rank(candidate, best) < 0) best = candidate;
  }
  return best;
}

export function recommend(rows: readonly ForecastInterval[], settings = defaults, available: Availability = inDaylight) {
  validateSettings(settings);
  const assessments = rows.map((row) => scoreInterval(row, settings));
  const sessions: Session[] = [];
  const overlaps: ForecastInterval[] = [];
  const absentSpots = spots.filter((spot) => !rows.some((row) => row.spotId === spot.id));
  let incomplete = assessments.some((a) => a.conditionScore === null);

  for (const spot of spots) {
    const series = assessments.filter((a) => a.row.spotId === spot.id &&
      !a.invalid.includes("startISO") && !a.invalid.includes("endISO"))
      .map((a) => ({ ...a, start: Date.parse(a.row.startISO), end: Date.parse(a.row.endISO) }))
      .sort((a, b) => a.start - b.start || a.end - b.end);

    let run: Eligible[] = [];
    function finish() {
      const best = bestSession(run, settings);
      if (best) sessions.push(best);
      run = [];
    }

    let latestEnd = -Infinity;
    for (const [index, a] of series.entries()) {
      // Reject both sides of any overlap, including duplicates and nested rows.
      const conflict = a.start < latestEnd || series[index + 1]?.start < a.end;
      if (conflict) overlaps.push(a.row);
      if (a.start !== latestEnd || (run.length && charlestonDay.format(run[0].start) !== charlestonDay.format(a.start))) {
        finish();
        if (a.start > latestEnd && Number.isFinite(latestEnd) &&
            charlestonDay.format(latestEnd) === charlestonDay.format(a.start)) incomplete = true;
      }
      latestEnd = Math.max(latestEnd, a.end);
      const { conditionScore } = a;
      if (conflict || conditionScore === null || !a.favorable || !available(a.row)) {
        finish();
        continue;
      }
      run.push({ ...a, conditionScore });
    }
    finish();
  }

  incomplete ||= overlaps.length > 0 || rows.length === 0;
  const status = sessions.length ? "recommended" : incomplete ? "insufficient-data" : "no-favorable-window";
  const message = sessions.length
    ? incomplete ? "Some forecast coverage was excluded. Compare available sessions only." : null
    : incomplete ? "Insufficient continuous forecast data to recommend a session."
    : `No break sustained favorable conditions in daylight for ${settings.minimumMinutes} minutes.`;
  return {
    source: "simulated", rankingMode: "general", status, incomplete, message,
    sessions: sessions.sort(rank), assessments, overlaps, absentSpots,
  } as const;
}

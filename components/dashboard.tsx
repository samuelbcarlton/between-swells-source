"use client";

import type { Preferences } from "@/lib/preferences";
import { useState } from "react";
import type { DashboardDay } from "@/lib/dashboard";
import { charlestonDate, charlestonTime, compassLabel, type ForecastInterval } from "@/lib/forecast";
import type { LiveSession } from "@/lib/live/potential";
import { rank, type Session } from "@/lib/recommendations";
import { ScheduleFit } from "./schedule";
import { BoardAdvice } from "./surf-profile";
import { Explorer } from "./explorer";

const date = (day: DashboardDay) => charlestonDate.format(new Date(day.dateISO));
const time = (iso: string) => charlestonTime.format(new Date(iso));
const range = (s: Pick<Session, "startISO" | "endISO">) => `${time(s.startISO)} – ${time(s.endISO)}`;
const factorNames = {
  magnitude: "Offshore swell", waves: "Breaking waves", wind: "Wind", period: "Swell period", swell: "Swell direction", tide: "Tide",
};

function measurements(row: ForecastInterval) {
  const wind = row.windMph === 0 ? "Calm" : `${compassLabel(row.windFromDeg!)} · ${row.windMph} mph`;
  return [
    { label: "Waves", value: row.breakingWaveFt!.join("–") + " ft" },
    { label: "Swell", value: `${compassLabel(row.swellFromDeg!)} · ${row.swellPeriodSeconds} s` },
    { label: "Wind", value: wind },
    { label: "Tide", value: row.tide },
  ] as const;
}

export function ScoreDetails({ session, preferences }: { session: Session | LiveSession; preferences: Preferences }) {
  const weakest = Math.round(session.weakestShare * 100);
  return (
    <details className="reason text-sm">
      <summary className="cursor-pointer py-4 text-base font-semibold text-sea">Why this session?</summary>
      <div className="px-4 pb-5 sm:px-6">
        <ScheduleFit preferences={preferences} session={session} />
        <p>Scores are out of 100. Points reflect each factor’s weight and time covered in the session.</p>
        <table className="my-4 w-full text-right tabular-nums">
          <caption className="sr-only">Time-weighted conditions for the recommended session</caption>
          <thead className="text-xs text-muted">
            <tr><th className="text-left">Factor</th><th>Score</th><th>Weight</th><th>Points</th></tr>
          </thead>
          <tbody>
            {session.factors.map(({ factor, score, weight, points }) => (
              <tr key={factor}>
                <th scope="row" className="text-left font-medium">{factorNames[factor]}</th>
                <td>{score.toFixed(1)}</td><td>{Math.round(weight * 100)}%</td><td>{points.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>Session score <strong>{session.conditionScore.toFixed(1)}/100</strong> · {100 - weakest}% from the
          average ({session.averageScore.toFixed(1)}) and {weakest}% from the lowest interval ({session.minimumScore.toFixed(1)}).</p>
        <p className="mt-2 text-muted">These provisional rules compare conditions for each break. They cannot assess safety, forecast confidence or personal fit.</p>
      </div>
    </details>
  );
}

function emptyTitle(day?: DashboardDay) {
  if (day?.scheduleMiss) return "No schedule match";
  return day?.status === "no-favorable-window" ? "No favorable window" : "Insufficient forecast data";
}

function FeaturedWindow({ day, preferences }: { day: DashboardDay; preferences: Preferences }) {
  const s = day.featured;
  if (!s) return (
    <section className="py-8">
      <h1 className="mt-0">{emptyTitle(day)}</h1>
      <p>{date(day)} · {day.message}</p>
    </section>
  );
  return (
    <>
      <section>
        <div>
          <h1>{day.featuredName}</h1>
          <p className="session-time">{range(s)} ET</p>
          <p className="session-date">{date(day)} · {s.durationMinutes} min{preferences.scheduled && " · Fits my schedule"}</p>
          {(s.startISO !== s.windowStartISO || s.endISO !== s.windowEndISO) &&
            <p className="mt-1 text-sm text-muted">Favorable window · {time(s.windowStartISO)} – {time(s.windowEndISO)} ET</p>}
          <p className="mt-4">{s.explanation}</p>
        </div>
        <div className="rating">
          <span>General suitability</span>
          <strong>{Math.round(s.conditionScore)}<small>/100</small></strong>
        </div>
        <div className="conditions">
          <p>Conditions at {time(s.startISO)} ET</p>
          <dl>{measurements(s.intervals[0]).map(({ label, value }) =>
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </div>
      </section>
      <BoardAdvice profile={preferences.profile} intervals={s.intervals} />
      <ScoreDetails key={day.key} session={s} preferences={preferences} />
    </>
  );
}

export function ComparisonToggle({ optimized, setOptimized }: {
  optimized: boolean; setOptimized: (value: boolean) => void;
}) {
  return (
    <div role="group" aria-label="Comparison time" className="switch">
      {["Same time", "Best per break"].map((label, index) => (
        <button key={label} type="button" aria-pressed={optimized === Boolean(index)}
          onClick={() => setOptimized(Boolean(index))}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Comparison({ day }: { day: DashboardDay }) {
  const [optimized, setOptimized] = useState(false);
  const sameTime = Boolean(day.comparisonTime) && !optimized;
  return (
    <section className="mt-8">
      <div className="section-heading">
        <h2>Compare breaks</h2>
        {day.comparisonTime && (
          <ComparisonToggle optimized={optimized} setOptimized={setOptimized} />
        )}
      </div>
      <p className="mb-3 text-sm text-muted" aria-live="polite">
        {date(day)} · {sameTime && day.comparisonTime
          ? `${time(day.comparisonTime)} ET` : "Eastern time"}
      </p>
      {day.incomplete && <p className="mb-3 text-sm font-semibold">Incomplete comparison · Some forecast data is unavailable.</p>}
      <div className="border-y border-line">
        {sameTime && <div aria-hidden="true" className="comparison hidden bg-mist text-sm text-muted md:grid">
          <span>Break</span><span>Waves</span><span>Swell</span><span>Wind</span><span>Tide</span>
        </div>}
        {day.comparisons.map(({ spot, snapshot, best, issue, unavailable }) => (
          <div key={spot.id} className={sameTime ? "comparison grid text-[15px]" : "comparison session-row grid"}>
            <h3 className="col-span-2 font-semibold md:col-span-1">{spot.name}</h3>
            {sameTime && snapshot && (
              <dl className="contents">
                {measurements(snapshot).map(({ label, value }) => (
                  <div key={label}>
                    <dt className="text-xs text-muted md:sr-only">{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {sameTime && !snapshot && <p className="col-span-2 text-sm md:col-span-4">{issue}</p>}
            {!sameTime && best && (
              <>
                <p className="col-span-2 flex flex-wrap items-center gap-2 font-medium md:col-span-1">
                  {range(best)} <strong className="text-sea">{Math.round(best.conditionScore)}/100</strong>
                </p>
                <p className="col-span-2 text-sm text-muted md:col-span-1">{best.explanation}</p>
              </>
            )}
            {!sameTime && !best && <p className="col-span-2 text-sm text-muted">{unavailable}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

export function Dashboard({ days, preferences }: { days: DashboardDay[]; preferences: Preferences }) {
  const [selected, setSelected] = useState(() => {
    const best = days.flatMap((day) => day.featured ?? []).sort(rank)[0];
    return Math.max(0, days.findIndex((day) => day.featured === best));
  });
  const day = days[selected];
  if (!day) return (
    <section className="py-8">
      <h1 className="text-3xl font-semibold">{emptyTitle()}</h1>
      <p>No dated intervals are available to compare breaks or recommend a session.</p>
    </section>
  );
  return (
    <>
      <section aria-label="Surf windows" className="strip">
        {days.map((item, index) => (
          <button key={item.key} type="button" aria-pressed={selected === index}
            aria-label={[date(item), item.featured ? range(item.featured) : emptyTitle(item), item.featuredName].filter(Boolean).join(", ")}
            onClick={() => setSelected(index)}>
            <span>{date(item)}</span>
            <strong>{item.featured ? range(item.featured).replaceAll(" AM", "\u00a0AM").replaceAll(" PM", "\u00a0PM") : emptyTitle(item)}</strong>
            {item.featured && <span className="day-break">{item.featuredName}</span>}
          </button>
        ))}
      </section>
      <Explorer key={day.key} series={day.comparisons} session={day.featured} preferences={preferences}>
        <div aria-live="polite"><FeaturedWindow day={day} preferences={preferences} /></div>
        <p className="mt-3 text-sm text-muted">Sessions require daylight. Check conditions and hazards at the break.</p>
      </Explorer>
      <Comparison day={day} />
    </>
  );
}

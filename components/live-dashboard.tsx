"use client";

import type { Preferences } from "@/lib/preferences";
import { useState } from "react";
import { charlestonDate, charlestonDay, charlestonZone, compassLabel } from "@/lib/forecast";
import type { LiveInterval } from "@/lib/live/pipeline";
import type { LiveDashboardData, LiveSession } from "@/lib/live/potential";
import { spots, type SpotId } from "@/lib/spots";
import { ComparisonToggle, ScoreDetails } from "./dashboard";
import { BoardAdvice } from "./surf-profile";
import { Explorer } from "./explorer";
import { OpenMeteoCredit } from "./forecast-credit";

type Day = LiveDashboardData["days"][number];
const clock = new Intl.DateTimeFormat("en-US", {
  timeZone: charlestonZone, hour: "numeric", timeZoneName: "short",
});
const fullClock = new Intl.DateTimeFormat("en-US", {
  timeZone: charlestonZone, hour: "numeric", minute: "2-digit", timeZoneName: "short",
});
const time = (iso: string) => clock.format(Date.parse(iso)).replaceAll(" ", "\u00a0");
const date = (iso: string) => charlestonDate.format(Date.parse(iso));
const stamp = (iso: string | null) => iso ? date(iso) + " " + fullClock.format(Date.parse(iso)) : "unavailable";
const name = (id: SpotId) => spots.find((s) => s.id === id)!.name;
const direction = (n: number | null) => n === null ? "—" : compassLabel(n);
const feet = (n: number | null) => n === null ? "—" : n.toFixed(1) + " ft";
const period = (n: number | null) => n === null ? "—" : n.toFixed(1) + " s";

function range(start: string, end: string, compact = false) {
  const crossesDay = charlestonDay.format(Date.parse(start)) !== charlestonDay.format(Date.parse(end));
  if (compact && crossesDay) return time(start) + " – " + time(end) + " (+1 day)";
  return time(start) + " – " + (crossesDay ? date(end) + " " : "") + time(end);
}

function readings(row: LiveInterval) {
  return [
    { label: "Offshore swell", value: feet(row.offshoreSwellFt) },
    { label: "From · period", value: direction(row.swellFromDeg) + " · " + period(row.swellPeriodSeconds) },
    { label: "Wind", value: row.windMph === null ? "—" : row.windMph === 0 ? "Calm" :
      direction(row.windFromDeg) + " · " + Math.round(row.windMph) + " mph" },
    { label: "Tide proxy", value: row.tide ?? "—" },
  ] as const;
}

function Context({ row }: { row: LiveInterval }) {
  return (
    <details className="mt-2 text-sm text-muted">
      <summary className="cursor-pointer font-semibold text-sea">Other wave components<span className="sr-only"> at {name(row.spotId)}</span></summary>
      <p>Secondary swell · {feet(row.secondarySwellFt)} · {direction(row.secondarySwellFromDeg)} · {period(row.secondarySwellPeriodSeconds)}</p>
      <p>Wind waves · {feet(row.windWaveFt)} · {direction(row.windWaveFromDeg)} · {period(row.windWavePeriodSeconds)}</p>
    </details>
  );
}

function Opportunity({ session: s, preferences }: { session: LiveSession; preferences: Preferences }) {
  return (
    <>
      <section>
        <div>
          <h1>{name(s.spotId)}</h1>
          <p className="session-time">{range(s.startISO, s.endISO)}</p>
          <p className="session-date">{date(s.startISO)} · {s.durationMinutes / 60} hr{preferences.scheduled && " · Fits my schedule"}</p>
          {(s.startISO !== s.windowStartISO || s.endISO !== s.windowEndISO) &&
            <p className="mt-1 text-sm text-muted">Full window · {date(s.windowStartISO)} {range(s.windowStartISO, s.windowEndISO)}</p>}
          <p className="mt-4">{s.explanation}</p>
        </div>
        <div className="rating"><span>Offshore Surf Potential</span><strong>{s.label}</strong></div>
        <div className="conditions">
          <p>At {time(s.startISO)}</p>
          <dl>{readings(s.first).map(({ label, value }) =>
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <p className="conditions-credit"><OpenMeteoCredit /></p>
        </div>
      </section>
      <BoardAdvice profile={preferences.profile} intervals={s.intervals} />
      <ScoreDetails key={s.startISO} session={s} preferences={preferences} />
    </>
  );
}

function Comparison({ day }: { day: Day }) {
  const [optimized, setOptimized] = useState(false);
  const [at, setAt] = useState(day.featured?.startISO ?? day.overall?.startISO ?? day.starts[0]);
  return (
    <section className="mt-8">
      <div className="section-heading">
        <h2>Compare breaks</h2>
        <ComparisonToggle optimized={optimized} setOptimized={setOptimized} />
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <div className="flex flex-wrap items-center gap-2">
          {date(day.starts[0])}
          {!optimized && (
            <label>Compare at <select className="border border-line bg-white p-2 font-semibold text-sea"
              value={at} onChange={(e) => setAt(e.target.value)}>
              {day.starts.map((t) => <option key={t} value={t}>{time(t)}</option>)}
            </select></label>
          )}
        </div>
        <OpenMeteoCredit />
      </div>
      <div className="border-y border-line" aria-live="polite">
        {day.comparisons.map(({ spot, hours, best, incomplete, shared, scheduleMiss }) => {
          const reading = hours.find((h) => h.row.startISO === at);
          return (
            <div key={spot.id} className="grid gap-3 border-line p-5 not-first:border-t md:grid-cols-[1fr_2fr]">
              <div>
                <h3 className="font-semibold">{spot.name}</h3>
                {shared.length > 0 && <p className="text-xs text-muted">Shares marine cell with {shared.map(name).join(", ")}</p>}
              </div>
              {optimized ? best ? (
                <div>
                  <strong className="text-sea">{best.label}</strong> · {range(best.startISO, best.endISO)}
                  <p className="text-sm text-muted">{best.explanation}</p>
                </div>
              ) : <p>{scheduleMiss ? "No schedule match" : incomplete ? "Insufficient data" : "No favorable window"}</p> : reading ? (
                <div>
                  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {readings(reading.row).map(({ label, value }) => (
                      <div key={label}><dt className="text-xs text-muted">{label}</dt><dd>{value}</dd></div>
                    ))}
                  </dl>
                  <p className="mt-2 text-sm"><strong className="text-sea">{reading.label}</strong> · {reading.explanation}</p>
                  {!reading.available && <p className="text-sm text-muted">{reading.daylight ? "Outside my schedule" : "Outside full daylight hours"} · Forecast only</p>}
                  <Context row={reading.row} />
                </div>
              ) : <p>Insufficient data</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Sources({ data }: { data: LiveDashboardData }) {
  const limited = data.sources.some(({ marine, wind, tide }) =>
    [marine, wind, tide].some((source) => source.status !== "fresh"));
  return (
    <section className="mt-4 text-sm text-muted">
      <p>Forecast checked {stamp(data.asOfISO)}{limited && " · Some sources limited"}</p>
      <details className="mt-2">
        <summary className="cursor-pointer font-semibold text-sea">Sources and forecast details</summary>
        <p className="mt-2">MFWAM’s three-hour model is interpolated hourly. Only fresh primary swell and wind qualify.
          Shared marine cells use the same offshore forecast. Small ranking differences may be insignificant.</p>
        <p className="mt-2">Tide, secondary swell and wind waves are context only.
          Folly River timings may differ from the beach. Both IOP breaks use the pier.</p>
        {data.sources.map(({ spotId, marine, wind, tide }) => (
          <div key={spotId} className="mt-3">
            <p className="font-semibold">{name(spotId)}</p>
            <p>MFWAM · {marine.status} · cell {marine.grid?.join(", ") ?? "unknown"} · latest run {stamp(marine.updatedISO)} · retrieved {stamp(marine.retrievedISO)}</p>
            <p>NWS {wind.requestedGrid} · {wind.status} · updated {stamp(wind.updatedISO)} · retrieved {stamp(wind.retrievedISO)}</p>
            <p>CO-OPS {tide.station} · {tide.status} · retrieved {stamp(tide.retrievedISO)}</p>
            {[marine, wind, tide].map((source) => source.error && (
              <p key={source.provider}>{source.provider} · {source.error}{source.retryISO && " · Retry after " + stamp(source.retryISO)}</p>
            ))}
          </div>
        ))}
        <p className="mt-3 [&_a]:underline">
          <OpenMeteoCredit /> · <a href="https://open-meteo.com/en/licence">CC BY 4.0 and provider credits</a> ·
          Météo-France MFWAM · Generated using <a href="https://doi.org/10.48670/moi-00017">E.U. Copernicus Marine Service information</a> ·
          NOAA <a href="https://www.weather.gov/">NWS</a> and <a href="https://tidesandcurrents.noaa.gov/">CO-OPS</a>
        </p>
        <p className="mt-2">Between Swells converts units, aligns hours and derives tide stages and provisional offshore rankings ({data.method}).</p>
      </details>
    </section>
  );
}

export function LiveDashboard({ data, preferences }: { data: LiveDashboardData; preferences: Preferences }) {
  const [selected, setSelected] = useState(data.bestDay ?? data.days[0]?.key);
  const day = data.days.find((d) => d.key === selected);
  if (!day) return <h1>Insufficient data for a live comparison</h1>;
  return (
    <>
      <section aria-label="Surf windows · Next 72 hours" className="strip live-strip">
        {data.days.map(({ key, starts, featured, incomplete, scheduleMiss }) => {
          const label = featured ? range(featured.startISO, featured.endISO, true) :
            scheduleMiss ? "No schedule match" : incomplete ? "Insufficient data" : "No favorable window";
          const breakName = featured && name(featured.spotId);
          return (
            <button key={key} type="button" aria-pressed={key === selected}
              aria-label={[date(starts[0]), label, breakName].filter(Boolean).join(", ")}
              onClick={() => setSelected(key)}>
              <span>{date(starts[0])}</span>
              <strong>{label}</strong>
              {breakName && <span className="day-break">{breakName}</span>}
            </button>
          );
        })}
      </section>
      <Explorer key={"explorer-" + day.key} live preferences={preferences} session={day.featured}
        series={day.comparisons.map(({ spot, hours }) => ({ spot, readings: hours }))}>
        <div aria-live="polite">
          {day.featured ? <Opportunity preferences={preferences} session={day.featured} /> :
            <section className="py-8">
              <h1 className="mt-0">{day.scheduleMiss ? "No schedule match" : day.incomplete ? "Insufficient data" : "No favorable window"}</h1>
              <p>{date(day.starts[0])} · {day.scheduleMiss ? "Try different hours or a shorter session." :
                day.incomplete ? "Swell or wind data is missing or outdated." :
                "Daylight conditions did not qualify for a " + data.durationMinutes + "-minute session."}</p>
            </section>}
        </div>
        <p className="mt-3 text-sm text-muted">Breaking surf height is unknown. Sessions require daylight. Check conditions and hazards at the break.</p>
        {day.incomplete && <p className="mt-2 text-sm font-semibold">Some hours or breaks cannot be scored.</p>}
        <Sources data={data} />
      </Explorer>
      <Comparison key={day.key} day={day} />
    </>
  );
}

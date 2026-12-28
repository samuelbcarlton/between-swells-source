"use client";

import { CoastalChart } from "./coastal-chart";
import { OpenMeteoCredit } from "./forecast-credit";
import { useState, type ReactNode } from "react";
import { bearingText, timeline, type Reading, type SessionWindow } from "@/lib/explorer";
import { charlestonDate, charlestonZone } from "@/lib/forecast";
import type { Preferences } from "@/lib/preferences";
import { provisionalRules, spots, type SurfSpot } from "@/lib/spots";

const clock = new Intl.DateTimeFormat("en-US", {
  timeZone: charlestonZone, hour: "numeric", minute: "2-digit", timeZoneName: "short",
});
const time = (iso: string) => clock.format(Date.parse(iso));
type Series = { spot: SurfSpot; readings: Reading[] };
type Props = {
  children: ReactNode;
  series: Series[];
  session: SessionWindow | null;
  preferences: Preferences;
  live?: boolean;
};

function Compass({ spot, wind, swell }: { spot: SurfSpot; wind: number | null; swell: number | null }) {
  const rule = provisionalRules[spot.id];
  return (
    <div className="compass">
      <h3>Swell compass</h3>
      <svg viewBox="-124 -124 248 248" aria-hidden="true" stroke="currentColor" fill="none">
        <circle r="98" strokeWidth=".6" />
        <circle r="84" strokeOpacity=".6" strokeWidth=".5" />
        <circle r="54" strokeDasharray="1 4" />
        {Array.from({ length: 120 }, (_, i) =>
          <path key={i} transform={`rotate(${i * 3})`} d={`M0 -98V${i % 15 === 0 ? -12 : i % 5 === 0 ? -85 : -94}`}
            strokeWidth={i % 5 === 0 ? 1 : .6} opacity={i % 15 === 0 ? .35 : .85} />)}
        {["N", "E", "S", "W"].map((label, i) => (
          <text key={label} transform={`rotate(${90*i}) translate(0 -111) rotate(${-90*i})`}
            stroke="none" fill="currentColor" textAnchor="middle" y="5">{label}</text>
        ))}
        <path transform={`rotate(${rule.swellFromDeg})`} d="M-5 -99L0 -108L5 -99Z" fill="currentColor" />
        {swell !== null && <path transform={`rotate(${swell})`} fill="var(--foam)" stroke="none" d="M0 -94L-10 -4L0 -12L10 -4Z" />}
        {wind !== null && <path transform={`rotate(${wind})`} stroke="var(--sand)" strokeWidth="3" d="M0 0V-74M-7 -61L0 -75L7 -61" />}
        <circle r="6" fill="var(--atlantic)" strokeWidth="2" />
      </svg>
      <div className="bearings" aria-live="polite">
        <p>Swell from <b>{bearingText(swell)}</b></p>
        <p>Wind from <b>{bearingText(wind)}</b></p>
        <p>△ Exposure {bearingText(rule.swellFromDeg)}</p>
      </div>
    </div>
  );
}

export function Explorer({ children, series, session, preferences, live = false }: Props) {
  const [id, setId] = useState<string>(session?.spotId ?? series[0]?.spot.id);
  const [cursor, setCursor] = useState<string>();
  const selected = series.find((s) => s.spot.id === id);
  if (!selected) return children;
  const slots = timeline(selected.readings, preferences, session);
  const index = Math.max(0, slots.findIndex((s) => cursor ? s.startISO === cursor : s.recommended));
  const slot = slots[index];

  function select(next: string) {
    if (next === id) return;
    setId(next);
    setCursor(slot?.startISO);
  }

  return (
    <>
      <div className="spread">
        <div className="min-w-0">{children}</div>
        <CoastalChart selected={selected.spot.id} recommended={session?.spotId} select={select}
          reading={slot?.reading?.row} when={slot ? time(slot.startISO) : "No intervals"} />
      </div>
      <section className="instrument" aria-label="Session explorer">
        <div className="instrument-head">
          <h2>Session Explorer</h2>
          <select aria-label="Break to inspect" value={id} onChange={(e) => select(e.target.value)}>
            {spots.filter((spot) => series.some((s) => s.spot.id === spot.id)).map((spot) =>
              <option key={spot.id} value={spot.id}>{spot.name}</option>)}
          </select>
        </div>
        <Plot slots={slots} spot={selected.spot} scheduled={preferences.scheduled} live={live}
          index={index} setIndex={(next) => setCursor(slots[next].startISO)} />
      </section>
    </>
  );
}

function Plot({ slots, spot, scheduled, live, index, setIndex }: {
  slots: ReturnType<typeof timeline>; spot: SurfSpot; scheduled: boolean; live: boolean;
  index: number; setIndex: (index: number) => void;
}) {
  const slot = slots[index];
  if (!slot) return <p>No intervals available for this break.</p>;
  const row = slot.reading?.row;
  const score = slot.reading?.conditionScore;
  const metric = live ? "Offshore Surf Potential" : "Demo suitability";
  const status = !slot.daylight ? "Outside full daylight" : !slot.eligible ? "Outside schedule" :
    slot.recommended ? "Recommended session" : scheduled ? "Within schedule" : "Daylight";
  const value = score == null ? "Unscored" : Math.round(score) + "/100";
  const date = charlestonDate.format(Date.parse(slot.startISO));
  const when = date + " · " + time(slot.startISO);
  const height = live ? row?.offshoreSwellFt?.toFixed(1) : row?.breakingWaveFt?.join("–");
  const measurements = [
    [live ? "Offshore swell" : "Breaking waves", height ? height + " ft" : "Unknown"],
    ["Period", row?.swellPeriodSeconds != null ? Number(row.swellPeriodSeconds.toFixed(1)) + " s" : "Unknown"],
    ["Wind", row?.windMph == null ? "Unknown" : row.windMph === 0 ? "Calm" : Number(row.windMph.toFixed(1)) + " mph"],
    [live ? "Tide proxy" : "Tide", row?.tide ?? "Unknown"],
  ];
  return (
    <div className="plot">
      <div className="min-w-0">
        <div className="readout">
          <span>{date}</span><span>{metric} <b>{value}</b></span>
        </div>
        <div className="chart">
          {slots.map((s, i) => {
            const n = s.reading?.conditionScore;
            return <div key={s.startISO} aria-hidden="true" data-chosen={i === index} data-day={s.daylight}
              data-session={s.recommended} data-fit={scheduled && s.eligible}>
              {n == null ? "×" : <i style={{ height: n + "%" }} />}
            </div>;
          })}
          <input type="range" aria-label="Inspect forecast interval" min={0} max={slots.length - 1} disabled={slots.length === 1}
            aria-describedby="interval-instructions" aria-valuetext={`${when}, ${metric} ${value}, ${status}`} value={index}
            onChange={(e) => setIndex(e.target.valueAsNumber)} />
        </div>
        <p className="sr-only" id="interval-instructions">Use the arrow keys to move between intervals.</p>
        <div className="axis" aria-hidden="true">
          {[...new Set([0, Math.floor(slots.length / 2), slots.length - 1])].map((i) =>
            <span key={i}>{time(slots[i].startISO).replace(/:00| E[DS]T/g, "")}</span>)}
        </div>
        <div className="legend">
          <span>Daylight</span>{slots.some((s) => s.recommended) && <span data-session>Session</span>}
          {scheduled && <span data-hours>Daylight in schedule</span>}
          {slots.some((s) => s.reading?.conditionScore == null) && "× Unscored"}
        </div>
        <p className="interval">{time(slot.startISO)} – {time(slot.endISO)} · {status}{!row && " · No unique reading"}</p>
        <dl aria-live="polite">{measurements.map(([label, number]) =>
          <div key={label}><dt>{label}</dt><dd>{number}</dd></div>)}</dl>
      </div>
      <Compass spot={spot} swell={row?.swellFromDeg ?? null} wind={row?.windMph === 0 ? null : row?.windFromDeg ?? null} />
      <div className="instrument-note">
        <details>
          <summary className="content-center font-semibold">Reading the instruments</summary>
          <p>Select a bar or use arrow keys to inspect {live ? "hourly offshore" : "half-hour simulated"} conditions.
            Bearings point toward the source, clockwise from true north. Exposure is provisional. Wave shape is unknown.</p>
        </details>
        {live && <OpenMeteoCredit />}
      </div>
    </div>
  );
}

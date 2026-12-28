"use client";

import { useRef, useState } from "react";
import { charlestonDate, charlestonTime } from "@/lib/forecast";
import { defaultPreferences, durations, matchingWindow, sessionMinutes, validPreferences, type Preferences, type TimeWindow } from "@/lib/preferences";
import { rank, type Session } from "@/lib/recommendations";
import { spots } from "@/lib/spots";

function Windows({ label, value, change }: {
  label: string; value: TimeWindow[]; change: (windows: TimeWindow[]) => void;
}) {
  return (
    <fieldset className="min-w-0 bg-mist p-3">
      <legend className="font-semibold">{label}</legend>
      {!value.length && <p className="text-sm text-muted">Unavailable</p>}
      {value.map((w, index) => (
        <div key={index} className="mb-3 flex flex-wrap items-end gap-2">
          {(["start", "end"] as const).map((field) => (
            <label key={field} className="min-w-0 flex-1 text-sm max-[370px]:basis-full">
              {field === "start" ? "From" : "Until"}
              <input type="time" required aria-label={(field === "start" ? "From" : "Until") + " · " + label + " window " + (index + 1)}
                className="mt-1 block w-full min-w-0 border border-line bg-white px-1 py-2 text-base"
                value={w[field]} onChange={(e) => change(value.map((item, i) =>
                  i === index ? { ...item, [field]: e.target.value } : item))} />
            </label>
          ))}
          <button type="button" className="py-3 text-sm font-semibold text-sea max-sm:basis-full max-sm:text-left"
            aria-label={"Remove " + label + " window " + (index + 1)}
            onClick={() => change(value.filter((_, i) => index !== i))}>Remove</button>
        </div>
      ))}
      <button type="button" className="py-2 text-sm font-semibold text-sea" aria-label={"Add " + label + " window"}
        onClick={() => change([...value, { start: "", end: "" }])}>+ Add window</button>
    </fieldset>
  );
}

export function Schedule({ value, save, live }: {
  value: Preferences; save: (p: Preferences) => void; live: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState(false);
  const panel = useRef<HTMLDetailsElement>(null);
  function finish(p: Preferences) {
    setDraft(p);
    setError(false);
    save({ ...p, profile: value.profile });
    if (panel.current) {
      panel.current.open = false;
      panel.current.querySelector("summary")?.focus();
    }
  }
  const rounded = live && value.minutes && sessionMinutes(value, true) !== value.minutes;
  const description = (value.scheduled ? "Custom hours" : "Any daylight") + " · " + sessionMinutes(value, live) + " min" +
    (rounded ? " (rounded up from " + value.minutes + " min for Live)" : "");
  return (
    <details ref={panel} className="editor"
      onToggle={() => { setDraft(value); setError(false); }}>
      <summary aria-label={"My schedule, " + description} className="cursor-pointer font-semibold">
        My schedule
        <span className="ml-2 text-sm font-normal text-muted">{description}</span>
      </summary>
      <form className="space-y-4 px-4 pb-5" onSubmit={(event) => {
        event.preventDefault();
        const next = draft.scheduled ? draft : { ...value, scheduled: false, minutes: draft.minutes };
        if (!validPreferences(next)) { setError(true); return; }
        finish(next);
      }}>
        <p className="text-sm text-muted">Use Charleston time (ET). Settings are saved in this browser.</p>
        <div className="flex flex-wrap items-center gap-4">
          <label className="text-sm font-semibold">Session length
            <select className="ml-2 border border-line bg-white p-2 text-base" value={draft.minutes ?? ""}
              onChange={(e) => setDraft({ ...draft, minutes: durations.find((n) => n === Number(e.target.value)) ?? null })}>
              <option value="">Mode default</option>
              {durations.map((n) => <option key={n} value={n}>{n} minutes</option>)}
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-2 py-2 font-medium">
            <input className="size-5 accent-sea" type="checkbox" checked={draft.scheduled}
              onChange={(e) => setDraft({ ...draft, scheduled: e.target.checked })} />
            Limit to my availability
          </label>
        </div>
        <p className="text-sm text-muted">Demo starts at 90 minutes in half-hour slots. Live starts at 120 minutes and rounds up to full hours. Sessions require full daylight slots.</p>
        {draft.scheduled && <>
          <p className="text-sm">Windows repeat every weekday or weekend day. Remove all windows in a group to keep those days free.</p>
          <div className="grid gap-4 md:grid-cols-2">
            <Windows label="Weekdays" value={draft.weekdays} change={(weekdays) => setDraft({ ...draft, weekdays })} />
            <Windows label="Weekends" value={draft.weekends} change={(weekends) => setDraft({ ...draft, weekends })} />
          </div>
        </>}
        {error && <p role="alert" className="text-sm font-semibold text-red-800">Use same-day windows with the start before the end and no overlaps.</p>}
        <div className="flex flex-wrap gap-3">
          <button className="bg-sea px-4 py-3 font-semibold text-white">Apply schedule</button>
          <button type="button" className="rounded-xl px-2 py-3 font-semibold text-sea" onClick={() => finish(defaultPreferences)}>Reset to defaults</button>
        </div>
      </form>
    </details>
  );
}

function wallTime(hhmm: string) {
  const [h, m] = hhmm.split(":");
  return (Number(h) % 12 || 12) + ":" + m + (Number(h) < 12 ? " AM" : " PM");
}

export function ScheduleFit({ preferences, session }: {
  preferences: Preferences; session: Pick<Session, "startISO" | "endISO" | "durationMinutes">;
}) {
  if (!preferences.scheduled) return null;
  const window = matchingWindow(preferences, session);
  return window && (
    <p className="mb-3 font-medium">
      This {session.durationMinutes}-minute session fits your {wallTime(window.start)} – {wallTime(window.end)} ET
      window. Condition scores are independent of your schedule.
    </p>
  );
}

type PickSummary = Pick<Session, "spotId" | "startISO" | "endISO" | "conditionScore" | "minimumScore">;
type PlanDay = { featured: PickSummary | null; overall?: PickSummary | null };

function describe(pick?: PickSummary) {
  if (!pick) return "No qualifying session";
  const start = Date.parse(pick.startISO);
  return spots.find((spot) => spot.id === pick.spotId)?.name + " · " + charlestonDate.format(start) +
    " · " + charlestonTime.format(start) + " – " + charlestonTime.format(Date.parse(pick.endISO)) + " ET";
}

export function PlanSummary({ days }: { days: PlanDay[] }) {
  const overall = days.flatMap((d) => d.overall ?? []).sort(rank)[0];
  const match = days.flatMap((d) => d.featured ?? []).sort(rank)[0];
  return (
    <details className="reason mb-3 text-sm">
      <summary className="content-center font-semibold text-sea">Compare schedule with all daylight hours</summary>
      <div className="grid gap-2 pb-3 sm:grid-cols-2">
        <div><strong className="block">Best within my schedule</strong>{describe(match)}</div>
        <div><strong className="block">Best in daylight · same duration</strong>{describe(overall)}</div>
      </div>
    </details>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { liveDashboard, type Snapshot } from "@/lib/live/potential";
import { restorePreferences, scheduleAvailability, scheduleKey, sessionMinutes, storageKey, type Preferences } from "@/lib/preferences";
import { simulatedForecasts } from "@/lib/simulated";
import { dashboardDays } from "@/lib/dashboard";
import { ProfileEditor } from "./surf-profile";
import { Schedule, PlanSummary } from "./schedule";
import { Dashboard } from "./dashboard";
import { LiveDashboard } from "./live-dashboard";

function DemoView({ preferences }: { preferences: Preferences }) {
  const days = useMemo(() => dashboardDays(simulatedForecasts(), preferences), [preferences]);
  return (
    <>
      {preferences.scheduled && <PlanSummary days={days} />}
      <Dashboard days={days} preferences={preferences} />
    </>
  );
}

function LiveView({ preferences, openDemo }: { preferences: Preferences; openDemo: () => void }) {
  const [data, setData] = useState<Snapshot>();
  const [outdated, setOutdated] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const loading = !data && !error;

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/live", { signal: controller.signal, cache: "no-store" })
      .then((response) => {
        if (controller.signal.aborted) return;
        if (response.status === 429) {
          setError("Live requests are temporarily limited.");
          return;
        }
        if (!response.ok) throw new Error("Live forecast unavailable.");
        return response.json() as Promise<Snapshot>;
      })
      .then((result) => {
        if (!result || controller.signal.aborted) return;
        setOutdated(!(Date.parse(result.reviewISO) > Date.now()));
        setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Live forecast unavailable.");
      });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!data) return;
    const timer = setTimeout(() => setOutdated(true), Date.parse(data.reviewISO) - Date.now());
    return () => clearTimeout(timer);
  }, [data]);

  const plan = useMemo(() => data && liveDashboard(data, scheduleAvailability(preferences),
    sessionMinutes(preferences, true) / 60), [data, preferences]);
  const usable = plan?.days.some((day) => day.comparisons.some((comparison) =>
    comparison.hours.some((hour) => hour.conditionScore !== null)));
  let notice = error;
  if (outdated) notice = "Refresh to check forecast freshness.";
  else if (plan && !usable) {
    const rateLimited = plan.sources.some(({ marine, wind }) =>
      [marine, wind].some((source) => source.error === "HTTP 429"));
    notice = rateLimited ? "A forecast provider is temporarily limiting requests." : "Live data is too incomplete to rank sessions.";
  }

  function refreshForecast() {
    if (loading) return;
    setData(undefined);
    setOutdated(false);
    setError("");
    setRefresh((count) => count + 1);
  }

  return (
    <>
      <div className="live-actions">
        <div role="status">{loading ? "Checking offshore swell, wind and tide…" : notice}</div>
        <div className="flex flex-wrap gap-x-4">
          {notice && <button type="button" className="font-semibold text-sea underline" onClick={openDemo}>Open simulated Demo</button>}
          <button type="button" className="font-semibold text-sea underline aria-disabled:text-muted"
            aria-disabled={loading} onClick={refreshForecast}>Refresh forecast</button>
        </div>
      </div>
      {plan && !outdated && (
        <>
          {preferences.scheduled && <PlanSummary days={plan.days} />}
          <LiveDashboard key={scheduleKey(preferences)} data={plan} preferences={preferences} />
        </>
      )}
    </>
  );
}

function readSchedule() {
  try {
    return window.localStorage.getItem(storageKey);
  } catch {
    return undefined;
  }
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("schedule-change", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("schedule-change", notify);
  };
}

export function ForecastModes({ allowLive }: { allowLive: boolean }) {
  const stored = useSyncExternalStore(subscribe, readSchedule, () => null);
  const restored = useMemo(() => restorePreferences(stored), [stored]);
  const [temporary, setTemporary] = useState<Preferences>();
  const preferences = temporary ?? restored.preferences;
  const message = temporary ? "Could not save. Your changes apply only in this tab until reload." : restored.message;

  function save(next: Preferences) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      setTemporary(undefined);
      window.dispatchEvent(new Event("schedule-change"));
    } catch {
      setTemporary(next);
    }
  }

  const [live, setLive] = useState(allowLive);
  const demoButton = useRef<HTMLButtonElement>(null);

  function openDemo() {
    setLive(false);
    demoButton.current?.focus();
  }

  return (
    <>
      <header className="wrap">
        <div className="masthead">
          <div className="wordmark">Between <em>Swells</em></div>
          {allowLive && (
            <div role="group" aria-label="Forecast mode" className="switch">
              <button type="button" aria-pressed={live} onClick={() => setLive(true)}>Live</button>
              <button type="button" ref={demoButton} aria-pressed={!live} onClick={() => setLive(false)}>Demo</button>
            </div>
          )}
        </div>
        <div className="edition">
          <strong>{live ? "Live forecast" : "Simulated forecast · September 18–20, 2026"}</strong>
          <span>Charleston, SC · Eastern time</span>
        </div>
      </header>
      <main className="wrap pb-10">
        <div className="preferences">
          <Schedule value={preferences} save={save} live={live} />
          <ProfileEditor value={preferences.profile} save={(profile) => save({ ...preferences, profile })} />
        </div>
        {message && <p role="status" className="mb-3 text-sm font-semibold">{message}</p>}
        {live ? <LiveView preferences={preferences} openDemo={openDemo} /> :
          <DemoView key={scheduleKey(preferences)} preferences={preferences} />}
      </main>
    </>
  );
}

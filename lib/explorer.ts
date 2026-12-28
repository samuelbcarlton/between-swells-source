import { inDaylight } from "./availability.ts";
import type { Session } from "./recommendations.ts";
import { compassLabel } from "./forecast.ts";
import type { NormalizedInterval } from "./live/pipeline.ts";
import { scheduleAvailability, type Preferences } from "./preferences.ts";

export type Reading = { row: NormalizedInterval; conditionScore: number | null };
export type SessionWindow = Pick<Session, "spotId" | "startISO" | "endISO">;

export function bearingText(degrees: number | null) {
  if (degrees === null || !(degrees >= 0 && degrees < 360)) return "Unknown";
  return compassLabel(degrees) + " " + Number(degrees.toFixed(1)) + "°";
}

// Keep empty columns on the time axis. A gap or collision has no trustworthy reading.
export function timeline(readings: Reading[], preferences: Preferences, session: SessionWindow | null) {
  const sorted = readings.slice().sort((a, b) => a.row.startISO.localeCompare(b.row.startISO));
  if (!sorted.length) return [];
  const first = Date.parse(sorted[0].row.startISO);
  const last = Date.parse(sorted.at(-1)!.row.startISO);
  const step = (sorted[0].row.source === "live" ? 60 : 30) * 60_000;
  const eligible = scheduleAvailability(preferences);
  return Array.from({ length: 1 + (last - first) / step }, (_, i) => {
    const startISO = new Date(first + i * step).toISOString();
    const endISO = new Date(first + (i + 1) * step).toISOString();
    const matches = sorted.filter(({ row }) => row.startISO < endISO && row.endISO > startISO);
    const reading = matches.length === 1 && matches[0].row.startISO === startISO &&
      matches[0].row.endISO === endISO ? matches[0] : null;
    const slot = { spotId: sorted[0].row.spotId, startISO, endISO };
    return {
      ...slot, reading, daylight: inDaylight(slot), eligible: eligible(slot),
      recommended: !!reading && session?.spotId === slot.spotId &&
        session.startISO <= startISO && session.endISO >= endISO,
    };
  });
}

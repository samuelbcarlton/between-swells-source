import { emptyProfile, validProfile, type SurfProfile } from "./boards.ts";
import { inDaylight, type Availability } from "./availability.ts";
import { charlestonZone } from "./forecast.ts";

export type TimeWindow = { start: string; end: string };
export const durations = [60, 90, 120, 150, 180, 240] as const;
type Schedule = {
  scheduled: boolean;
  minutes: typeof durations[number] | null;
  weekdays: TimeWindow[];
  weekends: TimeWindow[];
};

export type Preferences = Schedule & { version: 2; profile: SurfProfile };

export const defaultPreferences: Preferences = {
  version: 2, profile: emptyProfile, scheduled: false, minutes: null,
  weekdays: [{ start: "07:00", end: "10:00" }],
  weekends: [{ start: "08:00", end: "12:00" }],
};

const time = /^([01]\d|2[0-3]):[0-5]\d$/;
function validWindows(value: unknown): value is TimeWindow[] {
  if (!Array.isArray(value)) return false;
  const sorted: TimeWindow[] = [];
  for (const item of value) {
    if (!item || typeof item.start !== "string" || typeof item.end !== "string" ||
        !time.test(item.start) || !time.test(item.end) || item.start >= item.end) return false;
    sorted.push(item);
  }
  sorted.sort((a, b) => a.start.localeCompare(b.start));
  return sorted.every((item, i) => !i || sorted[i - 1].end <= item.start);
}

function validSchedule(value: unknown): value is Schedule {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<Preferences>;
  return typeof p.scheduled === "boolean" &&
    (p.minutes === null || (p.minutes !== undefined && durations.includes(p.minutes))) &&
    validWindows(p.weekdays) && validWindows(p.weekends);
}

export function validPreferences(value: unknown): value is Preferences {
  return validSchedule(value) && "version" in value && value.version === 2 &&
    "profile" in value && validProfile(value.profile);
}

export function scheduleKey({ scheduled, minutes, weekdays, weekends }: Schedule) {
  return JSON.stringify([scheduled, minutes, weekdays, weekends]);
}

export const storageKey = "between-swells.schedule";

export function restorePreferences(stored: string | null | undefined) {
  if (stored === undefined) {
    return { preferences: defaultPreferences, message: "Storage unavailable. Changes apply only in this tab." };
  }
  if (stored === null) return { preferences: defaultPreferences, message: "" };
  try {
    const parsed: unknown = JSON.parse(stored);
    if (validPreferences(parsed)) return { preferences: parsed, message: "" };
    if (validSchedule(parsed) && "version" in parsed && (parsed.version === 1 || parsed.version === 2)) {
      const { scheduled, minutes, weekdays, weekends } = parsed;
      const preferences = { ...defaultPreferences, scheduled, minutes, weekdays, weekends };
      return { preferences, message: parsed.version === 1 ? "" : "Invalid profile. Your schedule was preserved." };
    }
    if (parsed && typeof parsed === "object" && "version" in parsed && parsed.version === 2 &&
        "profile" in parsed && validProfile(parsed.profile) &&
        (parsed.profile.boards.length || parsed.profile.experience || parsed.profile.stance || parsed.profile.preferredWaves)) {
      return { preferences: { ...defaultPreferences, profile: parsed.profile }, message: "Invalid schedule. Using daylight defaults." };
    }
  } catch {
    // Older or damaged settings should never prevent loading the forecast.
  }
  return { preferences: defaultPreferences, message: "Saved settings were invalid or outdated. Using daylight defaults." };
}

export function sessionMinutes(p: Preferences, live: boolean) {
  if (p.minutes === null) return live ? 120 : 90;
  return live ? Math.ceil(p.minutes / 60) * 60 : p.minutes;
}

const local = new Intl.DateTimeFormat("en-GB", {
  timeZone: charlestonZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function clock(iso: string) {
  const parts = local.formatToParts(Date.parse(iso));
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return { weekend: ["Sat", "Sun"].includes(get("weekday")), time: get("hour") + ":" + get("minute") };
}

// Touching windows form a single continuous availability period.
function continuous(windows: TimeWindow[]) {
  const result: TimeWindow[] = [];
  for (const w of [...windows].sort((a, b) => a.start.localeCompare(b.start))) {
    const previous = result.at(-1);
    if (previous?.end === w.start) previous.end = w.end;
    else result.push({ ...w });
  }
  return result;
}

type Period = { startISO: string; endISO: string };

export function matchingWindow(p: Preferences, row: Period) {
  const start = clock(row.startISO);
  const end = clock(row.endISO);
  const windows = continuous(start.weekend ? p.weekends : p.weekdays);
  return windows.find((w) => w.start <= start.time && end.time <= w.end);
}

export function scheduleAvailability(p: Preferences): Availability {
  if (!validPreferences(p)) throw new RangeError("Invalid schedule");
  if (!p.scheduled) return inDaylight;
  return (row) => inDaylight(row) && Boolean(matchingWindow(p, row));
}

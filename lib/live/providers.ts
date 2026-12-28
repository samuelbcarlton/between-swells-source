export const hour = 3_600_000;
export const iso = (ms: number) => new Date(ms).toISOString();

function requireValid(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

function record(value: unknown) {
  requireValid(value && typeof value === "object" && !Array.isArray(value), "Invalid object");
  return value as Record<string, unknown>;
}

function list(value: unknown) {
  requireValid(Array.isArray(value), "Expected array");
  return value as unknown[];
}

// Reject calendar rollover as well as zone-less NWS timestamps.
function instant(value: unknown) {
  requireValid(typeof value === "string" &&
    /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d:[0-5]\d(Z|[+-]\d\d:\d\d)$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    iso(Date.parse(value.slice(0, 10))).startsWith(value.slice(0, 10)), "Invalid timestamp");
  return Date.parse(value);
}

function gmt(value: unknown, separator: string) {
  requireValid(typeof value === "string" && value.length === 16 && value[10] === separator,
    "Expected GMT minute");
  return instant(value.replace(" ", "T") + ":00Z");
}

type Unit = "m" | "°" | "s" | "km/h";
function measure(value: unknown, unit: Unit, field: string, invalid: string[]) {
  if (value == null) return null;
  if (typeof value !== "number" || !Number.isFinite(value / 0.3048) || value < 0 ||
    (unit === "s" && value === 0) || (unit === "°" && value > 360)) {
    invalid.push(field);
    return null;
  }
  if (unit === "°") return value % 360;
  if (unit === "m") return value / 0.3048;
  if (unit === "km/h") return value / 1.609344;
  return value;
}

const fields = {
  offshoreSignificantWaveFt: ["wave_height", "m"],
  offshoreSwellFt: ["swell_wave_height", "m"],
  swellFromDeg: ["swell_wave_direction", "°"],
  swellPeriodSeconds: ["swell_wave_period", "s"],
  secondarySwellFt: ["secondary_swell_wave_height", "m"],
  secondarySwellFromDeg: ["secondary_swell_wave_direction", "°"],
  secondarySwellPeriodSeconds: ["secondary_swell_wave_period", "s"],
  windWaveFt: ["wind_wave_height", "m"],
  windWaveFromDeg: ["wind_wave_direction", "°"],
  windWavePeriodSeconds: ["wind_wave_period", "s"],
} as const;
export const marineFields = Object.values(fields).map(([name]) => name).join(",");

export function marineRun(body: unknown) {
  const meta = record(body);
  const run = meta.last_run_initialisation_time;
  requireValid(meta.temporal_resolution_seconds === 10800 && typeof run === "number" &&
    Number.isSafeInteger(run) && run > 0 && Number.isFinite(new Date(run * 1000).getTime()), "Invalid MFWAM metadata");
  return run * 1000;
}

function coordinate(value: unknown, limit: number) {
  requireValid(typeof value === "number" && Math.abs(value) <= limit, "Invalid coordinate");
  return value;
}

export function marineCell(body: unknown, index: number) {
  const data = record(list(body)[index]);
  requireValid((data.location_id ?? 0) === index && data.utc_offset_seconds === 0 &&
    data.timezone === "GMT", "Unexpected marine location or zone");
  const grid = [coordinate(data.latitude, 90), coordinate(data.longitude, 180)] as const;
  const units = record(data.hourly_units);
  const hourly = record(data.hourly);
  requireValid(units.time === "iso8601", "Invalid time unit");
  const times = new Map<number, number>();
  let previous = -Infinity;
  for (const entry of list(hourly.time)) {
    const time = gmt(entry, "T");
    requireValid(time % hour === 0 && time > previous, "Invalid marine timeline");
    times.set(time, times.size);
    previous = time;
  }
  requireValid(times.size && Array.isArray(hourly.wave_height), "Missing marine series");
  return {
    grid,
    at(time: number, invalid: string[]) {
      const row = times.get(time);
      const values = {} as Record<keyof typeof fields, number | null>;
      for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
        const [name, unit] = fields[key];
        const column = hourly[name];
        values[key] = null;
        if (row === undefined || column === undefined) continue;
        if (!Array.isArray(column) || column.length !== times.size || units[name] !== unit) {
          invalid.push(key);
          continue;
        }
        values[key] = measure(column[row], unit, key, invalid);
      }
      return values;
    },
  };
}

function windSeries(raw: unknown, unit: string) {
  if (raw == null) return [];
  const series = record(raw);
  requireValid(series.uom === unit, "Unexpected wind unit");
  let end = -Infinity;
  return list(series.values).map((entry) => {
    const { validTime, value } = record(entry);
    requireValid(typeof validTime === "string", "Missing wind interval");
    const match = /^([^/]+)\/P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(validTime);
    requireValid(match && !validTime.endsWith("T"), "Invalid wind interval");
    const [, timestamp, days = 0, hours = 0, minutes = 0, seconds = 0] = match;
    const start = instant(timestamp);
    requireValid(start >= end, "Overlapping wind intervals");
    end = start + (+days * 24 + +hours) * hour + +minutes * 60000 + +seconds * 1000;
    requireValid(end > start && Number.isFinite(new Date(end).getTime()), "Invalid wind duration");
    return { start, end, value };
  });
}

export function windGrid(body: unknown, expected: string) {
  const data = record(body);
  const p = record(data.properties);
  const grid = p.gridId + "/" + p.gridX + "," + p.gridY;
  requireValid(grid === expected && (p.windSpeed || p.windDirection), "Unexpected NWS grid");
  const geometry = record(data.geometry);
  requireValid(geometry.type === "Polygon", "Missing grid polygon");
  const polygon = list(list(geometry.coordinates)[0]).map((point) => {
    const [lon, lat] = list(point);
    return [coordinate(lon, 180), coordinate(lat, 90)] as const;
  });
  requireValid(polygon.length >= 4, "Invalid grid polygon");
  const speeds = windSeries(p.windSpeed, "wmoUnit:km_h-1");
  const directions = windSeries(p.windDirection, "wmoUnit:degree_(angle)");
  return {
    grid, polygon, updated: instant(p.updateTime),
    at(time: number, invalid: string[]) {
      function sample(series: typeof speeds, field: string, unit: Unit) {
        const span = series.find(({ start, end }) => start <= time && end >= time + hour);
        if (!span) return { value: null, validity: null };
        return {
          value: measure(span.value, unit, field, invalid),
          validity: { startISO: iso(span.start), endISO: iso(span.end) },
        };
      }
      const speed = sample(speeds, "windMph", "km/h");
      const direction = sample(directions, "windFromDeg", "°");
      return {
        windMph: speed.value, windFromDeg: direction.value,
        speedValidity: speed.validity, directionValidity: direction.validity,
      };
    },
  };
}

export type Turn = { timeISO: string; type: "High" | "Low"; heightFtMLLW: number | null };

export function tideEvents(body: unknown) {
  const predictions = list(record(body).predictions);
  requireValid(predictions.length, "Missing tide predictions");
  let previous = -Infinity;
  return predictions.map((item) => {
    const { t, v, type } = record(item);
    const time = gmt(t, " ");
    requireValid(time > previous && (type === "H" || type === "L"), "Invalid tide event");
    previous = time;
    requireValid(v == null || (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) &&
      Number.isFinite(Number(v))), "Invalid tide height");
    const event: Turn = {
      timeISO: iso(time), type: type === "H" ? "High" : "Low",
      heightFtMLLW: v == null ? null : Number(v),
    };
    return { time, event };
  });
}

export function tideAt(events: ReturnType<typeof tideEvents>, time: number, invalid: string[]) {
  const index = events.findIndex((item) => item.time >= time);
  const next = events[index];
  const prev = events[index - 1];
  if (next?.time === time) return next.event.type;
  if (!prev || !next || next.time - prev.time > 9 * hour) return null;
  if (prev.event.type === next.event.type) {
    invalid.push("tide");
    return null;
  }
  return prev.event.type === "Low" ? "Rising" : "Falling";
}

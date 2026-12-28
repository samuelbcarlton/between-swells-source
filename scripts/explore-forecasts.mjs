// Read-only provider probes. Node 26, no keys. See docs/forecast-sources.md.
const anchors = {
  washout: [32.6737, -79.9002],
  "folly-pier": [32.6552, -79.9398],
  "56th": [32.8027, -79.7412],
  "iop-pier": [32.7833, -79.7850],
};
const ids = Object.keys(anchors);
const now = new Date();
const day = (offset) => new Date(now.getTime() + offset * 86400000)
  .toISOString().slice(0, 10).replaceAll("-", "");
const log = { retrievedUTC: now.toISOString(), anchors, requests: {} };

const limited = new Set();
async function get(name, endpoint, params = {}) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params).toString();
  const record = log.requests[name] = { url: url.href };
  if (limited.has(url.origin)) {
    record.error = "Skipped after rate limit";
    console.error(name, record.error);
    return null;
  }
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "BetweenSwells/3A (https://between-swells.vercel.app)" },
      signal: AbortSignal.timeout(20000),
    });
    record.status = response.status;
    if (response.status === 429) limited.add(url.origin);
    record.date = response.headers.get("date");
    record.body = await response.json();
    if (response.ok && !record.body.error) return record.body;
    const error = record.body.error;
    record.error = typeof error === "string" ? error :
      error?.message ?? record.body.reason ?? record.body.detail ?? "Request failed";
  } catch (error) {
    record.error = error.message;
  }
  console.error(name, record.status, record.error);
  return null;
}

function locations(offshore) {
  return Object.values(anchors).map(([lat, lon]) => [
    (lat - (offshore ? 0.04 : 0)).toFixed(4), (lon + (offshore ? 0.03 : 0)).toFixed(4),
  ]);
}

function batch(points) {
  return { latitude: points.map(([lat]) => lat).join(","), longitude: points.map(([, lon]) => lon).join(",") };
}

const offshorePoints = locations(true);
await get("depth", "https://api.opentopodata.org/v1/etopo1", { locations: offshorePoints.join("|") });

const components = ["swell_wave", "secondary_swell_wave", "wind_wave"];
const fields = ["wave_height", ...components.flatMap((c) =>
  ["height", "direction", "period"].map((suffix) => c + "_" + suffix))];
for (const models of ["best_match", "meteofrance_wave", "ncep_gfswave016"]) {
  if (models !== "best_match") {
    await get("meta-" + models, `https://api.open-meteo.com/data/${models}/static/meta.json`);
  }
  await get(models, "https://marine-api.open-meteo.com/v1/marine", {
    ...batch(offshorePoints), cell_selection: "sea", timezone: "GMT",
    hourly: fields.join(","), forecast_days: 8, models,
  });
}
await get("wind", "https://api.open-meteo.com/v1/forecast", {
  ...batch(locations(false)), cell_selection: "nearest", timezone: "GMT",
  hourly: "wind_speed_10m,wind_direction_10m", wind_speed_unit: "mph", forecast_days: 5,
});

for (const [id, point] of Object.entries(anchors)) {
  const info = await get("point-" + id, "https://api.weather.gov/points/" + point.join(","));
  const grid = info?.properties?.forecastGridData;
  if (grid?.startsWith("https://api.weather.gov/")) await get("grid-" + id, grid);
  const hourly = info?.properties?.forecastHourly;
  if (hourly?.startsWith("https://api.weather.gov/")) await get("nws-" + id, hourly);
}
await get("surf", "https://api.weather.gov/products/types/SRF/locations/CHS");

const metadata = "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/";
for (const station of ["8665530", "8665494", "8666652", "8666467"]) {
  if (station !== "8665530") await get("offset-" + station, metadata + station + "/tidepredoffsets.json");
  for (const interval of ["hilo", "30"]) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await get(station + "-" + interval, "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter", {
      application: "BetweenSwells", product: "predictions", datum: "MLLW", units: "english",
      station, interval, time_zone: "gmt", format: "json", begin_date: day(-1), end_date: day(4),
    });
  }
}

// Align examples at tomorrow's 12 UTC. Keep full provider payloads opt-in.
const target = new Date(now);
target.setUTCDate(target.getUTCDate() + 1);
target.setUTCHours(12, 0, 0, 0);
if (process.argv.includes("--raw")) {
  console.log(JSON.stringify(log, null, 2));
} else {
  console.log(log.retrievedUTC, "sample", target.toISOString());
  for (const [name, { body, error }] of Object.entries(log.requests)) {
    if (error) continue;
    const p = body.properties;
    if (Array.isArray(body)) {
      console.log(name, body[0].hourly_units);
      console.table(body.map(({ latitude, longitude, hourly }, i) => ({
        spot: ids[i], latitude, longitude, hours: hourly.time.length,
        nulls: Object.values(hourly).flat().filter((v) => v === null).length,
        ...Object.fromEntries(Object.entries(hourly).map(([key, series]) =>
          [key, series[hourly.time.indexOf(target.toISOString().slice(0, 16))]])),
      })));
      for (const [i, j] of [[0, 1], [2, 3]]) {
        console.log(ids[i], ids[j], "identical hourly data",
          JSON.stringify(body[i].hourly) === JSON.stringify(body[j].hourly));
      }
    } else if (p?.periods) {
      const sample = p.periods.find((v) => Date.parse(v.startTime) === target.getTime());
      console.log(name, p.updateTime, p.periods.length, sample?.windSpeed, sample?.windDirection);
    } else if (p?.windSpeed) console.log(name, p.updateTime, p.windSpeed.uom, p.windDirection.uom);
    else if (p?.gridId) console.log(name, p.gridId, p.gridX, p.gridY);
    else if (body.predictions) console.log(name, body.predictions.length,
      body.predictions.filter((v) => v.t.startsWith(target.toISOString().slice(0, 10))).slice(0, 4));
    else if (body.refStationId) console.log(name, body);
    else if (body["@graph"]) console.log(name, body["@graph"].length, "products");
    else if (body.results) console.log(name, body.results.map((v) => v.elevation), "m");
    else if (body.last_run_initialisation_time) console.log(name,
      new Date(body.last_run_initialisation_time * 1000).toISOString(), body.temporal_resolution_seconds, "s");
  }
}

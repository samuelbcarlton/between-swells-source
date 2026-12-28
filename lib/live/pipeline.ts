import { locations, spots } from "../spots.ts";
import type { ForecastInterval, Observations } from "../forecast.ts";
import { hour, iso, marineCell, marineFields, marineRun, tideAt, tideEvents, windGrid } from "./providers.ts";
import { freshness, limits, type Product, type ResponseData } from "./request.ts";

type Marine = ReturnType<ReturnType<typeof marineCell>["at"]>;
type Wind = ReturnType<ReturnType<typeof windGrid>["at"]>;
export type LiveInterval = Observations & Marine & Wind & {
  spotId: ForecastInterval["spotId"];
  source: "live";
  startISO: string;
  endISO: string;
  breakingWaveFt: null;
  invalid: string[];
};
export type NormalizedInterval = ForecastInterval | LiveInterval;

const emptyMarine: Marine = {
  offshoreSignificantWaveFt: null, offshoreSwellFt: null, swellFromDeg: null, swellPeriodSeconds: null,
  secondarySwellFt: null, secondarySwellFromDeg: null, secondarySwellPeriodSeconds: null,
  windWaveFt: null, windWaveFromDeg: null, windWavePeriodSeconds: null,
};
const emptyWind: Wind = {
  windMph: null, windFromDeg: null, speedValidity: null, directionValidity: null,
};

type Reader = (product: Product, url: string) => Promise<ResponseData>;
const points = spots.map(({ id }) => locations[id]);
const grids = [...new Set(points.map((p) => p.grid))];
const stations = [...new Set(points.map((p) => p.station))];
const batch = "https://marine-api.open-meteo.com/v1/marine?" + new URLSearchParams({
  latitude: points.map((p) => p.offshore[0]).join(","),
  longitude: points.map((p) => p.offshore[1]).join(","),
  cell_selection: "sea", timezone: "GMT", hourly: marineFields,
  forecast_days: "5", models: "meteofrance_wave",
});
const metadata = "https://api.open-meteo.com/data/meteofrance_wave/static/meta.json";

function tideUrl(station: string, now: number) {
  const day = (offset: number) => iso(now + offset * 24 * hour).slice(0, 10).replaceAll("-", "");
  return "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?" + new URLSearchParams({
    application: "BetweenSwells", product: "predictions", datum: "MLLW", units: "english",
    station, interval: "hilo", time_zone: "gmt", format: "json",
    begin_date: day(-1), end_date: day(5),
  });
}

function parse<T>(response: ResponseData, decode: (body: unknown) => T) {
  const receipt = {
    retrievedISO: response.error ? null : response.retrievedISO,
    retryISO: response.retryISO ?? null,
  };
  try {
    if (response.error) throw new Error(response.error);
    return { ...receipt, data: decode(response.body), error: response.refreshError ?? null };
  } catch (error) {
    return { ...receipt, data: null, error: error instanceof Error ? error.message : "Invalid data" };
  }
}

function source<T>(product: Product, now: number, result: ReturnType<typeof parse<T>>, update: number | null) {
  const { data, ...receipt } = result;
  const status = !receipt.retrievedISO ? "unavailable" : !data ? "invalid" :
    freshness(product, now, Date.parse(receipt.retrievedISO), update);
  return {
    info: { ...receipt, status, updatedISO: update === null ? null : iso(update) },
    data: status === "expired" || status === "invalid" ? null : data,
  };
}

export async function loadForecast(read: Reader, asOf?: number) {
  const started = asOf ?? Date.now();
  async function get(product: Product, url: string): Promise<ResponseData> {
    try {
      return await read(product, url);
    } catch {
      return { body: null, retrievedISO: iso(started), error: "Read failed" };
    }
  }
  // Independent hosts in parallel. Stop network traffic to a throttled host via the reader.
  async function sequence(urls: string[], product: Product) {
    const results = [];
    for (const url of urls) results.push(await get(product, url));
    return results;
  }
  const [waves, meta, winds, tides] = await Promise.all([
    get("marine", batch), get("marine", metadata),
    sequence(grids.map((grid) => "https://api.weather.gov/gridpoints/" + grid), "wind"),
    sequence(stations.map((id) => tideUrl(id, started)), "tide"),
  ]);
  const now = asOf ?? Date.now();
  const run = parse(meta, marineRun);
  // Metadata describes the latest published run. Never re-date an old batch
  // with metadata from a different refresh.
  const paired = Math.abs(Date.parse(meta.retrievedISO) - Date.parse(waves.retrievedISO)) < 60_000;
  const start = Math.ceil(now / hour) * hour;
  const bySpot = spots.map(({ id }, index) => {
    const point = locations[id];
    const marine = source("marine", now, parse(waves, (body) => marineCell(body, index)), paired ? run.data : null);
    const grid = parse(winds[grids.indexOf(point.grid)], (body) => windGrid(body, point.grid));
    const wind = source("wind", now, grid, grid.data?.updated ?? null);
    const tide = source("tide", now, parse(tides[stations.indexOf(point.station)], tideEvents), null);
    const intervals = Array.from({ length: 72 }, (_, i): LiveInterval => {
      const time = start + i * hour;
      const invalid: string[] = [];
      return {
        source: "live", spotId: id, startISO: iso(time), endISO: iso(time + hour),
        breakingWaveFt: null, invalid,
        ...(marine.data?.at(time, invalid) ?? emptyMarine),
        ...(wind.data?.at(time, invalid) ?? emptyWind),
        tide: tide.data ? tideAt(tide.data, time, invalid) : null,
      };
    });
    return {
      spotId: id, intervals,
      marine: {
        ...marine.info, provider: "Open-Meteo Marine", model: "MFWAM",
        requested: point.offshore, grid: marine.data?.grid ?? null,
        nativeHours: 3, returnedHours: 1, metadataRetrievedISO: run.retrievedISO,
        metadataError: run.error ?? (paired ? null : "Different retrieval cycles"),
      },
      wind: {
        ...wind.info, provider: "NOAA NWS", model: "Numerical grid forecast",
        requested: point.beach, requestedGrid: point.grid, grid: grid.data?.grid ?? null,
        polygonLonLat: grid.data?.polygon ?? null, resolution: "Variable validTime spans",
      },
      tide: {
        ...tide.info, provider: "NOAA CO-OPS", model: "High/low predictions",
        station: point.station, proxy: point.proxy, resolution: "Events",
        turns: tide.data?.map(({ event }) => event) ?? [],
      },
    };
  });
  // Recheck an open view when its horizon or any displayed freshness flag changes.
  let review = (Math.floor(now / hour) + 1) * hour;
  for (const spot of bySpot) {
    for (const product of ["marine", "wind", "tide"] as const) {
      const { status, retrievedISO, updatedISO } = spot[product];
      if (!retrievedISO || (status !== "fresh" && status !== "stale" && status !== "unknown")) continue;
      const [refresh, expire, old, obsolete] = limits[product];
      const fresh = status !== "stale";
      review = Math.min(review, Date.parse(retrievedISO) + (fresh ? refresh : expire) * hour);
      if (updatedISO) review = Math.min(review, Date.parse(updatedISO) + (fresh ? old : obsolete) * hour);
    }
  }
  return { asOfISO: iso(now), reviewISO: iso(review), spots: bySpot };
}

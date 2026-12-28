import "server-only";
import { liveEnabled } from "./access.ts";
import { cacheLife, cacheTag } from "next/cache";
import { loadForecast } from "./pipeline.ts";
import { cacheReads, createReader, limits, type Product } from "./request.ts";

const readProvider = cacheReads(createReader((url, init) => {
  if (process.env.VERCEL_ENV === "preview") {
    console.info("[live] provider request", new URL(url).hostname);
  }
  return fetch(url, init);
}));

async function cachedRead(product: Product, url: string) {
  "use cache: remote";
  const result = await readProvider(product, url);
  const [refresh, expiry] = limits[product];
  const now = Date.now();
  const age = (now - Date.parse(result.retrievedISO)) / 1000;
  const retry = result.retryISO ? (Date.parse(result.retryISO) - now) / 1000 : 0;
  const revalidate = Math.ceil(Math.max(1, retry, result.error ? 0 : refresh * 3600 - age));
  const expire = Math.ceil(Math.max(revalidate + 60, result.error ? 0 : expiry * 3600 - age));
  cacheTag(`between-swells-live-${product}`);
  cacheLife({ stale: 0, revalidate, expire });
  return result;
}

export const allowLive = liveEnabled({
  node: process.env.NODE_ENV,
  vercel: process.env.VERCEL,
  target: process.env.VERCEL_ENV,
  local: process.env.BETWEEN_SWELLS_LIVE,
  preview: process.env.BETWEEN_SWELLS_PREVIEW_LIVE,
  production: process.env.BETWEEN_SWELLS_PRODUCTION_LIVE,
});

export function getLiveForecast() {
  if (!allowLive) throw new Error("Live forecasts are disabled for this deployment");
  return loadForecast(cachedRead);
}

import { setTimeout as pause } from "node:timers/promises";
import { hour, iso } from "./providers.ts";

// Refresh, hard retrieval limit, stale source age, hard source age (hours).
export const limits = {
  marine: [1, 6, 24, 30],
  wind: [1, 3, 6, 12],
  tide: [24, 48, Infinity, Infinity],
} as const;
export type Product = keyof typeof limits;
export type ResponseData = {
  retrievedISO: string;
  body: unknown;
  error?: string;
  refreshError?: string;
  retryISO?: string;
};

const failureCooldown = 5 * 60_000;
type Reader = (product: Product, url: string) => Promise<ResponseData>;

export function freshness(product: Product, now: number, retrieved: number, update: number | null) {
  const [refresh, expire, old, obsolete] = limits[product];
  const age = (now - retrieved) / hour;
  const sourceAge = update === null ? 0 : (now - update) / hour;
  if (age < -0.1 || sourceAge < -0.1) return "invalid";
  if (age >= expire || sourceAge >= obsolete) return "expired";
  if (age >= refresh || sourceAge >= old) return "stale";
  if (update === null && product !== "tide") return "unknown";
  return "fresh";
}

// Per-process host pacing. No automatic transport retries.
export function createReader(send: (url: string, init: RequestInit) => Promise<Response> = fetch, clock = Date.now) {
  const blocked = new Map<string, number>();
  const queue = new Map<string, Promise<ResponseData>>();
  let nextTide = 0;
  async function read(product: Product, url: string, host: string): Promise<ResponseData> {
    function blockUntil(target = clock() + failureCooldown) {
      const until = Math.max(target, blocked.get(host) ?? 0);
      blocked.set(host, until);
      return iso(until);
    }
    const until = blocked.get(host) ?? 0;
    if (until > clock()) {
      return { retrievedISO: iso(clock()), body: null, error: "Cooldown", retryISO: iso(until) };
    }
    try {
      if (product === "tide" && nextTide > clock()) await pause(nextTide - clock());
      const response = await send(url, {
        cache: "no-store", signal: AbortSignal.timeout(8000),
        headers: { "User-Agent": "BetweenSwells (https://between-swells.vercel.app)" },
      });
      if (!response.ok) {
        const retry = response.headers.get("Retry-After");
        let retryISO: string | undefined;
        if (retry || response.status === 429 || response.status >= 500) {
          const target = retry && /^\d+$/.test(retry) ? clock() + Number(retry) * 1000 :
            Date.parse(retry ?? "");
          retryISO = blockUntil(Number.isFinite(new Date(target).getTime()) && target > clock() ? target : undefined);
        }
        return { retrievedISO: iso(clock()), body: null, error: "HTTP " + response.status, retryISO };
      }
      const body = await response.json();
      if (body?.error || body?.status >= 400) {
        return { retrievedISO: iso(clock()), body: null, error: "Provider error" };
      }
      // Retain grid identity and validity spans without caching unrelated NWS products.
      if (product === "wind" && body?.properties) {
        const { gridId, gridX, gridY, updateTime, windSpeed, windDirection } = body.properties;
        return {
          retrievedISO: iso(clock()),
          body: { geometry: body.geometry, properties: { gridId, gridX, gridY, updateTime, windSpeed, windDirection } },
        };
      }
      return { retrievedISO: iso(clock()), body };
    } catch (error) {
      const reason = error instanceof SyntaxError ? "Invalid JSON" :
        error instanceof Error && error.name === "TimeoutError" ? "Timeout" : "Request failed";
      return {
        retrievedISO: iso(clock()), body: null, error: reason,
        retryISO: reason === "Invalid JSON" ? undefined : blockUntil(),
      };
    } finally {
      if (product === "tide") nextTide = clock() + 500;
    }
  }

  return (product: Product, url: string) => {
    const host = new URL(url).host;
    const previous = queue.get(host);
    const sendNext = () => read(product, url, host);
    const result = previous ? previous.then(sendNext, sendNext) : sendNext();
    queue.set(host, result);
    const clear = () => { if (queue.get(host) === result) queue.delete(host); };
    void result.then(clear, clear);
    return result;
  };
}

// Keep a per-instance floor on provider traffic if the regional cache misses,
// and retain the previous payload during a failed refresh where available.
export function cacheReads(read: Reader, clock = Date.now): Reader {
  const pending = new Map<string, Promise<ResponseData>>();
  const recent = new Map<string, { result: ResponseData; refreshAt: number; discardAt: number }>();
  return (product, url) => {
    const now = clock();
    for (const [key, entry] of recent) {
      if (now >= entry.discardAt) recent.delete(key);
    }
    const previous = recent.get(url);
    if (previous && now < previous.refreshAt) return Promise.resolve(previous.result);
    const active = pending.get(url);
    if (active) return active;

    const [refresh, expire] = limits[product];
    const attempt = read(product, url).then((response) => {
      const received = Date.parse(response.retrievedISO);
      const refreshAt = response.error
        ? Math.max(received + failureCooldown, Date.parse(response.retryISO ?? "") || 0)
        : received + refresh * hour;
      const lastGood = previous?.result;
      const result = response.error && lastGood && !lastGood.error &&
        clock() - Date.parse(lastGood.retrievedISO) < expire * hour
        ? { ...lastGood, refreshError: response.error, retryISO: iso(refreshAt) }
        : response.error ? { ...response, retryISO: iso(refreshAt) } : response;
      const discardAt = result.error ? refreshAt : Date.parse(result.retrievedISO) + expire * hour;
      recent.set(url, { result, refreshAt, discardAt: Math.max(refreshAt, discardAt) });
      return result;
    }).finally(() => pending.delete(url));
    pending.set(url, attempt);
    return attempt;
  };
}

export const request = createReader();

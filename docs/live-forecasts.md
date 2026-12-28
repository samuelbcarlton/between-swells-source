# Live forecasts

Enabled deployments lead with Live and offer a clearly labeled simulated Demo. Live uses a separate [Offshore Surf Potential assessment](scoring.md). Forecasts refresh on demand through the server cache. See [3A investigation](forecast-sources.md) for location selection, observed provider differences and the original request estimates.

## Local verification

Use `BETWEEN_SWELLS_LIVE=1 npm run dev -- --hostname 127.0.0.1` for private local review under the provider terms. The browser calls [GET /api/live](../app/api/live/route.ts). The route and server loader both check the [environment gate](../lib/live/access.ts) and return HTTP 403 when access is disabled. Bind development to loopback. On Vercel, use `BETWEEN_SWELLS_PREVIEW_LIVE=1` on the protected Preview only and reserve `BETWEEN_SWELLS_PRODUCTION_LIVE=1` for an approved release. The server supplies the UI flag. No provider credentials or provider requests enter the client.

The route sends a private, uncached view of the current snapshot. It retains provider provenance, timestamps and the assessment method ID. Server-side provider responses are cached separately. The browser asks for a manual refresh at the next hourly boundary or earlier source status transition. Refreshing re-evaluates ages without forcing upstream requests. On a provider failure, inspect remaining measurements or explicitly select Demo.

Run `npm test` offline. The small [fixture](../tests/fixtures/live.json) contains selected fields from the December 24, 2026 exploration, including two Folly samples, a Washout wind grid, IOP turns and an unsupported interval error. Test mutations exercise bad inputs.

For a single **networked** check run `node scripts/smoke-live.mjs` locally. It uses the same pipeline with an uncached reader. Each line after the request time includes provenance, turn count, coverage counts (primary height, wind speed, wind direction, tide), and the first hour. A final summary lists the best day and each break’s daily assessment in UTC. A non-fresh source or zero coverage in any of those columns yields a nonzero exit. Inspect counts for shorter series. Avoid repeated probes.

### 3B observed sample

Retrieved starting 2026-12-25 00:58 UTC. The first slot started **December 24 at 8 pm Charleston time** (01:00 UTC December 25). MFWAM metadata indicated December 24 12:00 UTC initialization. All four locations had 72 populated hours for each of the four coverage checks. Heights below are offshore feet, bearings are degrees from true north toward the source. These are rounded forecasts from one run.

| Break | Combined significant | Primary swell | Wind | Proxy stage |
| --- | ---: | --- | --- | --- |
| Washout | 4.79 | 3.22 ft, 7.45 s, 128° | 23.0 mph from 300° | Rising |
| Folly Pier | 4.79 | 3.22 ft, 7.45 s, 128° | 19.6 mph from 300° | Rising |
| IOP 56th | 4.27 | 3.15 ft, 7.90 s, 128° | 18.4 mph from 300° | Falling |
| IOP Pier | 4.53 | 3.28 ft, 7.80 s, 121° | 19.6 mph from 300° | Falling |

## Reading a snapshot

- [Locations](../lib/spots.ts) tie the four IDs to beach and offshore points (latitude, longitude), the verified NWS grid and a tide proxy. Recheck NWS /points periodically, after a mapping failure or when moving a beach anchor. Static grids avoid four discovery calls. One cold read uses nine requests across four hosts, including three distinct tide stations.
- [Pipeline](../lib/live/pipeline.ts) returns source information once per spot alongside 72 half-open UTC hours starting at the first whole hour at or after the request. Keep that information with the rows. Format in America/New_York at the display boundary. Repeated autumn hours retain distinct UTC keys. Live rows have a separate source discriminator and always have null breakingWaveFt. The simulated scorer cannot accept them.
- [Marine](https://open-meteo.com/en/docs/marine-weather-api) requests five GMT days of meteofrance_wave with sea selection. Assign each provider sample to its matching hour only. The three-hour model has interpolated hourly output. Convert meters to feet, preserve periods in seconds and normalize 360° to 0°. Keep combined significant, primary swell, secondary swell and wind waves separate. Both Folly points returned 32.625, −79.87499. Never infer beach-scale differences or breaking heights from a shared grid.
- [NWS](https://www.weather.gov/documentation/services-web-api) supplies variable-length numerical validTime spans. Preserve returned grid ID and polygon (longitude, latitude). Convert km/h to mph. Require a single span covering the entire comparison hour separately for speed and direction. Preserve both original validity ranges. Reject overlapping spans or an unexpected grid. The grid forecast can incorporate multiple sources.
- [CO-OPS](https://api.tidesandcurrents.noaa.gov/api/prod/) requests subordinate predictions from the previous UTC day through day +5. GMT, feet and MLLW are fixed by the query because the response does not echo them. Apply no further offsets. Report High or Low at an exact turn and Rising or Falling at the hour start between alternating turns at most nine hours apart (provisional gap guard). Inspect the turns for changes within an hour. Heights belong only to events. Folly River north (8666467) and Bridge (8666652) can differ from the ocean in timing and height. Both IOP locations share the pier proxy (8665494). Tide is contextual throughout.
- Null means unavailable. Check the row's invalid field list and the source status to distinguish rejected values, absent measurements and outages. Invalid structures can invalidate a whole cell, grid or station. No interpolation across holes, simulation fallback or replacement zeroes.

## Freshness and failures

The [server loader](../lib/live/server.ts) caches provider payloads in Vercel's regional Runtime Cache and coalesces identical upstream requests within each function instance. The response sent to the browser uses `private, no-store`. Each snapshot rebuilds the rolling timeline and checks the original retrieval and model timestamps. A browser refresh uses the same fixed keys, without accepting arbitrary provider parameters. Tide query dates roll at UTC midnight.

On a fully cold load, the fixed request graph makes at most nine HTTP requests: one batched marine forecast covering all four locations, one MFWAM metadata request, four NWS grids and three tide stations. Independent hosts can run concurrently. Requests to each host are serialized and tide calls are spaced. There are no transport retries. A 429 or qualifying failure pauses new host traffic in that instance, honors an available Retry-After value and caches failures. A failed refresh can retain a prior value within its hard age limit when that value is available in the function instance. Stale readings are flagged and excluded from session scoring.

The regional cache is ephemeral. Separate cold instances may independently fetch the same data on simultaneous cold misses, and shared provider egress can throttle sooner than the published quotas. Preview logs report actual upstream requests by hostname. [Vercel Runtime Cache](https://vercel.com/docs/runtime-cache)

| Product | Refresh / stale at receipt age | Withhold at receipt age | Stale / withhold by source age |
| --- | --- | --- | --- |
| Marine | 1 h | 6 h | 24 / 30 h from MFWAM initialization |
| Wind | 1 h | 3 h | 6 / 12 h from NWS updateTime |
| Tide | 24 h | 48 h | No issue timestamp supplied |

The first limit reached governs. Stale values stay flagged. Expired values are withheld. A timestamp over six minutes ahead is invalid. [MFWAM metadata](https://api.open-meteo.com/data/meteofrance_wave/static/meta.json) indicates the latest run, without proving the issue time of individual values. Missing or malformed metadata, or receipts a minute or more apart, leave model age unknown. A fresh source can still have gaps.

[Transport](../lib/live/request.ts) uses an eight-second timeout per call, no retries, sequential reads per host and a half-second pause between tide requests. HTTP errors, invalid JSON and embedded errors (including NOAA HTTP 200) are isolated. Respect numeric and HTTP-date Retry-After. A 429, 5xx, network failure or timeout pauses the host in that process for five minutes unless the provider supplied a valid Retry-After. A failed key observes a minimum five-minute cooldown, extended for a longer Retry-After. Structurally invalid HTTP 200 payloads may remain cached until the next normal refresh, but affected data are withheld. Instance restarts can lose the previous good payload.

## Publication gate

Open-Meteo support confirmed that this personal, non-monetized portfolio qualifies. See the [provider permission and conditions](provider-permission.md) for all four simultaneous limits, weighted accounting, caching and attribution.

Credit [Open-Meteo](https://open-meteo.com/en/licence) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), Météo-France MFWAM and [E.U. Copernicus Marine Service information](https://doi.org/10.48670/moi-00017). Link sources and disclose conversions, hourly alignment, derived stages and any subsequent rankings. Credit NOAA NWS and NOAA CO-OPS. Respect [third-party exceptions](https://www.weather.gov/disclaimer), identify modifications and avoid implying NOAA endorsement. NOAA requests use a project User-Agent and CO-OPS application name without credentials. Numerical throttling limits are unpublished.

The [environment gate](../lib/live/access.ts) requires a distinct server-side opt-in for each hosted environment. The production opt-in is reserved for owner-approved releases. Keep Preview opt-ins scoped to authenticated deployments and verify the signed-out response and provider calls. [Release checklist](release-checklist.md)

## 3C controlled assessment before daylight filtering

On December 25, 2026 at 01:13 UTC, the local probe found a top two-hour window at IOP Pier/Windjammer on December 26 from 6 to 8 am EST. Its provisional score was 88.9 (Excellent). Light wind and SE swell contributed most, while the weaker primary swell was about 1.9 ft. Washout had no qualifying start on December 24 in the remaining evening forecast. The dashboard showed the same top choice during local review.

The model also returned overnight windows and a broad multi-day qualifying run. That run preceded the daylight constraint. Assess the provisional cutoffs over multiple cycles before relying on the ranking. Validate station timing and local exposure against beach observations. Keep [future feedback and historical snapshots](backlog.md) out of this release.

## Release daylight comparison

A single controlled retrieval at 2026-12-25 01:27 UTC had fresh marine, wind and tide sources at all four breaks. Replaying the same in-memory input with unrestricted and default availability isolated the timing change. All times below are Charleston EST.

| Start date | Prior IOP Pier leader | Daylight leader | Score | Full eligible run |
| --- | --- | --- | ---: | --- |
| Dec 24 | 9–11 pm | None, evening only | — | — |
| Dec 25 | 11 pm–1 am next day | IOP Pier 3–5 pm | 76.0 | 9 am–5 pm |
| Dec 26 | 6–8 am | IOP Pier 8–10 am | 88.6 | 8 am–5 pm |
| Dec 27 | Midnight–2 am | IOP Pier 8–10 am | 81.9 | 8 am–5 pm |

The earlier IOP Pier run from December 25 at 9 am through December 27 at 6 pm lasted 57 hours. The [daylight constraint](scoring.md) splits it into three runs of 8, 9 and 9 hours. The December 26 leader benefited from light northerly wind and southeast swell, with about 1.9 ft primary offshore swell limiting the score. These are historical forecast examples. See the [release checklist](release-checklist.md) for the current production gate.

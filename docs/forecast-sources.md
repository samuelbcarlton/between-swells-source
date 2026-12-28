# Live forecast feasibility · Milestone 3A

> Historical feasibility notes recorded before the [current Live release](live-forecasts.md).

**Recommendation for review — prototype offshore swell potential.** Free sources support comparing times and broad exposure across the four breaks. They do not establish four independent breaking-surf forecasts. Keep the simulated dashboard and its existing scores intact. Show any future live comparison as a separate, provisional product. No provider is connected to the app.

## Reproduce the measurements

These are forecast samples collected on **December 24, 2026 UTC**, starting at 19:26 UTC. The common comparison instant is **December 25, 12:00 UTC (7 AM EST)**. The 72-hour comparison starts December 24 at 20:00 UTC, the next full hour after retrieval. These are predictions from one weather pattern. Agreement measures similarity, never accuracy.

Run the [standalone probe](../scripts/explore-forecasts.mjs) manually with Node 26. No dependencies, credentials or server are needed. A full run makes up to 31 public requests, including negative probes. The script stops querying a host after a 429. Choose one format and keep raw files outside the repository.

```sh
node scripts/explore-forecasts.mjs
# For full URLs, HTTP status, server dates and response bodies instead
node scripts/explore-forecasts.mjs --raw > /tmp/between-swells-probe.json
```

The sample moves to noon UTC tomorrow on each run. Review stderr for individual failures, including expected negative probes. Check the JSON body even on HTTP 200. Field excerpts below preserve response values and omit unrelated keys. The tables align timestamps and round differences for readability.

## Locations and marine grid

Use a shoreline anchor for wind. For offshore queries, offset each anchor by −0.0400° latitude and +0.0300° longitude, about 5.3 km southeast. This consistent sampling choice avoids selecting cells to obtain different answers. [Open Topo Data ETOPO1](https://www.opentopodata.org/datasets/etopo1/) returned negative terrain elevations at all four requested points, a coarse water check only. All coordinates are latitude, longitude in degrees.

| Break and anchor evidence | Wind anchor | Marine request | ETOPO1 m | Returned MFWAM | Returned GFS Wave 0.16° |
| --- | --- | --- | ---: | --- | --- |
| [Folly Beach Washout](https://www.scpictureproject.org/charleston-county/the-washout.html) | 32.6737, −79.9002 | 32.6337, −79.8702 | −9 | 32.625, −79.87499 | 32.666668, −79.83333 |
| [Folly Beach Pier](https://www.ccprc.com/DocumentCenter/View/19829) | 32.6552, −79.9398 | 32.6152, −79.9098 | −8 | 32.625, −79.87499 | 32.666668, −79.83333 |
| [Isle of Palms 56th Street](https://www.saltchef.com/catch_fish/SC/Charleston/isle_of_palms_beach_accesses.html) | 32.8027, −79.7412 | 32.7627, −79.7112 | −9 | 32.791664, −79.70833 | 32.833336, −79.666664 |
| [IOP Pier/Windjammer](https://tidesandcurrents.noaa.gov/stationhome.html?id=8665494) | 32.7833, −79.7850 | 32.7433, −79.7550 | −7 | 32.708336, −79.79166 | 32.666668, −79.83333 |

The Washout is a stretch of beach represented by an East Ashley Avenue location. Folly Pier uses county park coordinates. The project's “56th Street” refers here to the 56th **Avenue** access on Palm Boulevard, converted from degrees/minutes/seconds. IOP uses the NOAA pier location as a Front Beach proxy. Neither a named break nor a station implies an exact takeoff point.

### Open-Meteo Marine

[Marine documentation](https://open-meteo.com/en/docs/marine-weather-api) · [model metadata](https://open-meteo.com/en/docs/model-updates) · [MFWAM metadata](https://api.open-meteo.com/data/meteofrance_wave/static/meta.json) · [GFS metadata](https://api.open-meteo.com/data/ncep_gfswave016/static/meta.json)

Three four-point requests used sea selection, GMT, ten fields and eight days. Each returned 192 consecutive hourly timestamps per point from December 24 00:00 through December 31 23:00 UTC. This includes elapsed hours on day one. No JSON nulls appeared in those fields. Best Match and explicit MFWAM hourly arrays matched at every point in this run. Best Match can change providers.

All component triples below give height in metres, incoming direction in degrees and period in seconds. Combined height is significant wave height for the sea state. The swell columns are separate partitions. We requested ordinary period fields, not peak periods.

| MFWAM, 07:00 EST | Combined m | Primary swell | Secondary swell | Wind sea |
| --- | ---: | --- | --- | --- |
| Washout | 1.26 | 0.96 / 125 / 7.8 | 0.22 / 227 / 3.95 | 0.80 / 284 / 3.05 |
| Folly Pier | 1.26 | 0.96 / 125 / 7.8 | 0.22 / 227 / 3.95 | 0.80 / 284 / 3.05 |
| 56th | 1.10 | 0.86 / 129 / 7.8 | 0.20 / 231 / 3.90 | 0.66 / 287 / 2.85 |
| IOP Pier | 1.16 | 0.90 / 125 / 7.8 | 0.20 / 227 / 4.10 | 0.72 / 286 / 2.90 |

Washout response slice, hourly indexes 36–39, with GMT specified in the request.

```json
{
  "latitude": 32.625, "longitude": -79.87499, "utc_offset_seconds": 0,
  "hourly": {
    "time": ["2026-12-25T12:00","2026-12-25T13:00","2026-12-25T14:00","2026-12-25T15:00"],
    "wave_height": [1.26,1.22,1.16,1.12],
    "swell_wave_height": [0.96,0.92,0.88,0.84]
  }
}
```

- **Spatial evidence.** Both Folly queries matched across all ten series for all 192 hours in each model. During the first 72 future hours, the two IOP MFWAM cells differed by a mean absolute 0.05 m combined and 0.04 m primary swell height, both at most 0.08 m. Mean primary bearing and period differences were 4.07° and 0.07 s. Distinct cells do not demonstrate distinct surf. Use a shared marine label for repeated cells and avoid fine rankings on small differences.
- **Model sensitivity.** GFS mapped both Folly points and IOP Pier to one cell with identical arrays. At the comparison hour its Washout combined height was 1.16 m and primary swell was 0.88 m / 133° / 9.25 s. That period differs by 1.45 s from MFWAM. GFS secondary swell was 0 m / 0° / 0 s there. Treat a zero-energy partition as absent, without inferring a northerly swell. Reject nonpositive periods for active swell.
- **Freshness.** MFWAM metadata reported a 00:00 UTC run available at 12:13:48, 10,800 s native steps and 43,200 s updates. GFS reported a 12:00 run available at 17:18:37, 3,600 s steps and 21,600 s updates. Both dates were December 24. MFWAM's ~8 km model supplies three-hourly data interpolated to hourly output. GFS Wave ~16 km is hourly at this horizon. The documented model horizons are 10 and 16 days respectively, beyond the eight days tested via the marine endpoint. Metadata describes model publication, not a guaranteed issuance timestamp for each returned value. Generation time in milliseconds measures request processing.
- **Choice.** Pin MFWAM for its transparent provenance and finer coastal grid. Retain GFS for offline comparison. Keep interpolation visible and do not claim independent hourly evidence. Record credits for [Open-Meteo](https://open-meteo.com/), Météo-France MFWAM using [EU Copernicus Marine Service information](https://doi.org/10.48670/moi-00017), and NOAA NCEP for GFS Wave.

## Wind comparison

[Open-Meteo Weather](https://open-meteo.com/en/docs) returned 120 consecutive GMT hours per anchor through December 28 23:00, without null wind readings. The nearest-cell request used 10 m wind, mph and incoming degrees. At index 36 the Washout returned `wind_speed_10m` 25.5 (unit string `mp/h`) and `wind_direction_10m` 291°. The effective Best Match model and issuance time were not in the response. The returned coordinates describe sampling locations, not confirmed anemometers. Published US resolutions vary by model, including 3–25 km for the NOAA family.

[NWS](https://www.weather.gov/documentation/services-web-api) resolved four distinct Charleston office grid points (~2.5 km grid). Each hourly endpoint returned 156 periods, December 24 14:00 through December 31 02:00 EST exclusive. No missing wind strings appeared. Each updateTime was 18:30:17 UTC on December 24, about 56 minutes before collection. Generated timestamps were later. Forecast cadence and publication cadence differ.

| Break | Weather returned lat, lon | Weather mph / ° | NWS CHS cell | NWS hourly | NWS numerical mph / ° | 72 h mean absolute difference mph / ° |
| --- | --- | --- | --- | --- | --- | --- |
| Washout | 32.662266, −79.89454 | 25.5 / 291 | 89,72 | 24 mph W | 24.2 / 290 | 2.37 / 41.3 |
| Folly Pier | 32.64101, −79.9319 | 25.5 / 291 | 87,71 | 21 mph W | 20.7 / 290 | 3.09 / 42.2 |
| 56th | 32.799866, −79.73267 | 22.2 / 290 | 94,78 | 20 mph W | 19.6 / 290 | 2.22 / 49.6 |
| IOP Pier | 32.778667, −79.77014 | 20.7 / 291 | 92,77 | 21 mph W | 20.7 / 290 | 2.26 / 45.3 |

The last column compares Weather to numerical NWS values at 72 matching UTC hours using absolute speed and shortest circular direction differences. It includes light winds when bearings can be unstable. All 288 pairs were available. A single-hour match can conceal major disagreements. At the Washout on December 27 at 14:00 UTC Weather gave 10.9 mph from 224° while NWS hourly gave 9 mph NE. No independent observations were used to choose a winner.

Washout excerpts from [NWS hourly](https://api.weather.gov/gridpoints/CHS/89,72/forecast/hourly) and [grid data](https://api.weather.gov/gridpoints/CHS/89,72), respectively.

```json
{"startTime":"2026-12-25T07:00:00-05:00","windSpeed":"24 mph","windDirection":"W"}
```

```json
{
  "windSpeed":{"uom":"wmoUnit:km_h-1","values":[{"validTime":"2026-12-25T12:00:00+00:00/PT2H","value":38.892}]},
  "windDirection":{"uom":"wmoUnit:degree_(angle)","values":[{"validTime":"2026-12-25T09:00:00+00:00/PT6H","value":290}]}
}
```

**Select NWS numerical grid wind.** It provides explicit update times, distinct local cells and numeric bearings without a compass conversion. Resolve each anchor via /points and follow forecastGridData. Match speed and direction by overlapping validity spans, never array position. Cache the lookup and refresh it on mapping failure. Open-Meteo is simpler (one batch, regular arrays) but the timestamp and model ambiguity matter for stale-data handling. Keep it for diagnostics rather than silently switching sources.

## Tide timing

Queried the [CO-OPS station catalogue](https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions), station offsets and [prediction API](https://api.tidesandcurrents.noaa.gov/api/prod/). Requests used GMT, English units, local mean lower low water (MLLW), December 23–28 inclusive. Each station returned 23 high/low predictions. Only Charleston returned the 288 requested half-hour values. All three subordinate 30-minute requests returned HTTP 200 with an error object. CO-OPS documents high/low only and MLLW for subordinate tide predictions.

| Station | Role | High / low offsets vs 8665530, minutes | High / low height ratios | Dec 25 morning high EST, ft MLLW |
| --- | --- | --- | --- | --- |
| [8665530 Charleston](https://tidesandcurrents.noaa.gov/stationhome.html?id=8665530) | Harbor reference and comparison control | 0 / 0 | 1 / 1 | 08:39, 6.438 |
| [8665494 IOP Pier](https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/8665494/tidepredoffsets.json) | Preferred ocean-side proxy for both IOP breaks | −25 / −28 | 0.95 / 0.89 | 08:14, 6.116 |
| [8666652 Folly River Bridge](https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/8666652/tidepredoffsets.json) | Candidate near Folly Pier, inside river | +21 / −3 | 1.01 / 0.95 | 09:00, 6.503 |
| [8666467 Folly River north](https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/8666467/tidepredoffsets.json) | Candidate behind Washout, inside river | +24 / −5 | 1.03 / 0.95 | 09:03, 6.631 |

IOP excerpts from [predictions](https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&station=8665494&datum=MLLW&units=english&time_zone=gmt&interval=hilo&format=json&begin_date=20261225&end_date=20261225) and the unsupported half-hour query.

```json
{"predictions":[{"t":"2026-12-25 06:45","v":"-0.988","type":"L"},{"t":"2026-12-25 13:14","v":"6.116","type":"H"}]}
```

```json
{"error":{"message":"No Predictions data was found. Please make sure the Datum input is valid."}}
```

Use the predicted events directly. They already include the offsets. The same high differed by 49 minutes between IOP and Folly north. That measures station differences, not the oceanfront offset. The catalogue search did not establish a Folly oceanfront station. Compare the two river series offline, label them as river proxies and keep Folly tide influence disabled until checked against beach observations. Do not infer a water level at a different beach from a height relative to another station's datum.

For an initial stage display, request a day of padding on either side. Parse GMT explicitly, sort and validate consecutive alternating extrema. Split intervals at turns, mark low→high rising and high→low falling. Treat high and low as event times. Do not invent a high/low duration or linearly interpolate heights. Missing brackets, unexpected gaps, conflicting events or unknown datum mean unknown stage. These are astronomical predictions, not observed water levels or currents.

## Breaking surf availability

The feasibility study explored whether [OpenSwells](https://www.openswells.com/developers) estimates would support a like-for-like comparison. Differences in spot coverage and sampling left no reliable estimate across the four configured breaks. The project did not adopt the service. Its guidance addresses caching and source attribution for display. This public release omits the original computed estimates, provider-response excerpts and the OpenSwells-specific probe.

The [NWS Charleston surf zone product](https://forecast.weather.gov/product.php?issuedby=CHS&product=SRF&site=NWS) can describe surf height regionally. An [October bulletin](https://forecast.weather.gov/product.php?format=txt&glossary=1&issuedby=CHS&product=SRF&site=NWS&version=6) grouped IOP and Folly and announced a seasonal suspension. The [December API check](https://api.weather.gov/products/types/SRF/locations/CHS) returned an empty @graph. None of the four NWS numerical grids exposed an explicitly named surf or breaking field. Their waveHeight is unsuitable as a breaking range. No documented, currently usable source was verified for comparable breaking heights across all four.

## Mapping to the [normalized model](../lib/forecast.ts)

| Field | Proposed live mapping and gaps |
| --- | --- |
| spotId | Retain washout, folly-pier, 56th and iop-pier. Track actual returned cells separately. |
| source | Currently restricted to simulated. Add a distinct live variant with per-component provider, model, cell/station, native cadence, retrieved time, issue time when known, freshness and proxy flags. |
| startISO, endISO | Parse Open-Meteo GMT strings and NOAA GMT explicitly as UTC. Honor NWS offsets and validity durations. Intersect supported periods into half-open UTC intervals, split at Charleston midnight, preserve DST and exclude elapsed periods. Define any hold of an instantaneous sample to the next hour explicitly. Never extend through a gap. |
| offshoreSignificantWaveFt | wave_height in metres divided by 0.3048. Combined sea state only. |
| offshoreSwellFt | swell_wave_height in metres divided by 0.3048. Keep secondary swell and wind sea as optional separate context. |
| breakingWaveFt | Null for the common live mode. Only consider verified, explicitly labeled spot estimates in a separate future evaluation. |
| swellFromDeg | swell_wave_direction in incoming degrees. Normalize 360 to 0 only for valid bearings. |
| swellPeriodSeconds | swell_wave_period in seconds. Never silently swap in peak or combined period. |
| windMph | NWS grid windSpeed in km/h divided by 1.609344 after checking the unit. Weather probe already requested mph. |
| windFromDeg | NWS grid windDirection in degrees. Preserve calm and missing values separately. |
| tide | Derive stage from bracketing CO-OPS events with explicit station identity. Keep height, datum and predictions separate from stage. |

Keep nulls explicit. The [existing scorer](scoring.md) withholds a total without breaking height and the [dashboard adapter](../lib/dashboard.ts) suppresses unscored snapshots. A future evidence-only view needs to render known conditions independently of total eligibility.

## Operating on Hobby

**Proposed policy, not load-tested.** Show the next 72 hours in Charleston time. Use hourly comparison slots, explain three-hour marine interpolation and show the usable horizon of each source. Support shorter horizons when coverage ends. Show actual coverage when a source is missing.

| Scheduled by demand | Calls on a busy day with one shared warm cache | Staleness proposal |
| --- | ---: | --- |
| Four marine points batched every 3 h plus one model metadata request per refresh | 8 + 8 | Flag after a missed refresh or model run older than 24 h. Withhold after 6 h without refresh or 30 h from initialization. |
| Four NWS grid requests hourly plus daily point discovery | 96 + 4 | Flag after 1 h without refresh or 6 h from updateTime. Withhold after 3 h without refresh or 12 h from updateTime. |
| Three padded tide event series once daily | 3 | Flag after 24 h, stop after 48 h or sooner without bracketing events. |

That is 119 HTTP requests per day including metadata, assuming no retries or evictions. An initial cold refresh takes 13. Budget conservatively for four locations per marine call (32 location queries/day). The comparison Weather alternative would add 24 batched requests daily if run hourly. Do not operate both routinely.

- [Open-Meteo terms](https://open-meteo.com/en/terms) restrict free keyless access to non-commercial use. Stay under 600/min, 5,000/h and 10,000/day. Shared Vercel IPs may throttle sooner. [Weighted accounting](https://open-meteo.com/en/pricing) can increase for large field lists or long periods. No uptime guarantee. Open-Meteo support confirmed eligibility for this non-monetized portfolio. See the [permission and usage conditions](provider-permission.md), including the 300,000 monthly limit. Display [CC BY 4.0](https://open-meteo.com/en/licence) credit, link the licence, name the upstream providers and disclose unit conversions and derived rankings. Verify attribution for any Best Match models before display.
- NOAA probes needed no credentials. Identify the app with a contact User-Agent for [NWS](https://www.weather.gov/documentation/services-web-api). Its rate limit is unpublished. CO-OPS throttles heavy traffic, requests spacing, and accepts an application identifier. Credit NOAA/NWS and CO-OPS, respect third-party exceptions and avoid presenting derived scores as official or endorsed. See [NWS reuse](https://www.weather.gov/disclaimer) and [NOAA guidance](https://psl.noaa.gov/data/obs/download/DownloadUsage.html).
- Use server-only, fixed-key loaders per product with explicit [Next cache lifetimes](https://nextjs.org/docs/app/api-reference/functions/cacheLife) and verify warm/cold behavior on Hobby. [Vercel Runtime Cache](https://vercel.com/docs/runtime-cache) is shared across Hobby projects in a team. Namespace keys, expect eviction and regional misses, cap requests and avoid per-visitor fan-out. [Hobby cron](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) is limited to daily execution. Refresh on demand, without an hourly job or database.
- Validate units, monotonic times, overlaps, finite values and error bodies. Retain the last known good response only within its age limits, visibly mark stale values and exclude stale essentials from ranking. A cache miss may leave nothing to show. On 429 respect Retry-After and stop requests to that host. Use bounded timeouts, backoff and per-source error isolation. Show issue and retrieval times separately. Never mix mock and live values. Test hosted egress and actual cache hit rates before rollout.

## Proposed implementation

**3B — Data adapters and evidence.** Keep simulation as the default. Normalize pinned MFWAM, NWS and CO-OPS server-side with provenance and an explicit expected coverage schedule. Test conversions, variable spans, missing components, stale responses, shared cells, DST and turns using small frozen fixtures. Validate over several model runs and compare Folly river timing with beach observations. Recheck provider permissions before publishing.

**3C — Separate offshore potential comparison.** With approval, add a clearly labeled opt-in comparison. Start with favorable timing bands based on primary swell magnitude, period, directional alignment to provisional break exposure and wind speed/orientation. Require credible swell and wind throughout the window. Flag conflicting partitions. Show predicted tide timing as context for all four until like-for-like beach proxies are validated, then test a tide modifier consistently across the set. Avoid comparing different evidence sets. Group ties or small differences and identify shared marine cells. Prefer broad windows over exact optimal minutes. Withhold results for stale or missing core evidence. Do not drop the existing 30% breaking factor and redistribute its weight. This new indicator would describe offshore potential only, without a breaking-height formula, safety claim or personalized score.

The simulation remains three synthetic Charleston days, 06:00–20:00 ET at 30-minute intervals. Its [spot rules](../lib/spots.ts), exposure assumptions and scoring cutoffs remain provisional. No accuracy claim follows from this exploration.

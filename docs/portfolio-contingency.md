# January 1, 2027 portfolio contingency

> Historical contingency analysis. The application later launched its [Live release](live-forecasts.md).

**Decision as of December 24, 2026 in Charleston.** Ship the existing interactive Demo on time. Lead with the four-break comparison, the recommended session and its expandable explanation. Identify the dates and simulated conditions in the portfolio copy. Leave the existing Open-Meteo integration and production restriction in place. No provider migration is justified for launch.

Use December 29 as a suggested decision point. Without explicit clearance for this public promotional use and time for hosted checks, freeze Demo for release. On December 30–31 verify the portfolio link in a signed-out browser, responsive layout, keyboard controls, Demo labeling and HTTP 403 on /api/live. A reply alone does not change the server policy. Schedule any public Live change for separate approval, attribution review and cache, egress and failure testing.

## Actual NWS numerical grid check

At 2026-12-25 01:21 UTC (December 24, 8:21 pm EST), queried the [NWS API](https://www.weather.gov/documentation/services-web-api) at all eight [configured coordinates](../lib/spots.ts). For each beach and offshore pair, GET `https://api.weather.gov/points/{latitude},{longitude}` with an identifying User-Agent, then GET the returned numerical grid via `/gridpoints/{gridId}/{gridX},{gridY}`. All eight CHS grids reported updateTime 2026-12-25 00:31:58 UTC.

The release-readiness recheck at 01:26 UTC repeated all eight point and eight numerical grid requests. It reproduced the same results and update time, so this is still one forecast cycle. Daylight filtering cannot supply missing swell evidence.

For each field, match its own validTime start and ISO duration against each full UTC hour from December 25 02:00 through December 28 02:00 exclusive. Count only positive heights and periods. For bearings, zero degrees is valid. The linked endpoints roll forward. These are the first comparison hour’s waveHeight in meters and wavePeriod in seconds, followed by coverage across the horizon.

| Break | Beach CHS cell · m / s | Offshore CHS cell · m / s | Positive period hours beach / offshore | Hours with complete primary swell beach / offshore |
| --- | --- | --- | --- | --- |
| Washout | [89,72](https://api.weather.gov/gridpoints/CHS/89,72) · 1.2192 / 10 | [90,70](https://api.weather.gov/gridpoints/CHS/90,70) · 1.524 / 9 | 72 / 72 | 0 / 0 |
| Folly Pier | [87,71](https://api.weather.gov/gridpoints/CHS/87,71) · 1.2192 / invalid | [88,70](https://api.weather.gov/gridpoints/CHS/88,70) · 1.2192 / 9 | 0 / 72 | 0 / 0 |
| IOP 56th | [94,78](https://api.weather.gov/gridpoints/CHS/94,78) · 1.2192 / 9 | [95,77](https://api.weather.gov/gridpoints/CHS/95,77) · 1.2192 / 9 | 72 / 72 | 0 / 0 |
| IOP Pier | [92,77](https://api.weather.gov/gridpoints/CHS/92,77) · 0.9144 / 9 | [94,76](https://api.weather.gov/gridpoints/CHS/94,76) · 1.2192 / 9 | 72 / 72 | 0 / 0 |

- All 576 cell-hours had positive waveHeight and numeric wind speed and direction. The Folly Pier beach grid had a single wavePeriod value of 0 over `2026-12-24T18:00:00+00:00/P5DT18H`. Reject it. Variable-length spans can cover many hours with one value.
- All eight responses had empty primarySwellHeight and primarySwellDirection arrays. No dedicated primary swell period appeared. Neither waveDirection nor wavePeriod2 yielded usable values. The general wave fields do not establish a matching primary swell partition or breaking surf height.
- For example, the offshore Washout cell returned waveHeight 1.524 (wmoUnit:m) and wavePeriod 9 (nwsUnit:s), both valid from `2026-12-24T18:00:00+00:00/PT10H`. Both primary swell arrays were empty even there.
- **0 of 288 offshore break-hours** supplied the three primary inputs needed by [offshore-potential-v1](scoring.md). Keep NWS wind. Do not substitute the sea state, infer direction or redistribute missing weights. This is one update cycle. It cannot establish permanent availability.

## Direct NOAA alternatives

**GFS Wave is the better next technical experiment.** The [NOMADS Atlantic 0.16° inventory](https://nomads.ncep.noaa.gov/pub/data/nccf/com/gfs/prod/gfs.20261224/18/wave/gridded/gfswave.t18z.atlocn.0p16.f012.grib2.idx) for December 24 18 UTC, lead +12 h, listed HTSGW plus SWELL, SWPER and SWDIR each at sequences 1, 2 and 3. This confirms fields in the file. No grids were decoded. Validate the primary partition convention, units, directional convention, missing values, ocean cells and 72-hour coverage across cycles. A direct feed avoids an intermediary, though the [3A GFS sample](forecast-sources.md) suggests nearby locations may share cells. Use [NOAA model products](https://www.nco.ncep.noaa.gov/pmb/products/gfs/) to locate current runs when dated links rotate. Subsetting, GRIB2 decoding, cycle selection, caching and failure recovery add operational work. Avoid decoding dozens of files per page request.

**Nearshore Wave Prediction System (NWPS)** offers [SWAN guidance on roughly 500 m–1.8 km nearshore grids](https://polar.ncep.noaa.gov/nwps/). NOAA describes on-demand runs driven by forecast offices. The [Charleston directory](https://nomads.ncep.noaa.gov/pub/data/nccf/com/nwps/prod/er.20261224/chs/) showed 00, 06, 12 and 18 UTC that day. The 18 UTC cycle had CG0–CG3. [CG1](https://nomads.ncep.noaa.gov/pub/data/nccf/com/nwps/prod/er.20261224/chs/18/CG1/) listed a 63 MB GRIB2 file and station spectra. Investigate coastal transformation and spatial differences later. Verify subgrid boundaries, run cadence, lead times and swell partition availability before designing ingestion. No verified breaking-height forecast for these breaks follows from this inventory.

## Recorded replay feasibility

A static replay can demonstrate real historical forecast inputs without runtime calls. The lowest-risk candidate is a directly sourced NOAA forecast cycle with independently verified rights and complete matching swell and wind. The NWS JSON above cannot supply it alone. Check [NWS reuse conditions](https://www.weather.gov/disclaimer) and any product-specific or third-party exceptions. Credit the sources, document transformations and avoid implying endorsement. Omit unavailable contextual tide or obtain matching permitted predictions.

[Open-Meteo data licensing](https://open-meteo.com/en/licence) allows reuse with attribution under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its [free API terms](https://open-meteo.com/en/terms) separately restrict promotional use. Do not assume a saved response settles the acquisition or portfolio-use question. Seek explicit confirmation covering the proposed capture and replay, retain [upstream credits](https://open-meteo.com/en/docs/marine-weather-api), and keep existing research captures private pending review.

If approved, bundle one small immutable normalized snapshot with its original as-of time, issue and retrieval timestamps, validity intervals, units, grid and station IDs, source and license links, and scoring version. Validate freshness relative to the capture instant. Preserve gaps. Use a separate **Recorded forecast · Historical example** label with exact dates in Charleston time. Replace upcoming, fresh and refresh language with historical wording. Identify retrospective scoring and distinguish predictions from observed outcomes. Test offline with zero provider calls and keep the public Live restriction unchanged.

## Planning estimates

Rough effort for one developer, excluding approvals, waiting for cycles and field validation. These estimates assume the existing 3C work is available for release.

| Option | Estimated effort | Release decision |
| --- | --- | --- |
| Demo with portfolio copy and release checks | 2–4 hours | January 1 baseline |
| Replay after a complete rights-cleared normalized snapshot exists | 1–2 days | Optional later enhancement |
| Direct GFS Wave | 1–2 days for an offline extraction trial, roughly 4–7 days total for a tested live path | First post-release provider experiment |
| NWPS | 2–3 days for coverage and decoding, potentially 1–2+ weeks for integration | Longer-term feasibility work |
| NWS grid JSON alone | No viable equivalent with sampled fields | Keep wind only |

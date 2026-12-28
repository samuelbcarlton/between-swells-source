# Between Swells

Between Swells is a Charleston surf planner. It compares four breaks around Folly Beach and Isle of Palms, ranks daylight sessions and shows which windows fit a surfer’s schedule. I built it to spend less time comparing separate forecast pages when I had a limited window to surf.

[Live application](https://between-swells.vercel.app) · [Portfolio write-up](https://sbcarlton.com/projects/between-swells) · [Project documentation](docs/product-spec.md)

![Between Swells Live dashboard showing an Isle of Palms session recommendation and the Charleston coastal chart](docs/showcase/live-dashboard.png)

The screenshot shows an example Live forecast captured on December 27, 2026. Marine forecasts are from Open-Meteo, Météo-France MFWAM and E.U. Copernicus Marine Service information. Wind and tide predictions are from NOAA NWS and CO-OPS. The chart uses 2025 TIGER/Line water geometry from the U.S. Census Bureau. [Attribution and reuse notices](docs/third-party-notices.md)

## Source release

This curated source release represents Between Swells application revision `3e9a34269ec9d24b13efff02836038afdb530ef4`. It includes the application, offline tests, forecast provenance and technical documentation. The original development history and hosting connection remain in the private upstream repository. The release omits the historical OpenSwells estimates and provider excerpts and excludes the part of the research tool that fetched them. The live application uses Open-Meteo and NOAA.

For future updates, export the reviewed upstream revision, preserve these exclusions and the third-party notices, rerun the offline checks below, and record the new source revision here. The public release repository is separate from the production deployment.

## What it does

- Ranks upcoming sessions from hourly offshore swell and wind. Nearby tide predictions provide context where available. The public application opens in **Live** and offers a clearly labeled simulated **Demo**.
- Applies daylight, session duration and optional recurring availability filters in Charleston time. Schedule and surfboard preferences stay in this browser. Board suggestions are conditional on the forecast and the categories in the saved profile.
- Uses a coastal chart, Session Explorer and Swell Compass to compare locations, times and conditions. The session details explain which forecast inputs helped or limited the recommendation.

## Architecture

The Next.js App Router and React UI use TypeScript and Tailwind CSS. A gated server route fetches and caches Open-Meteo Marine, NOAA NWS wind and NOAA CO-OPS tides. Typed adapters normalize units, align validity intervals and preserve source timestamps and freshness. Deterministic functions rank complete sessions with an 80% weight for average quality and 20% for the weakest interval. Availability changes eligibility. Demo uses offline observations and its own scoring method.

[Forecast pipeline and caching](docs/live-forecasts.md) · [Scoring and board assumptions](docs/scoring.md) · [Original provider comparison](docs/forecast-sources.md)

## Run locally

Use Node.js 26.x and npm. No account, provider credential, environment file or private asset library is needed to run Demo and the offline tests.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) for Demo. For a deliberate local Live check, stop the server and start `BETWEEN_SWELLS_LIVE=1 npm run dev -- --hostname 127.0.0.1`. Live uses the providers’ network services and requires compliance with their terms. The hosted Preview and Production gates are separate. Review the [release checklist](docs/release-checklist.md) before changing either gate.

```sh
npm run lint
npx next typegen
npx tsc --noEmit
npm test
npm run build
```

The offline tests cover daylight and time changes, scoring, missing or stale providers, scheduling and board suggestions. The optional `scripts/smoke-live.mjs` and `scripts/explore-forecasts.mjs` are networked operator checks. Avoid repeated probes and keep raw responses out of Git.

## Limits and licenses

Offshore surf potential is a provisional comparison. It provides no breaking-wave-height estimate, safety assessment or field-validated accuracy. A nearby tide prediction may be a river proxy, and availability depends on the providers. Live and Demo scores express different methods. [Method and data limits](docs/scoring.md)

Open-Meteo confirmed that the personal, non-monetized portfolio qualifies for free API use. A deployment that monetizes the project or provides commercial services needs a separate commercial arrangement. Keep attribution and the documented usage limits. The repository grants no blanket license to the original project code. Bundled fonts and third-party source and data retain their own terms. [Provider conditions](docs/provider-permission.md) · [Third-party notices](docs/third-party-notices.md)

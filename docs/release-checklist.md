# Live release checklist

The [public site](https://between-swells.vercel.app) opens in Live and includes the labeled simulated Demo. Review changes to Live on a protected Preview before releasing them. Open-Meteo confirmed that the personal, non-monetized portfolio qualifies for free API access. [Provider permission and conditions](provider-permission.md)

The public source release is separate from the hosting project. These steps concern operator verification of the existing deployment.

## Prepare the Preview

1. Confirm that local main, GitHub main and the public deployment match. Confirm that the public home has its simulated label and GET `/api/live` returns 403.
2. Use the existing Vercel project and its private upstream GitHub repository, Node.js 26 and the existing Next.js settings. Check Vercel Authentication Standard Protection and use the immutable Preview deployment URL. Scope `BETWEEN_SWELLS_PREVIEW_LIVE=1` to the controlled deployment. Leave the separate production switch unset.
3. Run ESLint, TypeScript, the offline Node tests and the production build. Deploy the reviewed feature commit as a Preview.
4. Verify signed-out requests to the Preview home and forecast endpoint get an authentication challenge. Use authorized access for the remaining checks.

## Verify the Preview

- Make one initial forecast request and a small burst of warm requests. Compare the API snapshot time and per-source retrieval timestamps. Inspect provider call outcomes and region in the Vercel logs. Keep cache misses and retries bounded. [Forecast pipeline and limitations](live-forecasts.md)
- Check the four locations, Charleston-local times, overnight inspection, daylight sessions, duration and availability filtering, conditional board ideas, and source and methodology disclosures.
- Exercise throttling, timeouts, stale or missing data, and the explicit simulated fallback with fixtures. Verify the actual forecast response and browser requests contain no credentials.
- Check keyboard navigation and layout at desktop, tablet and mobile widths. Test physical iPhone Safari, including larger text and VoiceOver, before approving public Live.
- Review the independent findings and capture the rendered dashboard with the forecast mode visible. Confirm the public deployment still serves the same baseline.

## Protected Preview evidence

On December 27, 2026 at 4:19 pm EST, one cold request in Vercel region `iad1` produced nine upstream calls. Vercel logs attributed one call each to the Open-Meteo Marine endpoint and model metadata, four to NWS and three to NOAA CO-OPS. Two concurrent follow-up requests recomputed the snapshot clock and reused every source retrieval timestamp, with zero additional upstream logs. Observed end-to-end times were about 1.8 seconds cold and 145–146 milliseconds warm. These checks measured warm reuse within one region. Cache eviction and concurrent cold starts on separate instances can raise upstream traffic.

All four breaks returned 72 consecutive hourly records with fresh swell, wind and tide. The leading default session from that snapshot was Isle of Palms 56th Street on Wednesday, December 30, 3–5 pm EST. It scored Good (83.5) with about 1.4 ft primary offshore swell, 9.5 s period and 5 mph northwest wind. The measurement describes offshore swell. Breaking height and safety are unknown.

Chromium checks passed at 320, 768 and 1440 CSS pixels with no detected WCAG 2.0/2.1 A or AA axe violations. The tests exercised keyboard selection and the compass, Charleston midnight inspection in a Honolulu browser, schedule persistence and duration rounding, conditional board advice, source disclosures and Demo fallback after simulated rate limiting, network failures and stale data. A browser request against the Preview rendered the real forecast without requesting data directly from providers. Physical iPhone Safari and longer-running cache behavior were outside this verification.

## Public release

After owner approval, enable `BETWEEN_SWELLS_PRODUCTION_LIVE=1` for the production deployment and merge the reviewed change to `main`. Verify the deployed commit, production Live request behavior and fallback on the public domain. If Live should be disabled, remove the production opt-in and redeploy, or restore the previously verified Demo deployment with owner approval.

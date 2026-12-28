# General surf recommendations

**Simulated forecast.** All rules, weights, cutoffs and explanations are provisional and unvalidated. A condition score measures fit to these rules. It says nothing about personal ability, forecast confidence or safety. Review [spot assumptions](../lib/spots.ts) with local surfers before relying on them.

## Interval quality

[Scoring settings](../lib/scoring.ts) apply to all breaks. Supply a complete settings object to `scoreInterval` or `recommend` to override the defaults. Weights must be finite, nonnegative and have a positive sum. Each factor contributes its 0–100 score times its weight divided by the sum of all configured weights. Comparisons use unrounded scores.

| Factor | Weight | Provisional calculation |
| --- | ---: | --- |
| Wind | 30% | Full credit through 3 mph. Above that, decline linearly to zero at a speed limit that varies linearly from 28 mph offshore to 11 mph onshore. Use the shortest angle to the spot's offshore bearing. |
| Breaking surf | 30% | Average the scores for the low, midpoint and high estimates. Each gets full credit inside the spot's preferred range and falls linearly to zero at 2 ft outside it. |
| Swell period | 15% | Full credit in the preferred range, falling linearly to zero at 5 s outside it. |
| Swell direction | 15% | Full credit at the preferred incoming bearing, falling linearly to zero at 120° deviation. |
| Tide | 10% | Preferred stages receive 100, other known stages receive 45. |

An interval must reach 70 overall. Both wind and breaking surf must score at least 1 each so an otherwise ideal interval cannot compensate for a zero in either. Confirmed flat surf is always excluded.

## Evidence and uncertainty

All five factors require observations, even when a weight is zero. Wind direction is unnecessary at a measured 0 mph. A missing input leaves the affected factor and total unknown. Available factors still have individual assessments. Invalid records are rejected with their field names. Unknown offshore fields are expected and do not affect scoring.

[Offshore observations](forecast-sources.md) do not establish breaking height. Demo withholds sessions without breaking height. Live has its own eligibility rules below. Never redistribute missing weights or infer breaking height from offshore values.

## Session selection

[Session detection](../lib/recommendations.ts) sorts each break separately. Duplicate and overlapping records invalidate every participant, including nested records. A gap, conflict, missing score or unfavorable interval ends the run. Intervals are grouped by their Charleston start date. Sources spanning midnight should split observations at local midnight before daily comparisons.

Choose one 90-minute session per qualifying run by default. The configurable minimum also sets the comparison duration, keeping candidates equal in length. The full run boundaries are included for flexibility. Test windows starting or ending on observation boundaries and weight partial intervals by actual elapsed time. This assumes constant conditions within each interval. Sampling more frequently would not create new evidence.

- Quality combines 80% of the time-weighted average and 20% of the lowest interval score.
- Consistency is 100 minus the difference between highest and lowest scores. It is descriptive. The weakest-interval term already penalizes deterioration.
- Ties favor higher minimum quality, then earlier start, then ascending spot ID.
- The explanation uses each factor's weakest observation within the selected session. It reports up to two leading contributions scoring at least 80 and the largest weighted shortfall below 80. See the interval assessments for the remaining evidence.

An empty result distinguishes insufficient coverage from observed conditions that failed to qualify. The incomplete flag tracks invalid or missing required data, overlaps and within-day gaps in supplied series. Absent breaks are listed separately. An omitted leading or trailing interval cannot be detected without an expected schedule. Surface gaps in comparisons during dashboard integration.

## Reproduce the simulation

Run `npm test` on Node.js 26. For a local summary from the repository root, run the following command.

```sh
node --input-type=module <<'JS'
import { simulatedForecasts } from "./lib/simulated.ts";
import { charlestonTime } from "./lib/forecast.ts";
import { recommend } from "./lib/recommendations.ts";

const { sessions } = recommend(simulatedForecasts());
console.table(sessions.map(s => ({
  day: s.localDay, break: s.spotId,
  startET: charlestonTime.format(new Date(s.startISO)),
  endET: charlestonTime.format(new Date(s.endISO)),
  score: s.conditionScore.toFixed(1), explanation: s.explanation
})));
JS
```

## Live · Offshore Surf Potential v1

[offshore-potential-v1](../lib/live/potential.ts) estimates how well offshore swell and local wind fit provisional rules. It does not predict breaking wave heights. Category labels describe rule fit only. Neither a high score nor a complete forecast measures confidence, safety, daylight or personal suitability.

| Factor | Weight | Provisional rule |
| --- | ---: | --- |
| Wind | 35% | Same light wind and angular speed curve as Demo. Wind from 315° is assumed offshore for all four breaks. Require at least 20/100. |
| Primary offshore swell | 25% | Linear from 0 at zero feet to 100 at 3 ft, then capped. Require at least 1 ft. This saturation point is independent of preferred breaking heights. Large swell receives no further credit or safety assessment. |
| Primary period | 20% | Full credit in the spot range, falling to zero 5 s beyond either end. |
| Exposure | 20% | Full credit at the spot bearing, falling to zero 120° away using the shortest angular distance. |

[Spot assumptions](../lib/spots.ts) use 135° at both Folly breaks and 112.5° at both IOP breaks. Period ranges are 10–14 s at Washout, 9–13 s at Folly Pier, 9–14 s at 56th and 8–12 s at IOP Pier. Validate exposure, wind limits and the independent magnitude curve against local observations across multiple seasons.

Require fresh marine and wind sources and valid hourly measurements for all four factors. Calm wind needs no direction. Missing, invalid, unknown-age, stale or expired essentials mean **Insufficient data**. Contextual tide, secondary swell, combined sea height and wind waves carry no weight or penalties.

Add the weighted contributions without rounding. Below either hard floor, classify the hour as **Poor** regardless of the sum. Otherwise Excellent starts at 85, Good at 70, Fair at 55 and Poor below 55. These are provisional planning bands. Only Good and Excellent hours qualify.

For each continuous run, compare all starts of the selected whole-hour duration (default two hours). Gaps, duplicates, overlaps and ineligible hours break continuity. Equal hourly lengths make a simple mean time-weighted. Use the same 80% mean and 20% weakest-hour formula, explanation rules and deterministic tie order as Demo. Group by Charleston start date and use elapsed UTC time across daylight-saving changes. Availability breaks a run even when hourly scores remain high. Small differences within a band deserve little emphasis given interpolation and shared cells.

## Daylight availability for both methods

[Availability](../lib/availability.ts) is a predicate on break ID and UTC start and end instants. Both engines default to daylight. The [schedule filter](../lib/preferences.ts) combines this predicate with Charleston-local windows before forming runs. Keep all observations and scores for inspection. Only complete slots inside daylight qualify, including exact sunrise starts and sunset ends. Discard straddling slots from the run rather than shortening sessions or implying minute-level forecast resolution. This can omit nearly 30 minutes at each edge in Demo and nearly an hour in Live. Default sessions require 90 and 120 minutes respectively. Schedule matching and the daylight reference use the same effective duration and unchanged factor scores.

Use the beach coordinates and America/New_York calendar day. Compute solar declination and equation of time from [USNO approximate solar coordinates](https://aa.usno.navy.mil/faq/sun_approx). Iterate the sunrise and sunset hour angles three times from solar noon at the [conventional sea-level altitude of −0.8333°](https://aa.usno.navy.mil/faq/RST_defs). UTC arithmetic lets sunset fall on the next UTC date. Local date selection and presentation use the time zone database. No runtime solar service is needed.

Washout reference checks use the [USNO one-day service](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-03-08&coords=32.6737,-79.9002&tz=0) in UTC for March 8, June 21, November 1 and December 25, 2026. June 21 sunset comes from June 22 UTC. All eight events agreed within one minute of the published minute values. These are estimates for an unobstructed horizon and typical refraction. Weather, visibility, hazards and safety remain unassessed.

## Release scoring review

Keep v1 weights, thresholds and curves unchanged pending evidence. The following are consequences of the current design with other factors at full credit.

| Input | Result | Implication |
| --- | --- | --- |
| Primary swell just below 1 ft vs exactly 1 ft | Blocked vs 83.3 (Good) | A small measurement change can cross the eligibility floor. |
| 1.2 ft primary swell | 85 (Excellent) | Light wind, period and direction can overrate weak swell. |
| 3 ft vs 8 ft primary swell | Both 100 | The plateau gives no distinction for exceptional size or possible excessive power. |
| Wind factor exactly 20 | 72 (Good) | Marginal wind can qualify alongside strong other factors. |
| Period or direction factor zero with valid input | 80 (Good) | A poor individual match can be offset by the remaining factors. Missing inputs still block scoring. |

These tradeoffs, hourly interpolation and a run defined by consecutive scores at or above 70 can produce broad windows. Daylight narrows scheduling without changing those tradeoffs. Compare weak, moderate and large swell episodes against independent local observations over multiple cycles before deciding whether to change the curve, add upper bounds or raise eligibility floors. Track false positives and missed windows separately. No implementation defect in the scoring arithmetic was identified.

## Board ideas

The [board rules](../lib/boards.ts) run after session selection. They use the saved category and all intervals in the selected session, excluding the rest of the surrounding window. Keep a board only if it qualifies in every interval. Return all matches in quiver order without scores or tie-breaking. Missing required evidence, mixed forecast modes or no matching category yield no suggestion. Other is available for recording boards without a rule.

**Demo** checks that the entire simulated breaking range stays within an inclusive provisional band. The bands overlap deliberately to allow different approaches in the same surf.

| Category | Simulated breaking range |
| --- | --- |
| Longboard, groveler | 1–3 ft |
| Midlength | 1–4 ft |
| Fish | 2–4 ft |
| Performance hybrid | 2–5 ft |
| Performance shortboard | 3–6 ft |

**Live** first requires a qualifying session from the existing fresh swell and wind assessment. Board selection then considers primary offshore swell from 1 ft up to but excluding 4 ft, with periods from 6 through 16 seconds. Outside that limited trial range, withhold the suggestion. Never convert offshore values to breaking heights. Compare unrounded values and round only for display.

| Offshore evidence | Conditional categories |
| --- | --- |
| Below 2 ft and below 10 s | Longboard, midlength, groveler, fish |
| At least 2 ft and at least 10 s | Performance hybrid, performance shortboard |
| Remaining combinations inside the trial range | Midlength, fish, performance hybrid |

The working assumption favors glide in softer conditions, performance shapes with more push and versatile options when signals differ. These are unvalidated examples. Local wave shape, sandbars, actual board design and rider fit can change the choice. The rules cannot establish safety or breaking conditions. The profile's experience, stance and preferred wave notes, plus board dimensions and volume, have no scoring or selection rule. General suitability and offshore potential calculations are unchanged.

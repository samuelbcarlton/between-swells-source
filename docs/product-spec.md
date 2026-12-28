# Between Swells

Between Swells helps a surfer decide when to paddle out, where to go, and which board to bring. The mobile dashboard should lead with a suggested session and explain the conditions behind it. Demo uses simulated data. Live offers a separate offshore assessment. It leads on approved deployments, with Demo available as a simulated alternative.

## Launch area

Start in Charleston, South Carolina, with four breaks.

- Isle of Palms 56th Street
- IOP Pier/Windjammer
- Folly Beach Washout
- Folly Beach Pier

Use Charleston local time (`America/New_York`) for dates, session windows, and availability, even when the device is elsewhere. Show the time zone and label units for every measurement. Distinguish wave height from swell height when both are available.

## Planning a session

1. **Scan several days.** Show the best available windows by day, with the break, start and end times, and a short reason for each ranking. Let surfers inspect the underlying conditions.
2. **Compare breaks.** Show conditions at the same time across the four breaks, using consistent units. Explain meaningful tradeoffs, such as a better wave size match versus less favorable wind.
3. **Personalize the plan.** Let surfers edit skill level, stance, preferred wave characteristics, availability, session duration, and board quiver. Save preferences in browser local storage and restore them on return. Explain that settings are local to this browser. If storage is unavailable, allow temporary use and indicate that changes will be lost.
4. **Choose a board.** Suggest a board from the saved quiver and give a brief reason tied to the expected waves and surfer. With no usable board information, invite the surfer to add a board.

## Current dashboard

**Demo** uses the [general scoring rules](scoring.md) to feature the highest-ranked qualifying session on each Charleston day. By default it shows a 90-minute recommendation within the full favorable window. Whole-number scores summarize condition suitability. **Why this session?** expands to show each factor’s time-weighted score and points toward the mean, followed by the weakest-interval adjustment.

**Same time** compares all breaks at the featured start. **Best per break** shows each break’s own qualifying time, score and explanation. A day without a recommendation shows availability by break. Unfavorable conditions and insufficient data have separate messages. Schedule filtering is available in both modes. An optional board suggestion follows the featured session.

**Live** defaults to the strongest two-hour offshore window in the next 72 hours. Group starts by Charleston date, retain local time zone abbreviations through daylight-saving changes and show the full continuous window. Keep overnight hours visible for inspection. Both modes restrict sessions and surrounding windows to complete daylight forecast slots at each beach. Apply availability separately from scoring. Daylight does not establish safety. Show Excellent, Good, Fair, Poor or Insufficient data, with numeric contributions available on expansion. Show partial coverage, shared marine cells, source freshness, attribution and tide proxy limitations. Keep same-hour inspection and best-per-break comparisons available on unsuccessful days.

## Schedule preferences · Milestone 4A

Use a versioned browser-local schedule. Default to all daylight with the existing per-mode durations. Allow multiple recurring windows for weekdays and weekends in America/New_York. Reject malformed times, overlaps, zero-length and overnight windows. Adjacent windows form one continuous block. An empty group means no availability for those days. Display a notice when stored settings cannot be restored or changes cannot be saved. Support reset and temporary use without storage.

Compare 60, 90, 120, 150, 180 or 240 minutes of consecutive favorable, fully available observations. Demo uses native 30-minute slots. Live uses whole hours, rounding half-hour requests up and explaining the adjustment. Keep the best daylight result at the same effective duration as a separate reference. Open the best schedule match across the horizon. Identify a schedule conflict when a daylight session exists but no scheduled session fits. Show the general forecast for inspection without substituting a recommendation.

Calculate both views in the browser using the same scoring rules. The guarded Live route returns normalized provider data, including freshness and provenance. A time match says nothing about skill, safety or preferred conditions. Per-date exceptions remain outside this release.

## Surf profile and quiver · Milestone 4B

Keep the profile optional and collapsed by default. Allow experience level, regular or goofy stance, free-text preferred wave characteristics and a list of named boards. Each board has a category, optional dimensions and optional positive volume in liters. Allow additions, edits and removals in a draft. Save explicitly. Offer the example quiver only when the draft is empty and leave unspecified measurements blank.

Version 2 reads the existing browser-local storage key. Migrate valid version 1 schedules in memory, retaining both window groups, duration and enabled state. Write version 2 on the next save. When a version 2 profile is invalid, retain the valid schedule and display a notice. Keep a valid profile if the schedule needs resetting. No profile fields are sent to the server.

Show board ideas only for an actual featured session and a configured quiver. Use [provisional category rules](scoring.md#board-ideas) across every session interval. Return all matching boards or explain why no suggestion applies. Experience, stance, preferred waves, dimensions and volume provide context only. None affect condition scores, availability or board selection. Keep Live suggestions explicitly conditional on checking the break.

## Recommendation behavior

- Before a profile exists, label rankings as general. For personalized results, only rank sessions that fit the surfer's availability and full session duration. If none fit, explain why and let the surfer adjust the constraints.
- Start with explainable rules. Show the main positive and negative factors for each score and distinguish condition quality from personal fit. For example, a clean morning window may rank lower if waves exceed the surfer's preferred range.
- Treat missing observations as unknown. Flag incomplete comparisons and withhold recommendations when essential inputs are missing. Never present a score as a safety guarantee or claim validated accuracy.

## Forecast integrity

Display **Simulated forecast** prominently on every forecast and recommendation view using sample data. Keep sample data separate from live sources. Live uses MFWAM via Open-Meteo, NOAA NWS numerical wind and NOAA CO-OPS tide predictions. Production Live was approved and remains controlled by a dedicated environment gate. Open-Meteo support confirmed eligibility for this non-monetized portfolio use.

Breaking wave height remains required for Demo scoring and has no verified live source. Live uses a separately versioned Offshore Surf Potential method. Never convert offshore height to breaking height or compare the two scores directly.

Before connecting a provider, assess coverage for each break, available measurements, units, time resolution, update frequency, licensing, cost, and reliability. Document gaps and the selection rationale. Once connected, show source and update time, flag stale data, and never silently replace unavailable live values with simulated ones.

## Interface

Use muted blues and greens, warm off-whites, clean typography, and generous spacing. Keep the leading session readable on a phone without horizontal scrolling. Extend the layout for larger screens. Use accessible contrast, visible keyboard focus, labeled controls, and text alongside color indicators.

## Milestones

1. **Responsive dashboard (completed).** Show multiple days and all four breaks on mobile and desktop with clearly labeled simulated fixtures.
2. **Explainable recommendation engine using simulated forecasts (completed).**
   - **2A — Forecast foundation.** Normalize intervals, configure provisional spot rules, generate multi-day scenarios and test data validation.
   - **2B — Recommendation logic.** Score conditions, detect consecutive sessions, rank breaks and windows, explain results and automate tests for those behaviors.
   - **2C — Dashboard integration.** Present general rankings, explanations, comparisons, incomplete data and days without qualifying sessions.
3. **Live forecast integration.** 3A assessed [provider feasibility](forecast-sources.md). 3B normalized hourly observations. 3C adds [local live comparisons](live-forecasts.md) and separate offshore scoring. Public Live followed hosted checks and owner approval.
4. **Personalization and board recommendations.**
   - **4A — Schedule and duration.** Apply browser-local schedule preferences to daylight sessions.
   - **4B — Surf profile and quiver.** Offer optional, explainable board suggestions for the featured session.
5. **Final testing, deployment verification and portfolio documentation.** Verify the complete experience on Vercel and document setup, data sources, scoring assumptions and limitations.

Session feedback and optional AI capabilities remain outside this roadmap.

Authentication, databases, machine learning, AI chat, notifications, and worldwide spot coverage require explicit approval.

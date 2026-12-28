# Future ideas

The current release focuses on live forecast integration in Milestone 3 and basic personalization through explicit preferences in Milestone 4. The ideas below require separate review. Milestone 3 adds no journal or forecast persistence, authentication, notifications, LLM services or machine learning.

## Session Log — Personal surf journal

Offer a mobile-friendly **Log a session** action on the dashboard. Start by asking whether the surfer paddled out or checked conditions and decided to pass. Both outcomes can contribute observations.

- **Quick entry.** Ask for the break, local date, exact start and end times, board, observed breaking wave height with units, wave characteristics such as shape and consistency, perceived forecast accuracy, enjoyment rating and additional notes.
- **Conditions check.** Record the visit time, what the surfer saw and an optional reason for passing. Leave board, surf duration and enjoyment unset. A skipped session should never count as a poor enjoyment rating.
- **Free text.** Accept natural-language entries typed or dictated through the phone keyboard. Preserve the original text alongside any structured fields so the surfer can revisit details and correct interpretations.

Define a shared entry schema with explicit units, time zone, outcome and optional fields. Decide how to protect, export and delete private notes before choosing storage. A future opt-in LLM could propose values from the text. Validate the proposal against the schema, flag ambiguity, leave unknowns blank and require the surfer to review and confirm before saving. Manual entry should work independently.

## Historical forecast snapshots

Preserve the forecast and recommendation available when the surfer made the decision. Link a session or conditions check to an immutable snapshot by break and overlapping forecast intervals. Keep the recommended window and actual visit times separate.

- Record provider, model, grid or station, retrieval time, model issue time when available, forecast validity intervals, lead time, input values and units, scoring algorithm version, configuration and recommendation output.
- Prevent hindsight leakage by linking the exact snapshot shown when possible. Otherwise use a documented cutoff before the session or check and label the match as inferred. Exclude forecasts retrieved after the cutoff even if their model issue time was earlier. If no eligible snapshot exists, leave the comparison unavailable.
- Keep observed conditions, perceived forecast accuracy and personal enjoyment separate. Evaluate forecast error only for comparable quantities, locations and times. A beach estimate of breaking height cannot verify offshore swell height.

Review provider retention and redistribution rights before archiving forecasts. Define snapshot identifiers, retention periods and deletion rules for links to private entries. Preserve the original recommendation when scoring rules change.

## Your Surf DNA — Adaptive personalization

Start with personal session analytics. Compare enjoyment across breaks, boards, swell height, period and direction, wind and tide. Show sample counts and missing observations alongside each pattern. Explain similar-session matches by showing which conditions aligned and where they differed.

Use confirmed Session Log entries for observed patterns and pre-session snapshots for evaluating recommendations. Account for selection bias by showing checks and skipped opportunities separately. Revisit patterns as skill levels change. Sparse histories or missing observations should leave explicit preferences in control.

Validate gradual adjustments to personal suitability against later sessions held out from fitting. Keep general condition scores independent and let surfers inspect, override or reset adjustments. Consider statistical or machine learning models only once enough representative observations exist to test whether they improve on explicit preferences and simple matching.

## Post-session notifications

Offer optional mobile push reminders after a planned or recommended window. Link directly to a prefilled Session Log draft with the break, proposed times and relevant snapshot. Ask the surfer to confirm whether they surfed, correct actual times and supply observations before saving.

- Investigate installable progressive web app (PWA) support for push, permissions and deep links on target phones before considering native development.
- Plan for opt-in scheduling, local quiet hours, duplicate suppression and cancellation when plans change. Reuse reminder preferences with Code Red where appropriate. Keep private notes off the lock screen.
- Investigate optional Garmin activity imports for session timing. Verify API availability, usage terms and user permissions first. Let the surfer confirm matched activities and resolve conflicting times.

## Other future ideas

| Idea | Questions and architectural implications |
| --- | --- |
| Code Red | Proactively flag unusually favorable opportunities and meaningful forecast changes. Decide how configurable thresholds, local quiet hours and consent work. Deduplicate by break and overlapping session window across successive runs. Delivery would require a scheduler and notification history. |
| Strike Mission | Would a weekend trip from Charleston to North Carolina, especially the Outer Banks, justify the drive? Compare forecast quality and uncertainty against local options over the same weekend. Account for improvement over home, travel time, availability and multiple favorable sessions. This needs validated regional coverage, local rules and travel constraints. |
| Nearshore waves | Validate breaking surf estimates against beach observations across different tides, swell directions and seabed conditions. Preserve offshore inputs and identify model versions and uncertainty. |
| Accounts and synchronization | Evaluate consent, identity, export, deletion and conflict resolution before adding cross-device storage. |
| More regions | Verify anchors, local time zones, tide proxies, grid coverage and exposure rules for each new region. |
| OpenSwells supplement | Validate actual coverage, reliability, licensing, attribution and quotas before considering an optional adapter. Keep estimates distinct from measurements. |
| Multi-provider agreement | Align units, validity periods, locations and model lineage before comparing forecasts. Shared upstream models can agree without providing independent evidence. |

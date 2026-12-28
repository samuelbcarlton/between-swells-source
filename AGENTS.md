<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Between Swells

Read [the product specification](docs/product-spec.md) before changing product behavior. Work in manageable increments. Explain major architectural choices and their tradeoffs to the developer.

## Implementation

- Use Next.js App Router, React, TypeScript, Tailwind CSS, npm, and ESLint. Use GitHub for collaboration and Vercel for deployment.
- Keep route composition in `app/` and reusable, accessible, mobile-first UI in `components/`. Keep data access, forecast processing, and recommendation logic separate from rendering and from one another.
- Use typed models with explicit units and timestamps. Normalize forecast data before scoring. Interpret Charleston dates and availability in `America/New_York`, accounting for daylight saving changes.
- Prefer pure scoring functions with explicit inputs and explainable outputs. Keep provider calls, browser storage, and clock reads outside scoring functions. Favor simple code that is easy to maintain and test.
- Persist initial preferences in browser local storage. Isolate browser-only access from server rendering and handle unavailable or malformed storage gracefully.

## Boundaries

- Clearly label simulated forecasts and derived recommendations until a suitable provider has been evaluated and integrated. Never invent live data, supported integrations, or validated scoring accuracy.
- Keep credentials and secrets out of source control and client bundles. Never use confidential employer or client data, code, or documents.
- Obtain explicit approval before introducing authentication, databases, machine learning, AI chat, notifications, or worldwide spot coverage.

## Verification

Run relevant checks before declaring work complete. Review documentation diffs and check whitespace. For code changes, run `npm run lint`, relevant available tests, and `npm run build` when applicable. Check mobile layouts and keyboard navigation for UI changes. Test scoring boundaries, missing data, and local time transitions when those rules change. Report results, skipped checks, and known limitations.

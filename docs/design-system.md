# Lowcountry Modern

Between Swells borrows the hierarchy of a coastal field report. The masthead identifies the publication, the dateline establishes place and provenance, and the largest type answers where to go. A reader can check the evidence without leaving the page.

## Shared portfolio principles

Begin with the reader’s decision. Use a recognizable masthead, short labels, legible measurements and a quiet page surface. Let typography establish hierarchy before adding borders. Provide a textual route to every data interaction.

### Materials

Use the named custom properties in [globals.css](../app/globals.css) as a starting vocabulary. Select a few accents per project.

| Token | Value | Role |
| --- | --- | --- |
| Oyster | `#F6F3EB` | Paper and reverse text |
| Ironwork | `#202C2B` | Body copy and major rules |
| Atlantic | `#263E53` | Headlines and instrument ground |
| Sea Glass | `#789A92` | Divisions on Atlantic |
| Spartina | `#737E56` | Reserved botanical accent |
| Charleston Brick | `#A74F35` | Provenance, focus and selected editorial emphasis |
| Weathered Brass | `#B39B69` | Reserved for large details and ornament |

Calculated contrast on Oyster is 13.0:1 for Ironwork, 10.0:1 for Atlantic and 4.97:1 for Brick. Use deep teal `#345F59` (6.47:1) or muted ink `#505E5B` (6.12:1) for secondary text. Keep the lighter accents away from small type on paper. The instrument uses Foam `#ADE0D4` and Sand `#FFCF92` against Atlantic, both above 7.5:1. Use outlines, position and explicit labels alongside color.

### Typography and space

- **Newsreader** gives place names a clear silhouette at large sizes. Its italic cuts distinguish the second word in the masthead. Use a compact line height and allow long names to wrap.
- **Inter** carries explanations, navigation and controls. Keep native form inputs at 16px or larger and allow at least 44px of control height.
- **IBM Plex Mono** aligns readings and timestamps. Keep the unit beside the value. Reserve tracked capitals for short labels.
- Serve the Latin WOFF2 files from [public/fonts](../public/fonts) with swap rendering and system fallbacks. The files came from Fontsource packages for variable Newsreader 5.3.1, variable Inter 5.3.2 and IBM Plex Mono 5.3.2. Keep each SIL Open Font License with its family. Review language coverage before reuse.
- Keep the canvas fluid with a 1120px reading limit. Group related material with 8–16px gaps and separate decisions with 24–40px of space. Use one double rule for the masthead and fine single rules within the report.

## Between Swells · Maritime field station

The Charleston chart shares the lead spread with the recommended session on desktop. Below 864 CSS pixels the recommendation comes first, followed by the chart and the instruments.

Small screens retain a horizontal three-day Demo strip. The score moves inline, observations pair into two columns and the compass follows the timeline. Do not hide critical controls behind hover.

### Instruments and evidence

The featured session stays fixed during inspection. The Explorer opens on its first slot, or the first covered slot if there is no recommendation. Changing the break keeps the same timestamp where covered. Otherwise inspection starts at the first covered interval. The featured session and board ideas keep their own time and place. Each column covers one native interval. The vertical extent shows the existing interval score on a fixed 0–100 scale. The readout gives the exact time, rounded score and eligibility context. A cross marks unavailable scores. A schedule mark requires a complete daylight slot within the saved hours. A session highlight belongs only to the featured break.

Use a native range control for touch, pointer, arrow keys, Home and End. Changes are immediate with no decorative motion. Give the selected value and compass bearings in text. The compass uses clockwise bearings toward the source, a broad swell needle, a slim wind arrow and a triangle for provisional swell exposure. Needle lengths distinguish variables and carry no magnitude information. Offshore potential cannot establish breaking height or wave shape.

### Charleston chart

[Local SVG](../public/charleston.svg) derived from the U.S. Census Bureau, [2025 TIGER/Line](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.2025.html), [Charleston County area water, FIPS 45019](https://www2.census.gov/geo/tiger/TIGER2025/AREAWATER/tl_2025_45019_areawater.zip). The archive’s ISO metadata under Use Constraints permits reuse of the uncopyrighted geometry with acknowledgment. Credit the U.S. Census Bureau on the chart and retain the source notice on redistribution. TIGER/Line is a registered trademark of the Bureau.

1. Combine the NAD83 water polygons and subtract them from the rectangle 80.06°W–79.62°W, 32.58°N–32.89°N. Exclude the disconnected southeast exterior containing 79.63°W, 32.59°N. That edge is a county coverage limit in the ocean.
2. Use the [north-up projection](../lib/chart.ts) with frame origin 80.04°W, 32.86°N, scale 1600 units per degree of longitude and standard parallel 32.73°N. Clip two units outside the 640 × 480 frame. Simplify with topology preservation at 0.58 units, omit polygons under 1.7 square units and rings shorter than six units, then round to tenths. Use even-odd fill for interior water. The 5 km bar spans about 85.5 units. Offline processing used GDAL and Shapely. The browser loads only the static drawing.
3. Project the existing [beach anchors](forecast-sources.md#locations-and-marine-grid) without moving them onto the outline. Approximate distances to the nearest original water boundary are 39 m for Washout, 58 m for Folly Pier, 212 m for 56th Street and 228 m for IOP Pier. These distances describe agreement between two datasets. They do not establish site accuracy. Minor datum differences are below the display scale. Inlets, marshes and shorelines change. The graphic provides no depths, hazards, safe routes or navigation guidance.

A brick number marks the recommendation. A dark ring shows the inspected station. Either the map buttons, the named key or the Explorer selection changes the same inspection state. Solid Atlantic and dashed Brick arrows point to the incoming swell and wind sources respectively. Their lengths are symbolic. The text below the chart repeats the selected station, time and bearings. Unknown directions have no arrow. The same selected observation drives the compass.

### Editorial photography

The supplied evening frame has a strong horizon and foreground grasses. Its best role is a project essay or portfolio opening with a caption identifying it as personal Lowcountry photography. The dashboard keeps the lead space for the interactive coast. A future photographic placement should retain the original orientation after rotation to upright, strip embedded location data and describe the scene independently of current weather and surf breaks.

## Applying the system elsewhere

For Marsh Notes, favor Spartina, field observations and specimen captions. For a portfolio, lead with project outcomes and use photography or product captures with provenance. Share the type roles, ink contrast, spacing and rules. Let each subject determine its own proportions and instruments.

# Third-party notices

The repository contains original portfolio code and illustrations, project screenshots, and the third-party materials described below. No blanket open-source license applies to the original project code. A reuse license for that code can be considered separately from the licenses for code, fonts and data from other sources.

## Geographic and forecast data

- United States Census Bureau, 2025 TIGER/Line Shapefiles, Area Hydrography for Charleston County, South Carolina, FIPS 45019. The local chart contains simplified, projected geometry with approximate surf-break positions. It is illustrative and cannot be used for navigation. TIGER/Line is a registered trademark of the Census Bureau. [Source and transformations](design-system.md#charleston-chart)
- Open-Meteo Marine API data are offered under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The marine model is Météo-France MFWAM, generated using [E.U. Copernicus Marine Service information](https://doi.org/10.48670/moi-00017). Between Swells converts units, aligns data to hourly slots, and calculates its own scores and rankings. These credits also apply to the Live screenshots, research notes and the small marine adapter fixture in `tests/fixtures/live.json`. [Open-Meteo data license and source credit](https://open-meteo.com/en/licence)
- NOAA National Weather Service supplies numerical wind forecasts. NOAA CO-OPS supplies tide predictions. The app converts wind units, aligns time windows and derives tide stages. The fixture includes small wind and tide examples for adapter tests. Predictions are presented as forecasts or transformed into contextual stages. The application does not imply government endorsement. [NWS reuse and third-party exceptions](https://www.weather.gov/disclaimer) · [NOAA CO-OPS API](https://api.tidesandcurrents.noaa.gov/api/dev/)
- [The historical provider investigation](forecast-sources.md#breaking-surf-availability) discusses OpenSwells without reproducing its estimates or response examples. Between Swells does not use OpenSwells. The investigation also records a small ETOPO1 depth check used to choose marine anchors. [OpenSwells attribution guidance](https://www.openswells.com/developers) · [NOAA NCEI ETOPO1](https://doi.org/10.7289/V5C8276M)

The data licenses are separate from API access terms. See [provider permission and conditions](provider-permission.md) for Open-Meteo's specific noncommercial portfolio permission, attribution, caching and access limits. The written correspondence remains private.

## Fonts and starter code

- The repository includes WOFF2 files for Newsreader, Inter and IBM Plex Mono. Their [SIL Open Font License notices](../public/fonts/) accompany the fonts.
- The initial repository came from Create Next App. Historical starter files and graphics retain the upstream Next.js MIT notice below. Next.js and Vercel marks identify their respective products and do not imply sponsorship. Reinstalled dependency packages retain their own license notices.

### Next.js MIT notice

```text
The MIT License (MIT)

Copyright (c) 2025 Vercel, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

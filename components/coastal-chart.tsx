import { project, stationPoint } from "@/lib/chart";
import { bearingText } from "@/lib/explorer";
import { spots, type SpotId } from "@/lib/spots";
import type { NormalizedInterval } from "@/lib/live/pipeline";
import { OpenMeteoCredit } from "./forecast-credit";

type Props = {
  selected: SpotId;
  recommended?: SpotId;
  select: (id: SpotId) => void;
  reading?: NormalizedInterval;
  when: string;
};

const stations = spots.map((spot, i) => ({ ...spot, number: i + 1, ...stationPoint(spot.id) }));

export function CoastalChart({ selected, recommended, select, reading, when }: Props) {
  const { x, y } = stationPoint(selected);
  const swell = reading?.swellFromDeg ?? null;
  const wind = reading?.windMph === 0 ? null : reading?.windFromDeg ?? null;
  const active = spots.find((s) => s.id === selected)!;
  return (
    <figure className="coast" aria-label="Charleston coast break selector, north up">
      <div className="chart-title">Charleston coast</div>
      <div className="map">
        <svg viewBox="0 0 640 480" aria-hidden="true">
          <g className="graticule">
            {[-80, -79.9, -79.8, -79.7].map((lon) =>
              <path key={lon} d={`M${project(0, lon).x} 0v480`} />)}
            {[32.8, 32.7].map((lat) => <path key={lat} d={`M0 ${project(lat, 0).y}h640`} />)}
          </g>
          <g className="map-type">
            <text x="170" y="97" textAnchor="middle">Charleston</text>
            <text x="225" y="173" textAnchor="middle" fontStyle="italic">Charleston</text>
            <text x="225" y="194" textAnchor="middle" fontStyle="italic">Harbor</text>
            <text x="126" y="252" textAnchor="middle">James Is.</text>
            <text transform="translate(308 240) rotate(-19)">Sullivan’s Is.</text>
            <text transform="translate(464 202) rotate(-24)">Isle of Palms</text>
            <text transform="translate(233 465) rotate(-23)">Folly Beach</text>
            <text x="468" y="335" textAnchor="middle" fontStyle="italic" letterSpacing="4">Atlantic Ocean</text>
          </g>
          <g transform="translate(583 243)" fill="currentColor" textAnchor="middle">
            <text y="-39">N</text>
            <path d="M0 -31L-9 12L0 5L9 12Z" stroke="currentColor" fill="none" />
            <path d="M0 -31L-9 12L0 5Z" />
          </g>
          <g transform="translate(510 438)" fill="currentColor">
            <path d="M0 -6V0H85.5V-6M42.75 0V-6" fill="none" stroke="currentColor" strokeWidth="2" />
            <text y="-14">0</text><text x="45" y="-14">5 km</text>
          </g>
          <g transform={`translate(${x} ${y})`} fill="none" strokeWidth="4">
            {swell !== null && <path transform={`rotate(${swell})`} d="M0 -12V-63M-7 -52L0 -64L7 -52" stroke="var(--atlantic)" />}
            {wind !== null && <g transform={`rotate(${wind})`} stroke="var(--brick)">
              <path d="M0 -12V-54" strokeDasharray="5 3" /><path d="M-6 -45L0 -54L6 -45" />
            </g>}
          </g>
        </svg>
        {stations.map((s) => (
          <button key={s.id} type="button" style={{ left: s.x / 6.4 + "%", top: s.y / 4.8 + "%" }}
            aria-pressed={selected === s.id} aria-label={`Inspect ${s.name}${recommended === s.id ? ", recommended" : ""}`}
            data-recommended={recommended === s.id} onClick={() => select(s.id)}>
            <span>{s.number}</span>
          </button>
        ))}
      </div>
      <figcaption>
        <div className="map-key">
          {stations.map((s) => (
            <button type="button" key={s.id} aria-pressed={s.id === selected} onClick={() => select(s.id)}>
              <span>{s.number}</span> {s.name}
              {s.id === recommended && <small>Recommended</small>}
            </button>
          ))}
        </div>
        <div className="map-reading" aria-live="polite">
          <strong>{active.name}</strong> · {when}
          <p>
            <span>Swell from {bearingText(swell)}</span>
            <span>{reading?.windMph === 0 ? "Calm wind" : "Wind from " + bearingText(wind)}</span>
          </p>
        </div>
        <p className="map-credit">
          {reading?.source === "live" && <><OpenMeteoCredit /> · </>}
          U.S. Census Bureau · TIGER/Line 2025 · Approximate sites · Not for navigation
        </p>
      </figcaption>
    </figure>
  );
}

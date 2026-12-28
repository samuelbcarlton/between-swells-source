import { charlestonDay, type ForecastInterval } from "./forecast.ts";
import { locations, type SpotId } from "./spots.ts";

type Interval = Pick<ForecastInterval, "spotId" | "startISO" | "endISO">;
export type Availability = (interval: Interval) => boolean;

const rad = Math.PI / 180;
const dayMs = 86_400_000;
const j2000 = Date.UTC(2000, 0, 1, 12);

// USNO approximate solar coordinates and conventional sea-level horizon.
// https://aa.usno.navy.mil/faq/sun_approx and https://aa.usno.navy.mil/faq/RST_defs
export function daylightBounds(spotId: SpotId, localDate: string) {
  const [latitude, longitude] = locations[spotId].beach;
  const lat = latitude * rad;
  // Use the Charleston calendar date as a UTC arithmetic origin. Summer sunset
  // can fall on the next UTC day. Never apply a fixed Eastern offset.
  const origin = Date.parse(localDate + "T00:00:00Z");
  function crossing(side: -1 | 1) {
    let minutes = 720 - 4 * longitude;
    // Refine solar position at the estimated crossing instead of holding noon fixed.
    for (let pass = 0; pass < 3; pass++) {
      const days = (origin - j2000) / dayMs + minutes / 1440;
      const anomaly = (357.529 + 0.98560028 * days) * rad;
      const mean = (280.459 + 0.98564736 * days) * rad;
      const sun = mean + rad * (1.915 * Math.sin(anomaly) + 0.020 * Math.sin(2 * anomaly));
      const tilt = (23.439 - 0.00000036 * days) * rad;
      const declination = Math.asin(Math.sin(tilt) * Math.sin(sun));
      const ascension = Math.atan2(Math.cos(tilt) * Math.sin(sun), Math.cos(sun));
      const difference = mean - ascension;
      const equationDegrees = Math.atan2(Math.sin(difference), Math.cos(difference)) / rad;
      const angle = Math.acos((Math.sin(-0.8333 * rad) - Math.sin(lat) * Math.sin(declination)) /
        (Math.cos(lat) * Math.cos(declination))) / rad;
      minutes = 720 - 4 * (longitude + equationDegrees - side * angle);
    }
    return origin + Math.round(minutes * 60_000);
  }
  return { sunrise: crossing(-1), sunset: crossing(1) };
}

// Retain original forecast slots, including those that straddle a boundary.
// Only fully available slots can contribute to a recommendation or its wider window.
export const inDaylight: Availability = ({ spotId, startISO, endISO }) => {
  const start = Date.parse(startISO);
  const end = Date.parse(endISO);
  if (!(end > start)) return false;
  const { sunrise, sunset } = daylightBounds(spotId, charlestonDay.format(start));
  return start >= sunrise && end <= sunset;
};

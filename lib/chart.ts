import { locations, type SpotId } from "./spots.ts";

// Same north-up equirectangular frame as public/charleston.svg.
// One degree of longitude spans 1600 viewBox units at the standard parallel.
export function project(latitude: number, longitude: number) {
  return {
    x: (longitude + 80.04) * 1600,
    y: (32.86 - latitude) * 1600 / Math.cos(32.73 * Math.PI / 180),
  };
}

export function stationPoint(id: SpotId) {
  const [latitude, longitude] = locations[id].beach;
  return project(latitude, longitude);
}

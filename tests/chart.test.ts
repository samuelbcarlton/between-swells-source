import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { project, stationPoint } from "../lib/chart.ts";
import { spots } from "../lib/spots.ts";

test("coastal frame is north up with east to the right and locally equal distance scales", () => {
  assert.deepEqual(project(32.86, -80.04), { x: 0, y: 0 });
  const a = project(32.73, -80);
  const b = project(32.74, -80 + .01 / Math.cos(32.73 * Math.PI / 180));
  assert.ok(b.y < a.y && b.x > a.x);
  assert.ok(Math.abs((b.x - a.x) - (a.y - b.y)) < .001);
});

test("all forecast anchors align with the local shoreline and stay distinct at 320px", () => {
  const svg = readFileSync(new URL("../public/charleston.svg", import.meta.url), "utf8");
  assert.match(svg, /viewBox="0 0 640 480"/);
  // Straight stretches of beach can have widely spaced vertices after simplification.
  const rings = Array.from(svg.matchAll(/M([0-9., -]+)Z/g), (match) =>
    match[1].split(" ").map((pair) => pair.split(",").map(Number)));
  const points = spots.map(({ id }) => stationPoint(id));
  for (const p of points) {
    assert.ok(p.x > 0 && p.x < 640 && p.y > 0 && p.y < 480);
    // Five viewBox units correspond to about 292 m, including generalization.
    assert.ok(rings.some((ring) => ring.some(([x, y], i) => {
      const [endX, endY] = ring[(i + 1) % ring.length];
      const dx = endX - x, dy = endY - y;
      const fraction = ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy);
      const t = Math.max(0, Math.min(1, fraction));
      return Math.hypot(x + t * dx - p.x, y + t * dy - p.y) < 5;
    })));
    for (const q of points) {
      if (q !== p) assert.ok(Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) * 320 * .92 / 640 >= 29);
    }
  }
});

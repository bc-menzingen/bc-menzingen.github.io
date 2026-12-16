import { baseline, floor, local, type Side } from "./match.ts";
import { horizontal as units } from "./flight.ts";

// Project the standard 13.4 × 6.1 m court into the side view. At midcourt
// depth the horizontal coordinates are exactly those of the simulation.
const halfDepth = 90;
export const far = floor - halfDepth;
export const near = floor + halfDepth;
const shortService = 500 - 1.98 * units;
const longService = baseline + 0.76 * units;
const alley = (0.46 / 6.1) * 2 * halfDepth;
const paint = 4;

export function landingCall(x: number, out: boolean) {
  const inside = Math.min(x, 1000 - x) - baseline;
  if (!out) return inside <= paint ? "Linie" : "";
  const cm = Math.round((-inside * 100) / units);
  return `${cm || "<1"} cm im Aus`;
}

export function project(x: number, y: number) {
  const depth = (y - floor) / halfDepth;
  return 500 + (x - 500) * (1 + 0.12 * depth) + 20 * depth;
}

function strip(x1: number, y1: number, x2: number, y2: number) {
  if (x1 > x2) return strip(x2, y1, x1, y2);
  return `M${project(x1, y1)} ${y1}H${project(x2, y1)}L${project(x2, y2)} ${y2}H${project(x1, y2)}Z`;
}

export const surface = strip(baseline, far, 1000 - baseline, near);
export const markings = [
  strip(baseline, far, 1000 - baseline, far + paint),
  strip(baseline, near - paint, 1000 - baseline, near),
  strip(baseline, far + alley, 1000 - baseline, far + alley + paint),
  strip(baseline, near - alley - paint, 1000 - baseline, near - alley),
];

function endLine(side: Side) {
  // All the paint belongs to the court. A centered stroke would extend out.
  return strip(local(baseline, side), far, local(baseline + paint, side), near);
}

for (const side of [0, 1] as const) {
  markings.push(endLine(side));
  for (const x of [shortService, longService]) {
    markings.push(strip(local(x, side), far, local(x + paint, side), near));
  }
  markings.push(
    strip(
      local(baseline, side),
      floor - paint / 2,
      local(shortService, side),
      floor + paint / 2,
    ),
  );
}

export const outAreas = ([0, 1] as const).map((side) =>
  strip(side ? 1200 : -200, far, local(baseline, side), near),
);

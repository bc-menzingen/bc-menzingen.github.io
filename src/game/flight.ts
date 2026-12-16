// The side view uses different scales along the floor and up the net.
// Compute forces in meters and seconds, then project back to court coordinates.
export const floor = 490;
export const net = 338;
export const baseline = 59;
export const step = 1 / 60;
export const horizontal = (1000 - 2 * baseline) / 13.4;
export const vertical = (floor - net) / 1.55;
export const gravity = 9.81;
// Aerodynamic length measured for a feather shuttle (Cohen et al., 2015).
export const dragLength = 4.6;

export type Bird = { x: number; y: number; vx: number; vy: number };

// Split gravity around the exact quadratic-drag solution for the interval.
// Drag opposes the entire velocity vector, including on the way down.
export function fly(b: Bird) {
  const halfFall = (gravity * vertical * step) / 2;
  const vy = b.vy + halfFall;
  const u = b.vx / horizontal;
  const v = vy / vertical;
  const loss = (Math.sqrt(u * u + v * v) * step) / dragLength;
  const travel = loss ? (step * Math.log1p(loss)) / loss : step;
  const dx = b.vx * travel;
  const dy = vy * travel;
  // Intersect the path with the floor within the tick. Use the same
  // interpolation for a prediction and for the actual line call.
  const lands = b.y + dy >= floor;
  if (lands) {
    b.x += (dx * (floor - b.y)) / dy;
    b.y = floor;
  } else {
    b.x += dx;
    b.y += dy;
  }
  b.vx /= 1 + loss;
  b.vy = vy / (1 + loss) + halfFall;
  return lands;
}

export function landingX(bird: Bird) {
  const prediction = { ...bird };
  while (prediction.y < floor) fly(prediction);
  return prediction.x;
}

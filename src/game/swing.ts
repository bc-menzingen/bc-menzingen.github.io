import { clamp, type Point, type Swing } from "./match.ts";

export type Sample = Point & { time: number };

export function sample(e: PointerEvent): Sample {
  return { x: e.clientX, y: e.clientY, time: e.timeStamp };
}

export function track(samples: Sample[], e: PointerEvent) {
  const moves = e.getCoalescedEvents?.();
  if (moves?.length) {
    for (const move of moves) samples.push(sample(move));
  } else samples.push(sample(e));
  // Ignore an old windup and bound memory when a pointer stays down.
  while (samples.length > 2 && samples[1].time < e.timeStamp - 250)
    samples.shift();
}

// Use distance along the swipe so dense mouse events and sparse touch events
// describe the same bend. A positive angle points down for either hand.
export function readSwing(path: Sample[], width: number): Swing | undefined {
  const start = path[0];
  const end = path[path.length - 1];
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.hypot(dx, dy) < Math.max(9, width * 0.02)) return;

  let length = 0;
  let recent = 0;
  const cutoff = end.time - 80;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    length += distance;
    if (a.time >= cutoff) recent += distance;
    else if (b.time > cutoff)
      recent += (distance * (b.time - cutoff)) / (b.time - a.time);
  }
  const duration = Math.max(16, end.time - start.time);
  const average = length / duration;
  const speed =
    (1000 / width) *
    (duration <= 80 ? average : 0.35 * average + (0.65 * recent) / 80);

  // Measure the finish over the last third instead of trusting one noisy event.
  let remaining = length / 3;
  let curve = 0;
  for (let i = path.length - 1; i > 0; i--) {
    const a = path[i - 1],
      b = path[i];
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    if (distance >= remaining) {
      const x = b.x + ((a.x - b.x) * remaining) / distance;
      const y = b.y + ((a.y - b.y) * remaining) / distance;
      const finish = Math.atan2(end.y - y, Math.abs(end.x - x));
      const bend = finish - Math.atan2(dy, Math.abs(dx));
      if (Math.abs(bend) > 0.05) curve = clamp(bend, -1, 1);
      break;
    }
    remaining -= distance;
  }
  return { dx, dy, speed, curve };
}

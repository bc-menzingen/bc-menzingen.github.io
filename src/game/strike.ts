import { floor, fly, gravity, horizontal, vertical } from "./flight.ts";
import { clamp, restitution, shot, type Point } from "./match.ts";
import type { Hit, Shuttle } from "./shuttles.ts";

// Map every page to the same court so a shuttle lands at the same percentages
// on any screen. The width spans the court and the usual drop of a fifth of the
// page puts the contact at 240, the height where strokes are neither lifted nor
// pressed down.
const width = 1000;
const height = (floor - 240) / 0.2;
export const fullSpeed = 3.2;
// Let the shuttle disappear completely before a flight ends.
const margin = 80;
// The cork and the edge of the skirt touch the floor.
const rest = 0.26;

const round = (value: number) => Math.round(value * 100) / 100;

// Near the bottom of the page the floor stays just above the edge.
export function floorBelow(y: number) {
  return Math.max(y, round(Math.min(y + 0.2, 0.95)));
}

// The path has one point per simulation step. Without a landing the shuttle
// has left the page.
export function strike(shuttle: Shuttle, { ux, uy, power, curve }: Hit) {
  const ground = floorBelow(shuttle.y);
  const bird = {
    x: shuttle.x * width,
    y: floor - (ground - shuttle.y) * height,
    vx: 0,
    vy: 0,
  };
  const speed = power * fullSpeed;
  const s = shot({ dx: ux, dy: uy, speed, curve }, bird.y);
  // A match assumes a deliberate stroke. Here a nudge only tips the shuttle over.
  const pace = (1 + restitution(s.name)) * s.pace * Math.min(1, speed / 0.4);
  const direction = ux < 0 ? -1 : 1;
  const forward = pace / Math.hypot(1, s.slope);
  bird.vx = direction * forward * horizontal;
  // Keep a high clear below the top of the page.
  const headroom = (shuttle.y * height) / vertical;
  bird.vy =
    Math.max(forward * s.slope, -Math.sqrt(2 * gravity * headroom)) * vertical;

  const path: Point[] = [{ x: shuttle.x, y: shuttle.y }];
  let lands = false;
  while (!lands && bird.x > -margin && bird.x < width + margin) {
    lands = fly(bird);
    path.push({ x: bird.x / width, y: ground + (bird.y - floor) / height });
  }
  const inside = bird.x >= 0 && bird.x <= width;
  const landed: Shuttle | undefined = inside
    ? {
        ...shuttle,
        x: round(clamp(bird.x / width, 0, 1)),
        y: ground,
        angle: direction > 0 ? rest : Math.PI - rest,
      }
    : undefined;
  return { path, ground, landed };
}

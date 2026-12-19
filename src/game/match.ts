import {
  baseline,
  dragLength,
  fly,
  gravity,
  horizontal,
  net,
  step,
  vertical,
} from "./flight.ts";
export { baseline, floor, landingX, net, step } from "./flight.ts";

// The net is at x = 500. Both players see themselves on the left.
export type Side = 0 | 1;
export type Swing = { dx: number; dy: number; speed: number; curve?: number };
export type Point = { x: number; y: number };
const other = (side: Side): Side => (side === 0 ? 1 : 0);
export const local = (x: number, side: Side) => (side ? 1000 - x : x);
export const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(n, max));

// Each stroke sets the moving string bed's speed and facing direction.
// The slope is positive downward. The far side mirrors the horizontal axis.
export function shot(
  { dx, dy, speed, curve = 0 }: Swing,
  height: number,
  timing = 0,
  x = 240,
) {
  const hand = dx < 0 ? "Rückhand" : "Vorhand";
  const power = clamp(speed, 0, 3.2);
  const bend = clamp(curve, -1, 1);
  const angle = Math.atan2(dy, Math.abs(dx)) + 0.85 * bend;
  const down = angle > Math.atan(0.45);
  // A clean strike just in front of the body transfers more racket speed.
  const contact = (1 - 0.25 * (timing - 0.25) ** 2) * (dx < 0 ? 0.94 : 1);
  // Players naturally use more racket speed from the back of the court.
  const reach = Math.exp((240 - x) / (horizontal * dragLength));
  const clearAngle = Math.atan(0.55);
  if (angle < -clearAngle) {
    const steepness = clamp(
      (-angle - clearAngle) / (Math.PI / 2 - clearAngle),
      0,
      1,
    );
    // Ease off the power gain on fast swipes for finer control near the line.
    // A deep contact needs extra pace to carry through the longer flight.
    const pace =
      (6.6 + 6.1 * power - 2.4 * Math.max(0, power - 2)) *
      reach ** 1.15 *
      contact;
    // A steeper finish adds lift. Scale it with available headroom and pace
    // because faster clears lose more vertical speed to drag.
    const room = Math.max(0, (height - 36) / vertical);
    const lift =
      Math.sqrt(2 * gravity * room * (pace / 13)) * (0.8 + 0.42 * steepness);
    return {
      hand,
      name: "Clear",
      pace: Math.hypot(pace, lift),
      slope: -lift / pace,
    };
  }
  if (down && speed > 1.05 && height < 255) {
    const steepness = clamp((angle - Math.atan(0.45)) / 0.8, 0, 1);
    const overhead = 190 - height;
    const slope =
      (0.15 +
        overhead * 0.001 +
        (0.133 + overhead * 0.0005) * steepness +
        0.026 * bend) *
      Math.exp((x - 280) / 420);
    return {
      hand,
      name: "Smash",
      pace: (10 + 11 * power) * Math.sqrt(reach) * contact,
      slope,
    };
  }
  if (speed < 0.75 || down)
    return {
      hand,
      name: height > net ? "Netzball" : "Drop",
      pace: (6.6 + 3.6 * Math.min(power, 1.3)) * reach * contact,
      slope: -0.29 + (240 - height) * 0.003 + 0.1 * bend,
    };
  return {
    hand,
    name: "Drive",
    pace: (8 + 9 * power) * reach * contact,
    slope: -0.035 + (240 - height) * 0.0011 + bend * 0.08,
  };
}

// Drops and net shots absorb more of the impact.
export function restitution(stroke: string) {
  return stroke === "Drop" || stroke === "Netzball" ? 0.22 : 0.36;
}

function player(x: number) {
  return {
    x,
    y: 315,
    destination: null as number | null,
    stride: 0,
    reachX: 0,
    reachY: 0,
    swing: 0,
    swingDuration: 0.32,
    power: 0,
    backhand: false,
    curve: 0,
    score: 0,
  };
}

export function newMatch() {
  return {
    players: [player(175), player(825)],
    bird: { x: 825, y: 315, vx: 0, vy: 0 },
    impact: null as
      null | (Point & { turn: number; age: number; strength: number }),
    hitter: 1 as Side,
    pause: 1.2,
    stroke: "",
    fault: "" as "" | "Aus" | "Netz",
    over: false,
    rally: 0,
  };
}
export type Match = ReturnType<typeof newMatch>;

export function moveTo(m: Match, side: Side, x: number) {
  if (!m.over && m.pause <= 0) m.players[side].destination = clamp(x, 60, 435);
}

function launch(m: Match, side: Side, swing: Swing, serve = false) {
  const b = m.bird;
  const p = m.players[side];
  const x = local(b.x, side);
  const lead = x - local(p.x, side);
  const timing = clamp((lead - 32) / 85 - (b.y - 240) / 500, -1, 1);
  const s = shot(swing, b.y, timing, x);
  const direction = side ? -1 : 1;
  if (serve) {
    b.vx = direction * 31 * horizontal;
    b.vy = -11 * vertical;
  } else {
    // Resolve a moving-racket collision along the string normal. An incoming
    // fast drive rebounds harder than a falling shuttle off the same stroke.
    const nx = direction / Math.sqrt(1 + s.slope ** 2);
    const ny = Math.abs(nx) * s.slope;
    const incoming = (b.vx / horizontal) * nx + (b.vy / vertical) * ny;
    const stretch = Math.max(0, Math.abs(b.y - p.y) - 26) / 90;
    const racketSpeed = s.pace * (1 - 0.25 * stretch ** 2);
    const bounce = restitution(s.name);
    const rebound = (1 + bounce) * racketSpeed - bounce * incoming;
    const arrival = Math.atan2(b.vy, b.vx);
    b.vx = nx * rebound * horizontal;
    b.vy = ny * rebound * vertical;
    const turn = arrival - Math.atan2(b.vy, b.vx);
    m.impact = {
      x: b.x,
      y: b.y,
      age: 0,
      turn: Math.atan2(Math.sin(turn), Math.cos(turn)),
      strength: clamp((rebound - incoming) / 60, 0, 1),
    };
  }
  p.power = clamp(swing.speed / 3.2, 0, 1);
  p.swing = p.swingDuration = 0.4 - p.power * 0.18;
  p.reachX = lead;
  p.reachY = b.y - p.y;
  p.destination = null;
  p.backhand = swing.dx < 0;
  p.curve = swing.curve ?? 0;
  m.hitter = side;
  m.stroke = serve ? "Aufschlag" : s.hand + " · " + s.name;
  m.rally++;
}

export function hit(m: Match, side: Side, swing: Swing) {
  const p = m.players[side];
  if (m.pause > 0 || m.over || p.swing > 0) return;
  p.power = clamp(swing.speed / 3.2, 0, 1);
  p.swing = p.swingDuration = 0.18;
  p.reachX = p.reachY = 0;
  p.backhand = swing.dx < 0;
  p.curve = swing.curve ?? 0;
  const b = m.bird;
  if (
    side !== m.hitter &&
    local(b.x, side) < 430 &&
    Math.hypot(b.x - p.x, b.y - p.y) < 112
  )
    launch(m, side, swing);
}

function point(m: Match, winner: Side, fault: Match["fault"] = "") {
  m.over = ++m.players[winner].score === 5;
  m.hitter = winner;
  m.fault = fault;
  // Freeze position but retain the incoming angle for the landing display.
  m.pause = 1.35;
  m.impact = null;
  m.stroke = "";
}

export type Controller = (m: Match, side: Side) => void;

export function advance(
  m: Match,
  controllers?: readonly (Controller | undefined)[],
) {
  if (m.over) return;
  const b = m.bird;
  for (const p of m.players) p.swing = Math.max(0, p.swing - step);
  if (m.pause > 0) {
    m.pause -= step;
    if (m.pause <= 0) {
      m.pause = 0;
      m.rally = 0;
      m.fault = "";
      for (const side of [0, 1] as const)
        Object.assign(m.players[side], {
          x: local(175, side),
          y: 315,
          destination: null,
        });
      Object.assign(b, { x: m.players[m.hitter].x, y: 315 });
      launch(m, m.hitter, { dx: 1, dy: -1, speed: 1 }, true);
    }
    return;
  }

  if (m.impact && (m.impact.age += step) >= 0.15) m.impact = null;
  const previous = b.x;
  const previousY = b.y;
  const lands = fly(b);
  if ((previous - 500) * (b.x - 500) <= 0 && b.x !== previous) {
    const atNet =
      previousY + ((b.y - previousY) * (500 - previous)) / (b.x - previous);
    if (atNet >= net - 5) {
      b.x = 500;
      b.y = atNet;
      return point(m, other(m.hitter), "Netz");
    }
  }
  if (lands) {
    if (b.x < baseline - 1e-6 || b.x > 1000 - baseline + 1e-6)
      return point(m, other(m.hitter), "Aus");
    return point(m, b.x < 500 ? 1 : 0);
  }

  // Controllers only choose where to move and when to swing. The same movement
  // and contact rules apply to humans, computer opponents and simulated games.
  for (const side of [0, 1] as const) {
    const p = m.players[side];
    const tracking = m.hitter !== side;
    const assisted = clamp(local(b.x, side) - 40, 175, 277);
    const target = p.destination ?? (tracking ? assisted : 220);
    const speed = (p.destination === null ? 285 : 650) * step;
    const dx = clamp(local(target, side) - p.x, -speed, speed);
    p.x += dx;
    p.stride += Math.abs(dx) / 19;
    const y = tracking ? clamp(b.y + 14, 140, 388) : 315;
    p.y += clamp(y - p.y, -520 * step, 520 * step);
  }
  controllers?.[other(m.hitter)]?.(m, other(m.hitter));
}

import { validId } from "./rating.ts";

export const shuttleLimit = 200;
// Changes one visitor may send at once, including those made while connecting.
export const burstLimit = 40;
export const bandColors = [
  "#1269cc",
  "#e53838",
  "#159447",
  "#9333ea",
  "#ff8614",
  "#06b6cc",
  "#e32385",
  "#facc15",
  "#0d887b",
  "#855032",
  "#93c51d",
  "#635bff",
];
export type Shuttle = {
  id: string;
  x: number;
  y: number;
  angle: number;
  color: string;
};
// The position identifies a stale hit on a shuttle that has moved since.
export type Hit = {
  id: string;
  x: number;
  y: number;
  ux: number;
  uy: number;
  power: number;
  curve: number;
};
export type Change = { drop: Shuttle } | { hit: Hit };
// The board adds the shuttle as it was before the hit. Everyone then computes
// the same flight, even a visitor who has just hit the same shuttle.
export type Update =
  | { drop: Shuttle }
  | { hit: Hit; shuttle?: Shuttle }
  | { snapshot: Shuttle[] }
  | { remove: string };

export function pickBandColor(used: string[]) {
  const available = bandColors.filter((color) => !used.includes(color));
  const palette = available.length ? available : bandColors;
  return palette[Math.floor(Math.random() * palette.length)];
}

function unit(value: number) {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

// Only forward game fields, even if a client sends extra data.
export function readChange(data: unknown): Change | undefined {
  if (typeof data !== "string" || data.length > 256) return;
  let message;
  try {
    message = JSON.parse(data);
  } catch {
    return;
  }
  if (message?.drop) {
    const { id, x, y, angle, color = bandColors[0] } = message.drop;
    if (
      typeof id === "string" &&
      validId.test(id) &&
      unit(x) &&
      unit(y) &&
      bandColors.includes(color) &&
      Number.isFinite(angle) &&
      Math.abs(angle) <= 2 * Math.PI
    )
      return { drop: { id, x, y, angle, color } };
  } else if (message?.hit) {
    const { id, x, y, ux, uy, power, curve } = message.hit;
    if (
      typeof id === "string" &&
      validId.test(id) &&
      unit(x) &&
      unit(y) &&
      Number.isFinite(ux) &&
      Number.isFinite(uy) &&
      Math.abs(Math.hypot(ux, uy) - 1) < 0.001 &&
      unit(power) &&
      Number.isFinite(curve) &&
      Math.abs(curve) <= 1
    )
      return { hit: { id, x, y, ux, uy, power, curve } };
  }
}

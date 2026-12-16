import { validId } from "./rating.ts";

export const shuttleLimit = 40;
export type Shuttle = { id: string; x: number; y: number; angle: number };
export type Hit = { id: string; ux: number; uy: number; power: number };
export type Change = { drop: Shuttle } | { hit: Hit };
export type Update = Change | { snapshot: Shuttle[] } | { remove: string };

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
    const { id, x, y, angle } = message.drop;
    if (
      typeof id === "string" &&
      validId.test(id) &&
      unit(x) &&
      unit(y) &&
      Number.isFinite(angle) &&
      Math.abs(angle) <= 2 * Math.PI
    )
      return { drop: { id, x, y, angle } };
  } else if (message?.hit) {
    const { id, ux, uy, power } = message.hit;
    if (
      typeof id === "string" &&
      validId.test(id) &&
      Number.isFinite(ux) &&
      Number.isFinite(uy) &&
      Math.abs(Math.hypot(ux, uy) - 1) < 0.001 &&
      unit(power)
    )
      return { hit: { id, ux, uy, power } };
  }
}

import ladder from "./league.json" with { type: "json" };
import type { Opponent } from "./opponents.ts";

export const league = ladder as (Opponent & { elo: number })[];
export const initialElo = 1000;
export function closestLevel(elo: number) {
  return (
    1 +
    league.reduce(
      (best, bot, index) =>
        Math.abs(bot.elo - elo) < Math.abs(league[best].elo - elo)
          ? index
          : best,
      0,
    )
  );
}
export const initialLevel = closestLevel(initialElo);
export const validId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export type Standing = { name: string; elo: number; rank: number };
export type Rankings = { self: Standing; top: Standing[] };

// Generate the same pseudonym from the random browser ID on both ends.
// No free-form names or browser IDs appear on the leaderboard.
export function playerName(id: string) {
  const first = [
    "Blitz",
    "Berg",
    "Nebel",
    "Stern",
    "Mond",
    "Wind",
    "Eis",
    "Gold",
    "Tal",
    "See",
    "Wald",
    "Rot",
  ];
  const second = [
    "fuchs",
    "luchs",
    "hase",
    "adler",
    "wolf",
    "bär",
    "spatz",
    "dachs",
    "falke",
    "uhu",
    "igel",
    "otter",
  ];
  const n = Number.parseInt(id.slice(0, 8), 16);
  return (
    first[n % first.length] +
    second[(n >>> 8) % second.length] +
    (10 + ((n >>> 16) % 90))
  );
}

export function eloDelta(elo: number, opponent: number, won: boolean) {
  const expected = 1 / (1 + 10 ** ((opponent - elo) / 400));
  return Math.round(32 * (Number(won) - expected));
}

export function trainingResult(elo: number, level: number, won: boolean) {
  const opponent = league[level - 1].elo;
  return {
    elo: elo + eloDelta(elo, opponent, won),
    level: Math.max(1, Math.min(league.length, level + (won ? 1 : -1))),
  };
}

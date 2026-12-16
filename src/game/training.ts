import ladder from "./league.json" with { type: "json" };
import type { Opponent } from "./opponents.ts";
import { eloDelta } from "./rating.ts";

type RatedOpponent = Opponent & { elo: number };
export const league = ladder as RatedOpponent[];

// Slide by one distinct rating at a time. Ties always enter and leave together.
const ratings = [...new Set(league.map((bot) => bot.elo))];
const radius = 2;
export const ranges = ratings.slice(radius, -radius).map((target, index) => {
  const min = ratings[index];
  const max = ratings[index + 2 * radius];
  const opponents = league.filter((bot) => bot.elo >= min && bot.elo <= max);
  return { index, target, min, max, opponents };
});
type Range = (typeof ranges)[number];

export function closestRange(elo: number) {
  return ranges.reduce((best, range) =>
    Math.abs(range.target - elo) < Math.abs(best.target - elo) ? range : best,
  );
}

export function drawOpponent(
  range: Range,
  previous?: RatedOpponent,
  random = Math.random,
) {
  const fresh = range.opponents.filter((bot) => bot.style !== previous?.style);
  const pool = fresh.length ? fresh : range.opponents;
  return pool[Math.floor(random() * pool.length)];
}

export function trainingResult(
  player: { elo: number; range: Range; bot: RatedOpponent },
  won: boolean,
  random = Math.random,
) {
  const { elo, bot, range } = player;
  const next = ranges[range.index + (won ? 1 : -1)] ?? range;
  return {
    elo: elo + eloDelta(elo, bot.elo, won),
    range: next,
    bot: drawOpponent(next, bot, random),
  };
}

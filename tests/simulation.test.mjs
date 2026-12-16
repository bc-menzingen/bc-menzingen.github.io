import assert from "node:assert/strict";
import { test } from "node:test";
import { league } from "../src/game/rating.ts";
import { createBot, styles } from "../src/game/opponents.ts";
import { newMatch, advance } from "../src/game/match.ts";
import { candidates, tournament, train } from "../scripts/simulate.mjs";

test("all rated opponents have a policy and are ordered by Elo", () => {
  assert.equal(league.length, candidates.length);
  assert.equal(new Set(league.map((bot) => bot.name)).size, league.length);
  assert.deepEqual(
    new Set(league.map((bot) => bot.style)),
    new Set(Object.keys(styles)),
  );
  for (const [i, bot] of league.entries()) {
    assert.ok(Number.isInteger(bot.elo));
    assert.ok(!i || league[i - 1].elo <= bot.elo);
    assert.ok(bot.pace > 0 && bot.skill >= 0 && bot.skill <= 1);
  }
});

test("defensive and attacking opponents make different returns on the same serve", () => {
  function reply(style) {
    const m = newMatch();
    const bot = createBot(
      { style, skill: 1, pace: 1.65, anticipate: false },
      () => 0.5,
    );
    for (let i = 0; i < 170 && m.rally < 2; i++) advance(m, [bot]);
    return m.stroke;
  }
  assert.match(reply("defense"), /Clear/);
  assert.match(reply("attack"), /Smash/);
  assert.match(reply("net"), /Drop/);
  assert.match(reply("counter"), /Drive/);
});

test("seeded training and rating are repeatable and balance the two court sides", () => {
  const roster = [candidates[0], candidates[7], candidates[14]];
  const tuned = train(roster, 2, 123);
  assert.deepEqual(tuned, train(roster, 2, 123));
  const result = tournament(tuned, 5, 456);
  assert.deepEqual(result, tournament(tuned, 5, 456));
  const { ladder, stats } = result;
  assert.equal(stats.games, 30);
  assert.equal(
    ladder.reduce((sum, bot) => sum + bot.wins, 0),
    stats.games,
  );
  assert.ok(
    Math.abs(ladder.reduce((sum, bot) => sum + bot.elo, 0) - 3000) <= 1,
  );
  assert.ok(ladder[0].elo < ladder[2].elo);
  assert.ok(stats.points >= 5 * stats.games && stats.points <= 9 * stats.games);
  assert.ok(stats.strokes > stats.points);
});

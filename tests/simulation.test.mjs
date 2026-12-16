import assert from "node:assert/strict";
import { test } from "node:test";
import { league } from "../src/game/training.ts";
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
    const candidate = candidates.find((entry) => entry.name === bot.name);
    assert.equal(bot.style, candidate.style);
    assert.equal(bot.skill, candidate.skill);
    assert.ok(Number.isInteger(bot.elo));
    assert.ok(!i || league[i - 1].elo <= bot.elo);
    assert.ok(bot.pace > 0 && bot.skill >= 0 && bot.skill <= 1);
  }
});

test("opponents make different returns on the same serve", () => {
  function controller(style, draw = 0.5) {
    return createBot(
      { style, skill: 1, pace: 1.65, anticipate: false },
      () => draw,
    );
  }
  function reply(bot, score = 0) {
    const m = newMatch();
    m.players[1].score = score;
    for (let i = 0; i < 170 && m.rally < 2; i++) advance(m, [bot]);
    return m.stroke;
  }
  assert.match(reply(controller("defense")), /Clear/);
  assert.match(reply(controller("attack")), /Smash/);
  assert.match(reply(controller("net")), /Drop/);
  assert.match(reply(controller("counter")), /Drive/);
  assert.match(reply(controller("deception", 0.49)), /Drop/);
  assert.match(reply(controller("deception")), /Smash/);
  const alternating = controller("variation");
  assert.match(reply(alternating), /Clear/);
  assert.match(reply(alternating, 1), /Drop/);
});

test("seeded training and rating are repeatable and balance the two court sides", () => {
  const roster = [
    candidates[0],
    candidates[Math.floor(candidates.length / 2)],
    candidates.at(-1),
  ];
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

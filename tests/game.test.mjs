import { fly, horizontal, vertical } from "../src/game/flight.ts";
import { readSwing } from "../src/game/swing.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { gameFeatures } from "../src/game/features.ts";
import { landingCall } from "../src/game/lines.ts";
import {
  trainingResult,
  initialLevel,
  league,
  eloDelta,
} from "../src/game/rating.ts";
import {
  advance,
  hit,
  moveTo,
  newMatch,
  shot,
  landingX,
  baseline,
  floor,
  local,
  net,
} from "../src/game/match.ts";

const drive = { dx: 1, dy: 0, speed: 1.5 };

function ticks(match, count) {
  for (let i = 0; i < count; i++) advance(match);
}

test("the stroke depends on hand, height, direction and speed", () => {
  assert.equal(shot(drive, 260).name, "Drive");
  assert.equal(shot(drive, 260).hand, "Vorhand");
  const clear = shot({ ...drive, dx: -1, dy: -1 }, 280);
  assert.equal(clear.hand, "Rückhand");
  assert.equal(clear.name, "Clear");
  const downward = { ...drive, dy: 1 };
  assert.equal(shot(downward, 190).name, "Smash");
  assert.equal(shot(downward, 365).name, "Netzball");
  assert.equal(shot({ ...downward, speed: 0.3 }, 190).name, "Drop");
});

test("a step toward the net reaches a short shuttle and recovery starts after contact", () => {
  const m = newMatch();
  ticks(m, 115);
  const stationary = structuredClone(m);
  moveTo(m, 0, 405);
  ticks(m, 2);
  ticks(stationary, 2);
  assert.ok(m.players[0].x > stationary.players[0].x);
  assert.ok(m.players[0].x < 405);
  // Repeat a near-net contact with and without a lunge.
  for (const state of [m, stationary]) {
    Object.assign(state.bird, { x: 425, y: 260, vx: -10, vy: 0 });
    ticks(state, 12);
    hit(state, 0, drive);
  }
  assert.equal(stationary.hitter, 1);
  assert.equal(m.hitter, 0);
  const x = m.players[0].x;
  ticks(m, 3);
  assert.ok(m.players[0].x < x);
  assert.equal(m.players[0].destination, null);
});

test("the other player moves in mirrored coordinates and cannot cross the net", () => {
  const m = newMatch();
  ticks(m, 85);
  moveTo(m, 1, 800);
  ticks(m, 30);
  assert.equal(m.players[1].x, 565);
});

test("a legal return changes direction, a net fault gives the opponent the point", () => {
  const m = newMatch();
  ticks(m, 136);
  assert.ok(m.bird.vx < 0);
  hit(m, 0, drive);
  assert.ok(m.bird.vx > 0);
  Object.assign(m.bird, { x: 498, y: 380 });
  ticks(m, 1);
  assert.equal(m.players[1].score, 1);
  assert.ok(m.pause > 0);
});

test("a game stops at five and a new game starts at zero", () => {
  const m = newMatch();
  ticks(m, 1100);
  assert.equal(m.over, true);
  assert.deepEqual(
    m.players.map((p) => p.score),
    [0, 5],
  );
  assert.deepEqual(
    newMatch().players.map((p) => p.score),
    [0, 0],
  );
});

test("a fast shot is judged where it crosses the net, even between ticks", () => {
  for (const side of [0, 1]) {
    const m = newMatch();
    m.pause = 0;
    m.hitter = side;
    Object.assign(m.bird, {
      x: local(498, side),
      y: net - 9,
      vx: side ? -1800 : 1800,
      vy: 600,
    });
    advance(m);
    assert.ok(local(m.bird.x, side) > 500);
    assert.ok(m.bird.y > net);
    assert.equal(m.fault, "");
    assert.equal(m.pause, 0);
  }
});

test("game tags require their parents and allow either game independently", () => {
  for (let mask = 0; mask < 16; mask++) {
    const tags = [
      "shuttle-clicks",
      "racket",
      "computer-game",
      "multiplayer-game",
    ].filter((_, i) => mask & (1 << i));
    assert.deepEqual(gameFeatures(tags.join(",") || "none"), {
      clicks: Boolean(mask & 1),
      racket: (mask & 3) === 3,
      computer: (mask & 7) === 7,
      multiplayer: (mask & 11) === 11,
    });
  }
  assert.deepEqual(gameFeatures(""), {
    clicks: true,
    racket: true,
    computer: true,
    multiplayer: true,
  });
});

test("solo results use measured Elo and stay within the rated ladder", () => {
  const rating = league[initialLevel - 1].elo;
  assert.deepEqual(trainingResult(1000, initialLevel, true), {
    elo: 1000 + eloDelta(1000, rating, true),
    level: initialLevel + 1,
  });
  assert.deepEqual(trainingResult(1000, initialLevel, false), {
    elo: 1000 + eloDelta(1000, rating, false),
    level: initialLevel - 1,
  });
  assert.equal(trainingResult(1000, league.length, true).level, league.length);
  assert.equal(trainingResult(1000, 1, false).level, 1);
  assert.ok(
    trainingResult(1000, league.length, true).elo >
      trainingResult(1000, 1, true).elo,
  );
});

function returnDrive(side, speed, lead = 32) {
  const m = newMatch();
  m.pause = 0;
  m.hitter = 1 - side;
  const p = m.players[side];
  p.y = 240;
  Object.assign(m.bird, { x: local(175 + lead, side), y: 240 });
  hit(m, side, { ...drive, speed });
  return m;
}

test("release velocity and timing change depth and follow-through within a single stroke type", () => {
  const slow = returnDrive(0, 1);
  const hard = returnDrive(0, 2);
  const late = returnDrive(0, 2, -46);
  const early = returnDrive(0, 2, 104);
  assert.equal(hard.stroke, slow.stroke);
  assert.ok(hard.bird.vx > slow.bird.vx);
  assert.ok(hard.players[0].swingDuration < slow.players[0].swingDuration);
  assert.ok(landingX(hard.bird) > landingX(late.bird) + 65);
  assert.ok(landingX(hard.bird) > landingX(early.bird));
});

test("a shot on either back line is in, and a harder drive lands out", () => {
  for (const side of [0, 1]) {
    // Find the threshold from actual flight rather than assuming a linear
    // relationship between swipe speed and distance.
    let low = 2,
      high = 3;
    for (let i = 0; i < 40; i++) {
      const speed = (low + high) / 2;
      const x = landingX(returnDrive(side, speed).bird);
      if (local(x, 1 - side) > baseline) low = speed;
      else high = speed;
    }
    for (const extra of [0, 0.001, 0.15]) {
      const m = returnDrive(side, low + extra);
      const predicted = landingX(m.bird);
      if (!extra)
        assert.ok(Math.abs(local(predicted, 1 - side) - baseline) < 1e-6);
      ticks(m, 65);
      assert.ok(Math.abs(predicted - m.bird.x) < 1e-6);
      assert.equal(m.bird.y, floor);
      assert.ok(m.bird.vy > 0, "the cork must still point down at landing");
      const landing = { ...m.bird };
      ticks(m, 10);
      assert.deepEqual(m.bird, landing);
      assert.equal(m.fault, extra ? "Aus" : "");
      assert.equal(m.players[extra ? 1 - side : side].score, 1);
    }
  }
});

test("a player can intercept a long clear before it lands", () => {
  const m = newMatch();
  ticks(m, 136);
  hit(m, 0, { dx: 1, dy: -1, speed: 3.2 });
  assert.ok(landingX(m.bird) > 1000 - baseline);
  ticks(m, 60);
  hit(m, 1, drive);
  assert.equal(m.hitter, 1);
  assert.equal(m.fault, "");
  assert.ok(m.bird.vx < 0);
});

test("close calls show the line or distance beyond it from either side", () => {
  for (const side of [0, 1]) {
    assert.equal(landingCall(local(baseline + 10, side), false), "");
    assert.equal(landingCall(local(baseline + 2, side), false), "Linie");
    assert.equal(landingCall(local(baseline, side), false), "Linie");
    assert.equal(
      landingCall(local(baseline - 0.1, side), true),
      "<1 cm im Aus",
    );
    assert.equal(landingCall(local(baseline - 2, side), true), "3 cm im Aus");
  }
});

test("the last third of a swipe steers the shot on touch and mouse", () => {
  const start = { x: 0, y: 0, time: 0 };
  const end = { x: 180, y: 0, time: 100 };
  const middle = { x: 120, y: -100, time: 60 };
  const down = readSwing([start, middle, end], 1000);
  const up = readSwing([start, { ...middle, y: 100 }, end], 1000);
  const flat = readSwing([start, end], 1000);
  assert.equal(shot(down, 180).name, "Smash");
  assert.equal(shot(up, 180).name, "Clear");
  assert.equal(shot(flat, 180).name, "Drive");
  assert.equal(shot(down, 310).name, "Drop");
  assert.equal(shot({ ...down, speed: 0.5 }, 180).name, "Drop");
  assert.equal(flat.curve, 0);
  assert.equal(readSwing([start, { ...end, x: 4 }], 1000), undefined);

  const dense = readSwing(
    [
      start,
      { x: 60, y: -50, time: 30 },
      middle,
      { x: 150, y: -50, time: 80 },
      end,
      end,
    ],
    1000,
  );
  const mirrored = readSwing(
    [start, middle, end].map(({ x, y, time }) => ({
      x: -x / 2,
      y: y / 2,
      time,
    })),
    500,
  );
  for (const swing of [mirrored, dense]) {
    assert.ok(Math.abs(swing.speed - down.speed) < 1e-9);
    assert.ok(Math.abs(swing.curve - down.curve) < 1e-9);
  }
  assert.equal(shot(mirrored, 180).hand, "Rückhand");
});

test("a hard downward finish stays fast and lands in while a shallow smash can go long", () => {
  for (const side of [0, 1]) {
    function smash(curve, speed = 3.2) {
      const m = newMatch();
      m.pause = 0;
      m.hitter = 1 - side;
      Object.assign(m.players[side], { x: local(240, side), y: 190 });
      Object.assign(m.bird, { x: local(280, side), y: 180 });
      hit(m, side, { dx: 1, dy: 0.5, speed, curve });
      assert.match(m.stroke, /Smash/);
      return m;
    }
    const flat = smash(0);
    const bent = smash(0.8);
    const soft = smash(0.8, 1.4);
    const velocity = ({ bird }) => Math.hypot(bird.vx, bird.vy);
    assert.ok(velocity(bent) > 0.9 * velocity(flat));
    assert.ok(velocity(bent) > 1.25 * velocity(soft));
    assert.ok(bent.bird.vy > flat.bird.vy);
    ticks(bent, 30);
    ticks(flat, 30);
    assert.equal(bent.players[side].score, 1);
    assert.equal(bent.fault, "");
    assert.equal(flat.pause, 0);
    ticks(flat, 20);
    assert.equal(flat.fault, "Aus");
    assert.equal(flat.players[1 - side].score, 1);
  }
});

test("air resistance slows fast shots proportionally more and limits free fall", () => {
  function fraction(speed) {
    const b = { x: 0, y: 160, vx: speed * horizontal, vy: 0 };
    for (let i = 0; i < 6; i++) fly(b);
    return b.vx / (speed * horizontal);
  }
  assert.ok(fraction(60) < 0.5);
  assert.ok(fraction(10) > 0.8);
  const falling = { x: 0, y: floor - 30 * vertical, vx: 0, vy: 0 };
  for (let i = 0; i < 240; i++) fly(falling);
  assert.ok(Math.abs(falling.vy / vertical - 6.7) < 0.05);
});

test("a clear loses horizontal speed and descends more steeply than it climbs", () => {
  const m = newMatch();
  ticks(m, 120);
  hit(m, 0, { dx: 1, dy: -1, speed: 1.6 });
  const b = m.bird;
  const initial = { ...b };
  let apex = b.x;
  for (let i = 0; i < 180 && !m.pause; i++) {
    advance(m);
    if (b.vy < 0) apex = b.x;
  }
  assert.equal(b.y, floor);
  assert.ok(apex - initial.x > b.x - apex);
  assert.ok(b.vy / b.vx > Math.abs(initial.vy / initial.vx));
  assert.ok(b.vx < initial.vx * 0.2);
});

test("impact transfers incoming speed, with softer rebounds on a stretch or drop", () => {
  function reply(incoming, speed, stretch = 0) {
    const m = newMatch();
    m.pause = 0;
    m.players[0].y = 240 + stretch;
    Object.assign(m.bird, { x: 207, y: 240, vx: -incoming * horizontal });
    hit(m, 0, { ...drive, speed });
    assert.ok(m.impact);
    const impact = m.impact.strength;
    const velocity = m.bird.vx;
    ticks(m, 10);
    assert.equal(m.impact, null);
    return { velocity, impact };
  }
  const driveHit = reply(15, 1.5);
  const soft = reply(15, 0.5);
  assert.ok(driveHit.velocity > reply(3, 1.5).velocity);
  assert.ok(driveHit.velocity > reply(15, 1.5, 90).velocity);
  assert.ok(driveHit.impact > soft.impact);
  assert.ok(
    driveHit.velocity - reply(3, 1.5).velocity >
      soft.velocity - reply(3, 0.5).velocity,
  );
});

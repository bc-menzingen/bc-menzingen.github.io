import assert from "node:assert/strict";
import { timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { ShuttleBoard } from "../worker/shuttles.js";
import { resetShuttles } from "../worker/reset.js";
import {
  bandColors,
  pickBandColor,
  shuttleLimit,
  readChange,
} from "../src/game/shuttles.ts";
import { floorBelow, strike } from "../src/game/strike.ts";

function storage(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  return {
    exec(query, ...args) {
      const rows = db.prepare(query).all(...args);
      return { toArray: () => rows.map((row) => ({ ...row })) };
    },
  };
}

function shuttle() {
  return {
    id: crypto.randomUUID(),
    x: 0,
    y: 1,
    angle: Math.PI,
    color: bandColors[2],
  };
}

function swing({ id, x, y }, power, ux = 1) {
  return { id, x, y, ux, uy: 0, power, curve: 0 };
}

test("new colors favor unused bands and reuse the palette on a busy board", () => {
  assert.equal(pickBandColor(bandColors.slice(1)), bandColors[0]);
  assert.ok(bandColors.includes(pickBandColor(bandColors)));
});

test("old rows and drops without a color keep the original blue band", (t) => {
  const sql = storage(t);
  sql.exec(
    "CREATE TABLE shuttles (id TEXT PRIMARY KEY, x REAL, y REAL, angle REAL)",
  );
  const first = { ...shuttle(), color: bandColors[0] };
  sql.exec(
    "INSERT INTO shuttles VALUES (?, ?, ?, ?)",
    first.id,
    first.x,
    first.y,
    first.angle,
  );
  const board = new ShuttleBoard(sql, true);
  const legacy = { ...shuttle(), color: undefined };
  board.apply(JSON.stringify({ drop: legacy }));
  const next = shuttle();
  board.apply(JSON.stringify({ drop: next }));
  assert.deepEqual(new ShuttleBoard(sql, true).snapshot().snapshot, [
    first,
    { ...legacy, color: "#1269cc" },
    next,
  ]);
});

test("a new visitor sees outstanding drops and only the first hit is shared", (t) => {
  const sql = storage(t);
  const board = new ShuttleBoard(sql, true);
  const drop = shuttle();
  const hit = { ...swing(drop, 0.5, -0.6), uy: 0.8 };
  const send = (change) => board.apply(JSON.stringify(change));
  assert.equal(send({ hit }), undefined);
  assert.deepEqual(send({ drop: { ...drop, page: "/" } }), {
    change: { drop },
  });
  assert.equal(send({ drop }), undefined);
  assert.deepEqual(new ShuttleBoard(sql, true).snapshot(), {
    snapshot: [drop],
  });
  assert.deepEqual(send({ hit: { ...hit, player: "guest" } }), {
    change: { hit, shuttle: drop },
  });
  assert.equal(send({ hit }), undefined);
  assert.deepEqual(new ShuttleBoard(sql, true).snapshot(), { snapshot: [] });
});

test("a soft hit keeps the shuttle on the floor and a stale hit is ignored", (t) => {
  const sql = storage(t);
  const board = new ShuttleBoard(sql, true);
  const drop = { ...shuttle(), x: 0.5, y: 0.4 };
  const other = shuttle();
  for (const bird of [drop, other]) board.apply(JSON.stringify({ drop: bird }));
  const hit = swing(drop, 0.1);
  const { landed } = strike(drop, hit);
  assert.ok(landed.x > 0.5 && landed.x < 1);
  assert.equal(landed.y, 0.6);
  assert.deepEqual(board.apply(JSON.stringify({ hit })), {
    change: { hit, shuttle: drop },
  });
  assert.equal(board.apply(JSON.stringify({ hit })), undefined);
  // The shuttle keeps its place in the eviction order.
  assert.deepEqual(new ShuttleBoard(sql, true).snapshot().snapshot, [
    landed,
    other,
  ]);
  assert.ok(board.apply(JSON.stringify({ hit: swing(landed, 1) })));
  assert.deepEqual(board.snapshot().snapshot, [other]);
});

test("the swing decides whether a shuttle lands or leaves on either side", () => {
  const bird = { ...shuttle(), x: 0.5, y: 0.4 };
  const distance = (power, ux = 1) =>
    Math.abs(strike(bird, swing(bird, power, ux)).landed?.x - 0.5);
  assert.ok(distance(0.02) < distance(0.08));
  assert.ok(distance(0.08) < distance(0.15));
  for (const ux of [1, -1]) {
    const { path, landed } = strike(bird, swing(bird, 1, ux));
    assert.equal(landed, undefined);
    assert.ok(ux > 0 ? path.at(-1).x > 1 : path.at(-1).x < 0);
  }
});

test("every flight stays between the top of the page and the floor and ends", () => {
  assert.equal(floorBelow(0.3), 0.5);
  for (const y of [0.8, 0.9, 0.95]) assert.equal(floorBelow(y), 0.95);
  assert.equal(floorBelow(1), 1);
  for (const x of [0, 0.5, 1])
    for (const y of [0, 0.1, 0.5, 0.9, 1])
      for (const power of [0, 0.1, 0.5, 1])
        for (const uy of [-1, -0.6, 0, 0.6, 1])
          for (const curve of [-1, 0, 1]) {
            const bird = { ...shuttle(), x, y };
            const ux = Math.sqrt(1 - uy * uy);
            const { path, ground } = strike(bird, {
              ...swing(bird, power, ux),
              uy,
              curve,
            });
            assert.ok(path.length < 300);
            for (const p of path)
              assert.ok(p.y > -0.001 && p.y < ground + 0.001);
          }
});

test("the clicks-only release shares drops but ignores hits", (t) => {
  const board = new ShuttleBoard(storage(t), false);
  const drop = shuttle();
  const hit = swing(drop, 1);
  assert.deepEqual(board.apply(JSON.stringify({ drop })), { change: { drop } });
  assert.equal(board.apply(JSON.stringify({ hit })), undefined);
  assert.deepEqual(board.snapshot(), { snapshot: [drop] });
});

test("a full board evicts the oldest shuttle, including after hibernation", (t) => {
  const sql = storage(t);
  const board = new ShuttleBoard(sql, true);
  const birds = Array.from({ length: shuttleLimit }, shuttle);
  for (const drop of birds) board.apply(JSON.stringify({ drop }));
  const next = new ShuttleBoard(sql, true);
  const extra = shuttle();
  assert.equal(next.apply(JSON.stringify({ drop: extra })).oldest, birds[0].id);
  assert.deepEqual(new ShuttleBoard(sql, true).snapshot().snapshot, [
    ...birds.slice(1),
    extra,
  ]);
});

test("only the correct reset password clears the board across hibernation", async (t) => {
  // Workers exposes this Node crypto operation as a Web Crypto extension.
  crypto.subtle.timingSafeEqual = timingSafeEqual;
  t.after(() => delete crypto.subtle.timingSafeEqual);
  const sql = storage(t);
  const board = new ShuttleBoard(sql, false);
  const drops = [shuttle(), shuttle()];
  for (const drop of drops) board.apply(JSON.stringify({ drop }));
  const env = {
    SITE_ORIGIN: "https://bcmenzingen.ch",
    SHUTTLE_RESET_PASSWORD: "prüfen",
    RESET_LIMIT: { limit: () => ({ success: true }) },
  };
  const shuttles = { idFromName: (name) => name, get: () => board };
  const submit = (body, overrides) =>
    resetShuttles(
      new Request("https://worker.test/shuttles/reset", {
        method: "POST",
        headers: { "Content-Length": Buffer.byteLength(body) },
        body,
      }),
      { ...env, ...overrides },
      shuttles,
    );
  const password = env.SHUTTLE_RESET_PASSWORD;
  const get = await resetShuttles(
    new Request("https://worker.test/shuttles/reset"),
    env,
    shuttles,
  );
  assert.equal(get.status, 405);
  assert.equal(
    (await submit(password, { SHUTTLE_RESET_PASSWORD: "" })).status,
    503,
  );
  assert.equal((await submit("")).status, 400);
  assert.equal((await submit("x".repeat(4097))).status, 400);
  assert.equal((await submit("Prüfen")).status, 401);
  assert.equal((await submit("incorrect")).status, 401);
  const limited = await submit(password, {
    RESET_LIMIT: { limit: () => ({ success: false }) },
  });
  assert.equal(limited.status, 429);
  assert.deepEqual(board.snapshot(), { snapshot: drops });
  const response = await submit(password);
  assert.equal(response.status, 204);
  assert.equal(
    response.headers.get("Access-Control-Allow-Origin"),
    env.SITE_ORIGIN,
  );
  assert.deepEqual(board.snapshot(), { snapshot: [] });
  assert.deepEqual(new ShuttleBoard(sql, false).snapshot(), { snapshot: [] });
  assert.equal((await submit(password)).status, 204);
  assert.ok(board.apply(JSON.stringify({ drop: drops[0] })));
});

test("invalid drops and hits cannot be relayed", () => {
  const drop = shuttle();
  const hit = swing(drop, 1);
  for (const input of [
    null,
    {},
    "bad JSON",
    new ArrayBuffer(32),
    " ".repeat(257),
    JSON.stringify({ drop: { ...drop, id: "fake" } }),
    JSON.stringify({ drop: { ...drop, x: "0" } }),
    JSON.stringify({ drop: { ...drop, y: -0.1 } }),
    JSON.stringify({ drop: { ...drop, angle: 7 } }),
    JSON.stringify({ drop: { ...drop, color: "url(#other)" } }),
    JSON.stringify({ drop: { ...drop, color: null } }),
    JSON.stringify({ hit: { ...hit, ux: 0 } }),
    JSON.stringify({ hit: { ...hit, power: 1.1 } }),
    JSON.stringify({ hit: { ...hit, x: 2 } }),
    JSON.stringify({ hit: { ...hit, curve: 1.1 } }),
    JSON.stringify({ hit: { ...hit, curve: undefined } }),
    JSON.stringify({ remove: drop.id }),
    JSON.stringify({ reset: true }),
    JSON.stringify({ snapshot: [drop] }),
  ])
    assert.equal(readChange(input), undefined);
});

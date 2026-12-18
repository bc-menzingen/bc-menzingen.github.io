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
  const hit = { id: drop.id, ux: -0.6, uy: 0.8, power: 0.5 };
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
    change: { hit },
  });
  assert.equal(send({ hit }), undefined);
  assert.deepEqual(new ShuttleBoard(sql, true).snapshot(), { snapshot: [] });
});

test("the clicks-only release shares drops but ignores hits", (t) => {
  const board = new ShuttleBoard(storage(t), false);
  const drop = shuttle();
  const hit = { id: drop.id, ux: 1, uy: 0, power: 1 };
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
  const hit = { id: drop.id, ux: 1, uy: 0, power: 1 };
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
    JSON.stringify({ remove: drop.id }),
    JSON.stringify({ reset: true }),
    JSON.stringify({ snapshot: [drop] }),
  ])
    assert.equal(readChange(input), undefined);
});

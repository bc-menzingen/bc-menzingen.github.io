import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { ShuttleBoard } from "../worker/shuttles.js";
import { shuttleLimit, readChange } from "../src/game/shuttles.ts";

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
  return { id: crypto.randomUUID(), x: 0, y: 1, angle: Math.PI };
}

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
    JSON.stringify({ hit: { ...hit, ux: 0 } }),
    JSON.stringify({ hit: { ...hit, power: 1.1 } }),
    JSON.stringify({ remove: drop.id }),
    JSON.stringify({ snapshot: [drop] }),
  ])
    assert.equal(readChange(input), undefined);
});

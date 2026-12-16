import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Standings } from "../worker/standings.js";
import { playerName, validId } from "../src/game/rating.ts";

test("live standings survive a restart, rank ties equally and never publish IDs", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  // Run the Worker's actual SQL using an in-memory database with the same cursor methods.
  const storage = {
    sql: {
      exec(query, ...args) {
        const rows = db.prepare(query).all(...args);
        return { toArray: () => rows, one: () => rows[0] };
      },
    },
    transactionSync: (fn) => fn(),
  };
  const standings = new Standings(storage);
  const ids = Array.from({ length: 12 }, () => crypto.randomUUID());
  const [a, b] = ids;
  assert.ok(validId.test(a));
  assert.equal(validId.test("guest"), false);
  assert.deepEqual(standings.rankings(a).self, {
    name: playerName(a),
    elo: 1000,
    rank: 0,
  });
  assert.equal(standings.rankings(a).top.length, 0);
  standings.record(a, b);
  const restarted = new Standings(storage);
  const board = restarted.rankings(b);
  assert.deepEqual(
    board.top.map(({ rank, elo }) => [rank, elo]),
    [
      [1, 1016],
      [2, 984],
    ],
  );
  assert.deepEqual(board.self, board.top[1]);
  assert.ok(
    !JSON.stringify(board).includes(a) && !JSON.stringify(board).includes(b),
  );
  for (let i = 2; i < ids.length; i += 2) restarted.record(ids[i], ids[i + 1]);
  const tied = restarted.rankings(b);
  assert.equal(tied.top.length, 10);
  assert.equal(tied.top[5].rank, 1);
  assert.equal(tied.self.rank, 7);
});

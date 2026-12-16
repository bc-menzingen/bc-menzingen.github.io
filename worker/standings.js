import { eloDelta, initialElo, playerName } from "../src/game/rating.ts";

// Use the same Durable Object as matchmaking so a result updates both ratings together.
export class Standings {
  constructor(storage) {
    this.storage = storage;
    this.sql = storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, elo INTEGER NOT NULL)",
    );
    this.sql.exec(
      "CREATE INDEX IF NOT EXISTS by_rating ON players(elo DESC, id)",
    );
  }

  rating(id) {
    return this.sql
      .exec("SELECT elo FROM players WHERE id = ?", id)
      .toArray()[0]?.elo;
  }

  record(winner, loser) {
    this.storage.transactionSync(() => {
      const a = this.rating(winner) ?? initialElo;
      const b = this.rating(loser) ?? initialElo;
      const change = eloDelta(a, b, true);
      this.sql.exec(
        "INSERT OR REPLACE INTO players(id, elo) VALUES (?, ?), (?, ?)",
        winner,
        a + change,
        loser,
        b - change,
      );
    });
  }

  rankings(id) {
    const elo = this.rating(id);
    const rank =
      elo === undefined
        ? 0
        : this.sql
            .exec("SELECT count(*)+1 AS rank FROM players WHERE elo > ?", elo)
            .one().rank;
    const rows = this.sql
      .exec("SELECT id, elo FROM players ORDER BY elo DESC, id LIMIT 10")
      .toArray();
    let place = 0;
    const top = rows.map((row, index) => {
      if (rows[index - 1]?.elo !== row.elo) place = index + 1;
      return { name: playerName(row.id), elo: row.elo, rank: place };
    });
    return {
      self: { name: playerName(id), elo: elo ?? initialElo, rank },
      top,
    };
  }
}

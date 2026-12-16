import { readChange, shuttleLimit } from "../src/game/shuttles.ts";

// Keep the current shuttles across hibernation and page changes.
export class ShuttleBoard {
  constructor(sql, allowHits) {
    this.sql = sql;
    this.allowHits = allowHits;
    sql.exec(
      "CREATE TABLE IF NOT EXISTS shuttles (id TEXT PRIMARY KEY, x REAL, y REAL, angle REAL)",
    );
    const rows = sql.exec("SELECT * FROM shuttles ORDER BY rowid").toArray();
    this.birds = new Map(rows.map((bird) => [bird.id, bird]));
  }

  snapshot() {
    return { snapshot: [...this.birds.values()] };
  }

  reset() {
    this.sql.exec("DELETE FROM shuttles");
    this.birds.clear();
  }

  apply(data) {
    const change = readChange(data);
    if (!change) return;
    if (change.hit) {
      if (!this.allowHits || !this.birds.has(change.hit.id)) return;
      this.remove(change.hit.id);
    } else {
      const { id, x, y, angle } = change.drop;
      if (this.birds.has(id)) return;
      this.sql.exec(
        "INSERT INTO shuttles VALUES (?, ?, ?, ?)",
        id,
        x,
        y,
        angle,
      );
      this.birds.set(id, change.drop);
      if (this.birds.size > shuttleLimit) {
        const oldest = this.birds.keys().next().value;
        this.remove(oldest);
        return { change, oldest };
      }
    }
    return { change };
  }

  remove(id) {
    this.sql.exec("DELETE FROM shuttles WHERE id = ?", id);
    this.birds.delete(id);
  }
}

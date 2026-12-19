import { bandColors, readChange, shuttleLimit } from "../src/game/shuttles.ts";
import { strike } from "../src/game/strike.ts";

// Keep the current shuttles across hibernation and page changes.
export class ShuttleBoard {
  constructor(sql, allowHits) {
    this.sql = sql;
    this.allowHits = allowHits;
    sql.exec(
      "CREATE TABLE IF NOT EXISTS shuttles (id TEXT PRIMARY KEY, x REAL, y REAL, angle REAL, color TEXT)",
    );
    const columns = sql.exec("PRAGMA table_info(shuttles)").toArray();
    if (!columns.some((column) => column.name === "color"))
      sql.exec("ALTER TABLE shuttles ADD COLUMN color TEXT");
    const rows = sql.exec("SELECT * FROM shuttles ORDER BY rowid").toArray();
    for (const bird of rows) bird.color ??= bandColors[0];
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
      const { hit } = change;
      const shuttle = this.birds.get(hit.id);
      if (!this.allowHits || shuttle?.x !== hit.x || shuttle.y !== hit.y)
        return;
      const { landed } = strike(shuttle, hit);
      if (landed) {
        const { id, x, y, angle } = landed;
        this.sql.exec(
          "UPDATE shuttles SET x = ?, y = ?, angle = ? WHERE id = ?",
          x,
          y,
          angle,
          id,
        );
        this.birds.set(id, landed);
      } else this.remove(hit.id);
      return { change: { hit, shuttle } };
    } else {
      const { id, x, y, angle, color } = change.drop;
      if (this.birds.has(id)) return;
      this.sql.exec(
        "INSERT INTO shuttles (id, x, y, angle, color) VALUES (?, ?, ?, ?, ?)",
        id,
        x,
        y,
        angle,
        color,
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

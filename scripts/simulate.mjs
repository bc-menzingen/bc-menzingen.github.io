import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { readFileSync, writeFileSync } from "node:fs";
import { newMatch, advance } from "../src/game/match.ts";
import { createBot } from "../src/game/opponents.ts";

// The roster contains candidates, not a predetermined ranking.
export const candidates = [
  ["Lio", "balanced"],
  ["Ayla", "deception"],
  ["Mira", "defense"],
  ["Ivo", "variation"],
  ["Nino", "attack"],
  ["Leni", "net"],
  ["Juri", "counter"],
  ["Sina", "deception"],
  ["Milo", "variation"],
  ["Lara", "attack"],
  ["Jan", "net"],
  ["Noa", "counter"],
  ["Alva", "balanced"],
  ["Enzo", "deception"],
  ["Levi", "defense"],
  ["Pia", "variation"],
  ["Liv", "balanced"],
  ["Nora", "attack"],
  ["Theo", "defense"],
  ["Silas", "net"],
  ["Malin", "deception"],
  ["Tina", "counter"],
  ["Beni", "variation"],
  ["Emil", "net"],
  ["Remo", "balanced"],
  ["Luis", "attack"],
  ["Yara", "counter"],
  ["Elin", "defense"],
  ["Ella", "deception"],
  ["Arno", "attack"],
  ["Luca", "variation"],
  ["Nela", "balanced"],
  ["Zora", "net"],
  ["Mats", "defense"],
  ["Finn", "counter"],
].map(([name, style], i, all) => ({
  name,
  style,
  skill: Number((i / (all.length - 1)).toFixed(3)),
  pace: 1.65,
  anticipate: false,
}));

function stream(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

export function play(a, b, seed) {
  const match = newMatch();
  const bots = [
    createBot(a, stream(seed)),
    createBot(b, stream(seed ^ 0x83d2ac67)),
  ];
  let strokes = 0,
    outs = 0,
    nets = 0;
  for (let tick = 0; tick < 60000; tick++) {
    const rally = match.rally;
    advance(match, bots);
    if (match.rally !== rally) strokes++;
    if (match.pause > 0) {
      if (match.fault === "Aus") outs++;
      if (match.fault === "Netz") nets++;
      // Skip the display pause. The engine still sets up each new serve.
      match.pause = 0.001;
    }
    if (match.over)
      return {
        winner: match.hitter,
        points: match.players.map((p) => p.score),
        strokes,
        outs,
        nets,
      };
  }
  throw new Error(`Unfinished match between ${a.name} and ${b.name}`);
}

// Test each candidate against nearby sparring partners. Reuse the same random
// draws across variants, swap sides and prefer the default on a tie.
export function train(roster, rounds, seed) {
  return roster.map((bot, i) => {
    const partners = roster.filter((_, j) => i !== j && Math.abs(i - j) <= 2);
    let best = -Infinity;
    let selected = bot;
    for (const anticipate of [false, true])
      for (const pace of [1.65, 1.35, 1.95]) {
        const candidate = { ...bot, pace, anticipate };
        const random = stream(seed + i);
        let score = 0;
        for (const rival of partners)
          for (let r = 0; r < rounds; r++) {
            const draw = random() * 2 ** 32;
            const home = play(candidate, rival, draw);
            const away = play(rival, candidate, draw);
            score +=
              home.points[0] - home.points[1] + away.points[1] - away.points[0];
          }
        if (score > best) {
          best = score;
          selected = candidate;
        }
      }
    return selected;
  });
}

// Fit the Elo curve to observed win rates in batches so fixture order cannot
// bias the final ratings. Start at 1000 and transfer equal and opposite points.
export function tournament(roster, rounds, seed) {
  const random = stream(seed);
  const n = roster.length;
  const wins = roster.map(() => 0);
  const stats = { games: 0, points: 0, strokes: 0, outs: 0, nets: 0 };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < i; j++)
      for (let r = 0; r < rounds; r++) {
        const draw = random() * 2 ** 32;
        for (const [left, right] of [
          [i, j],
          [j, i],
        ]) {
          const game = play(roster[left], roster[right], draw);
          wins[game.winner === 0 ? left : right]++;
          stats.games++;
          stats.points += game.points[0] + game.points[1];
          for (const key of ["strokes", "outs", "nets"])
            stats[key] += game[key];
        }
      }
  const games = 2 * rounds * (n - 1);
  let elo = roster.map(() => 1000);
  for (let k = 0; k < 100; k++) {
    elo = elo.map((rating, i) => {
      const expected = elo.reduce(
        (sum, other, j) =>
          i === j ? sum : sum + 1 / (1 + 10 ** ((other - rating) / 400)),
        0,
      );
      return rating + 300 * (wins[i] / games - expected / (n - 1));
    });
  }
  const ladder = roster
    .map((bot, i) => ({ ...bot, elo: Math.round(elo[i]), wins: wins[i] }))
    .sort((a, b) => a.elo - b.elo);
  return { ladder, stats };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { values } = parseArgs({
    options: {
      rounds: { type: "string", default: "50" },
      seed: { type: "string", default: "2026" },
      train: { type: "boolean" },
      write: { type: "boolean" },
      duel: { type: "string" },
    },
  });
  const rounds = Number(values.rounds),
    seed = Number(values.seed);
  if (
    !Number.isSafeInteger(rounds) ||
    rounds < 1 ||
    !Number.isSafeInteger(seed)
  )
    throw new Error("Use a positive integer for rounds and an integer seed.");
  const output = new URL("../src/game/league.json", import.meta.url);
  if (values.duel && (values.write || values.train))
    throw new Error("Use --duel separately from --train and --write.");
  let entrants;
  if (values.train) entrants = train(candidates, rounds, seed);
  else {
    const saved = JSON.parse(readFileSync(output, "utf8"));
    // Preserve the fixture order so replaying a trained season uses the same seeds.
    entrants = candidates.map(
      (candidate) =>
        saved.find((bot) => bot.name === candidate.name) ?? candidate,
    );
  }
  if (values.duel) {
    const names = values.duel.split(",");
    entrants = entrants.filter((bot) => names.includes(bot.name));
    if (entrants.length !== 2 || names.length !== 2)
      throw new Error(
        "Supply two different opponent names, separated by a comma.",
      );
  }
  const { ladder, stats } = tournament(entrants, rounds, seed ^ 0x41ea37);
  console.table(
    values.duel ? ladder.map(({ name, wins }) => ({ name, wins })) : ladder,
  );
  console.log(stats);
  if (values.write) {
    const data = ladder.map(({ wins, ...bot }) => bot);
    writeFileSync(output, JSON.stringify(data, null, 2) + "\n");
  }
}

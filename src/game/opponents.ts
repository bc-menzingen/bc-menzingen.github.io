import {
  baseline,
  clamp,
  hit,
  landingX,
  local,
  moveTo,
  step,
  type Controller,
  type Swing,
} from "./match.ts";

// Cumulative shot choices: high clear, short drop, attacking shot, otherwise drive.
export const styles = {
  defense: {
    label: "Defensiv",
    clear: 0.62,
    drop: 0.78,
    attack: 0.84,
    height: 282,
  },
  attack: {
    label: "Offensiv",
    clear: 0.09,
    drop: 0.2,
    attack: 0.83,
    height: 166,
  },
  balanced: {
    label: "Allround",
    clear: 0.32,
    drop: 0.55,
    attack: 0.77,
    height: 222,
  },
  net: {
    label: "Netzspiel",
    clear: 0.22,
    drop: 0.73,
    attack: 0.84,
    height: 200,
  },
  counter: {
    label: "Konter",
    clear: 0.16,
    drop: 0.26,
    attack: 0.36,
    height: 235,
  },
  deception: {
    label: "Täuschung",
    clear: 0.05,
    drop: 0.5,
    attack: 0.95,
    height: 165,
  },
  variation: {
    label: "Längenwechsel",
    clear: 0.4,
    drop: 0.8,
    attack: 0.9,
    height: 215,
  },
};

export type Opponent = {
  name: string;
  style: keyof typeof styles;
  skill: number;
  pace: number;
  anticipate: boolean;
};

// A controller owns only its decisions for the current incoming shot. Inject a
// seeded random stream for local training, independent of the other player.
export function createBot(bot: Opponent, random = Math.random): Controller {
  const style = styles[bot.style];
  const error = 1 - bot.skill;
  const noise = () => random() + random() - 1;
  let lastRally = -1,
    lastPoint = -1;
  let wait = 0,
    height = 0,
    aimError = 0,
    prediction = 0;
  let attempted = false;
  let lastClear = false;
  return (m, side) => {
    const point = m.players[0].score + m.players[1].score;
    const b = m.bird;
    if (lastRally !== m.rally || lastPoint !== point) {
      lastPoint = point;
      lastRally = m.rally;
      prediction = local(landingX(b), side) + noise() * (12 + error * 170);
      wait = 0.12 + error * 0.38 + random() * 0.16;
      aimError = noise() * (32 + error * 190);
      height = style.height + noise() * (40 + error * 190);
      attempted =
        prediction < baseline || random() < 0.025 + 0.32 * error ** 1.6;
    }
    if (attempted || (wait -= step) > 0) return;
    const x = local(b.x, side);
    const p = m.players[side];
    // Either cover the projected landing early or follow the current flight.
    const target = bot.anticipate && x > 425 ? prediction + 55 : x - 40;
    moveTo(m, side, clamp(target + aimError, 80, 385));
    if (x >= 430 || b.vy < 0 || b.y < height || Math.abs(p.x - b.x) > 105)
      return;
    attempted = true;
    let choice = random();
    // Alternate deep and short returns, occasionally breaking the pattern.
    if (bot.style === "variation" && choice < style.drop)
      choice = lastClear ? style.clear : 0;
    const hand = x < local(p.x, side) ? -1 : 1;
    const speed = bot.pace + noise() * (0.25 + error * 1.15);
    let swing: Swing;
    lastClear = choice < style.clear || b.y > 345;
    if (lastClear) {
      // Buy recovery time on low returns and push the opponent back before a drop.
      const high =
        b.y > 345 || bot.style === "defense" || bot.style === "variation";
      swing = high
        ? { dx: hand, dy: -4, speed: speed + 0.3 }
        : { dx: hand, dy: -1, speed };
    } else if (choice < style.drop)
      swing = {
        dx: hand,
        dy: 0,
        speed: clamp(0.48 + noise() * 0.3, 0.25, 0.74),
      };
    else if (choice < style.attack && b.y < 255)
      swing = {
        dx: hand,
        dy: 1,
        speed: speed + 0.18,
        curve: clamp(
          0.55 * bot.skill + noise() * (0.15 + error * 0.5),
          -0.3,
          0.75,
        ),
      };
    else swing = { dx: hand, dy: 0, speed };
    hit(m, side, swing);
  };
}

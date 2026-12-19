import {
  advance,
  floor,
  hit,
  moveTo,
  newMatch,
  step,
  type Controller,
  type Point,
  type Side,
} from "./match";
import type { Profile } from "./profile";
import { playerName } from "./rating";
import { createBot, styles } from "./opponents";
import { readSwing, sample, track, type Sample } from "./swing";
import { openSocket } from "./socket";
import { landingCall } from "./lines";

export function createCourt(
  root: HTMLElement,
  profile: Profile,
  endpoint: string | undefined,
  onStart: () => void,
) {
  const dialog = root.querySelector<HTMLDialogElement>("#court")!;
  const leave = dialog.querySelector<HTMLButtonElement>(".leave")!;
  const again = dialog.querySelector<HTMLButtonElement>(".again")!;
  const stroke = dialog.querySelector<HTMLElement>(".stroke")!;
  const arena = dialog.querySelector<SVGSVGElement>(".arena")!;
  const players = arena.querySelectorAll<SVGGElement>(".player");
  const shuttle = arena.querySelector("#flight use")!;
  const trail = arena.querySelectorAll("#flight circle");
  const flash = arena.querySelector("#contact-flash")!;
  const history: Point[] = [];
  let lastStroke = 0;
  const target = arena.querySelector("#foot-target")!;
  const outAreas = arena.querySelectorAll(".out-area");
  const landing = arena.querySelector("#landing")!;
  let controllers: (Controller | undefined)[] = [];
  let opponent = "";
  let liveElo = 0;
  let socket: WebSocket | undefined;
  let mode: "practice" | "computer" | "live" = "practice";
  let paired = false;
  // In the court and back in the queue after a live match.
  let waiting = false;
  let left = false;
  let side: Side = 0;
  let match = newMatch();
  let frame = 0;
  let gesture: { id: number; samples: Sample[] } | undefined;

  function label(selector: string, text: string) {
    const node = dialog.querySelector(selector)!;
    if (node.textContent !== text) node.textContent = text;
  }

  function draw() {
    const b = match.bird;
    const mirror = side ? -1 : 1;
    const x = side ? 1000 - b.x : b.x;
    const landed = b.y === floor && match.fault !== "Netz";
    const out = match.fault === "Aus";
    outAreas.forEach((area, i) =>
      area.setAttribute("opacity", out && i === Number(x > 500) ? "0.85" : "0"),
    );
    landing.setAttribute("opacity", landed ? "1" : "0");
    if (landed) {
      landing.setAttribute("transform", `translate(${x} ${floor})`);
      landing.setAttribute("color", out ? "#ff644e" : "#a7fa60");
    }
    // The cork has a radius of 10 plus its outline, scaled by 0.8.
    const y = b.y - 9 * Math.max(0, 1 - (floor - b.y) / 90);
    let angle = Math.atan2(b.vy, b.vx * mirror);
    const impact = match.impact;
    if (impact) {
      // The feathers follow the cork as the shuttle turns after contact.
      const turn = Math.max(
        0,
        1 - impact.age / (0.105 - 0.05 * impact.strength),
      );
      angle += mirror * impact.turn * turn ** 2;
      const t = impact.age / 0.15;
      const radius = (0.5 + impact.strength * 0.6) * (0.6 + t);
      flash.setAttribute(
        "transform",
        `translate(${side ? 1000 - impact.x : impact.x} ${impact.y}) scale(${radius})`,
      );
      flash.setAttribute(
        "opacity",
        String((1 - t) * (0.5 + impact.strength * 0.5)),
      );
    } else flash.setAttribute("opacity", "0");
    shuttle.setAttribute(
      "transform",
      `translate(${x} ${y}) rotate(${(angle * 180) / Math.PI}) scale(.8)`,
    );
    // A straight extrapolation from the current speed would leave a trail
    // behind the racket on impact and miss the bend at the top of a clear.
    if (match.pause > 0 || match.rally !== lastStroke) history.length = 0;
    lastStroke = match.rally;
    if (match.pause <= 0 && (history[0]?.x !== x || history[0]?.y !== y)) {
      history.unshift({ x, y });
      if (history.length > trail.length + 1) history.pop();
    }
    trail.forEach((dot, i) => {
      const sample = history[trail.length - i];
      dot.setAttribute("visibility", sample ? "visible" : "hidden");
      if (!sample) return;
      dot.setAttribute("cx", String(sample.x));
      dot.setAttribute("cy", String(sample.y));
    });
    const destination = match.players[side].destination;
    target.setAttribute(
      "visibility",
      destination === null || match.pause > 0 ? "hidden" : "visible",
    );
    if (destination !== null) target.setAttribute("cx", String(destination));
    players.forEach((node, index) => {
      const p = match.players[index === 0 ? side : 1 - side];
      const reach = p.swing / p.swingDuration;
      const swing = Math.sin(Math.PI * reach);
      const tilt = (p.backhand ? -1 : 1) * (15 + (30 + 65 * p.power) * swing);
      const px = side ? 1000 - p.x : p.x;
      node.setAttribute(
        "transform",
        `translate(${px} 0) scale(${index ? -1 : 1} 1)`,
      );
      const stance = 13 + Math.sin(p.stride) * 12 + swing * 12;
      node.querySelectorAll(".feet path").forEach((foot, i) => {
        foot.setAttribute(
          "transform",
          i
            ? `translate(${stance} 481) rotate(-12)`
            : `translate(${-stance} 499) rotate(14)`,
        );
      });
      node
        .querySelector("use")!
        .setAttribute(
          "transform",
          `translate(${p.reachX * reach} ${p.y + p.reachY * reach + p.curve * 60 * swing}) rotate(${tilt})`,
        );
    });
    label("#my-score", String(match.players[side].score));
    label("#their-score", String(match.players[1 - side].score));
    const won = match.hitter === side;
    const result = match.over
      ? won
        ? "Gewonnen!"
        : "Verloren"
      : match.pause > 0 && match.rally
        ? won
          ? "Dein Punkt"
          : "Gegenpunkt"
        : match.stroke;
    const call = landed ? landingCall(x, out) : match.fault;
    label(".stroke", call ? `${call} · ${result}` : result);
    again.hidden = !match.over || paired;
  }

  function begin(next: "computer" | "live") {
    cancelAnimationFrame(frame);
    gesture = undefined;
    mode = next;
    const player = profile.get();
    const { bot, range } = player;
    label("#my-name", playerName(player.id));
    label("#challenger", next === "live" ? opponent : bot.name);
    label("#my-elo", next === "live" ? "" : `${player.elo} Elo`);
    label("#their-elo", next === "live" ? "" : `${bot.elo} Elo`);
    label(
      ".rating",
      next === "live"
        ? `Duell · ${liveElo} Elo`
        : `Training · ${range.min}–${range.max} Elo · ${styles[bot.style].label}`,
    );
    if (!dialog.open) {
      onStart();
      dialog.showModal();
    }
    leave.focus();
    draw();
  }

  function result(elo: number, change: number) {
    if (mode === "computer") label("#my-elo", `${elo} Elo`);
    label(
      ".rating",
      `${mode === "live" ? "Duell" : "Training"} · ${elo} Elo (${change > 0 ? "+" : ""}${change})`,
    );
  }

  function disconnect() {
    paired = false;
    waiting = false;
    left = false;
    socket?.close();
    socket = undefined;
  }

  function ready() {
    if (paired && (mode !== "computer" || match.pause > 0 || match.over)) {
      cancelAnimationFrame(frame);
      socket?.send("ready");
    }
  }

  function connect() {
    if (!endpoint || socket) return;
    const ws = openSocket(endpoint);
    if (!ws) return;
    socket = ws;
    ws.onopen = () => {
      if (socket === ws) ws.send(profile.get().id);
    };
    ws.onmessage = ({ data }) => {
      if (socket !== ws) return;
      const update = JSON.parse(data);
      if (update.rankings) {
        const elo = update.rankings.self.elo;
        if (mode === "live" && match.over) result(elo, elo - liveElo);
        liveElo = elo;
        profile.update(update.rankings);
        return;
      }
      if (update.opponent) {
        opponent = update.opponent;
        paired = true;
        left = false;
        ready();
        return;
      }
      if (update.left) {
        left = true;
        resume();
        if (mode !== "live") return;
        if (waiting) showWaiting();
        else if (!match.over) label(".stroke", `${opponent} ist gegangen`);
        return;
      }
      match = update.match;
      side = update.side;
      paired = false;
      if (mode !== "live" || waiting) {
        waiting = false;
        begin("live");
      } else draw();
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = undefined;
      waiting = false;
      resume();
      if (mode === "live" && !match.over) {
        stroke.textContent = "Verbindung beendet";
      }
    };
  }

  // Without an opponent, continue training or offer another match.
  function resume() {
    paired = false;
    if (mode === "computer" && !match.over) runComputer();
    else again.hidden = waiting;
  }

  function runComputer() {
    cancelAnimationFrame(frame);
    let previous = performance.now();
    let elapsed = 0;
    function tick(now: number) {
      elapsed += Math.min(0.1, (now - previous) / 1000);
      previous = now;
      while (elapsed >= step) {
        advance(match, controllers);
        elapsed -= step;
        if (match.pause > 0 && paired) break;
      }
      draw();
      if (match.over) {
        const change = profile.finishTraining(match.hitter === 0);
        result(profile.get().elo, change);
      }
      if (paired && match.pause > 0) ready();
      else if (!match.over) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }

  function startComputer() {
    if (paired) return;
    side = 0;
    match = newMatch();
    controllers = [undefined, createBot(profile.get().bot)];
    begin("computer");
    connect();
    runComputer();
  }

  // Join the queue again. Two players who both want a rematch meet each other.
  function requeue() {
    match = newMatch();
    begin("live");
    waiting = true;
    showWaiting();
    if (socket) socket.send("again");
    else connect();
  }

  function showWaiting() {
    label(
      ".stroke",
      left ? `${opponent} ist gegangen · Warte auf Gegner` : "Warte auf Gegner",
    );
    if (left) label("#challenger", "");
  }

  function send(data: unknown) {
    if (
      !waiting &&
      !left &&
      !match.over &&
      socket?.readyState === WebSocket.OPEN
    )
      socket.send(JSON.stringify(data));
  }

  dialog.addEventListener("pointerdown", (e) => {
    if (
      !e.isPrimary ||
      e.button !== 0 ||
      (e.target as Element).closest("button")
    )
      return;
    dialog.setPointerCapture(e.pointerId);
    gesture = { id: e.pointerId, samples: [sample(e)] };
  });
  dialog.addEventListener("pointermove", (e) => {
    if (gesture?.id === e.pointerId) track(gesture.samples, e);
  });
  dialog.addEventListener("pointercancel", () => (gesture = undefined));
  dialog.addEventListener("pointerup", (e) => {
    if (gesture?.id !== e.pointerId) return;
    const { width, left } = arena.getBoundingClientRect();
    gesture.samples.push(sample(e));
    const swing = readSwing(gesture.samples, width);
    gesture = undefined;
    if (!swing) {
      const view = arena.viewBox.baseVal;
      const x = view.x + ((e.clientX - left) * view.width) / width;
      if (mode === "computer") moveTo(match, 0, x);
      else send({ x });
      return;
    }
    if (mode === "computer") hit(match, 0, swing);
    else send(swing);
  });

  leave.onclick = () => dialog.close();
  dialog.onclose = () => {
    cancelAnimationFrame(frame);
    disconnect();
    mode = "practice";
  };
  again.onclick = () => (mode === "live" ? requeue() : startComputer());
  return { connect, disconnect, startComputer };
}

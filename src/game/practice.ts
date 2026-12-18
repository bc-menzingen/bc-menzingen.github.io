import { createCourt } from "./court";
import { dropsEnabled } from "./dropPreference";
import { gameFeatures } from "./features";
import { createProfile } from "./profile";
import type { Point } from "./match";
import { shareShuttles } from "./socket";
import {
  bandColors,
  pickBandColor,
  type Shuttle,
  type Update,
} from "./shuttles";

const root = document.querySelector<HTMLElement>("#badminton")!;
const layer = root.querySelector<HTMLElement>("#shuttles")!;
const racket = root.querySelector<SVGElement>("#practice-racket")!;
const take = root.querySelector<HTMLButtonElement>("#take-racket")!;
const robot = root.querySelector<HTMLButtonElement>("#play-computer")!;
const key = "badminton-v1";
const goal = 10;
const features = gameFeatures(import.meta.env.PUBLIC_GAME_FEATURES);
const service = features.clicks
  ? import.meta.env.PUBLIC_GAME_SOCKET
  : undefined;
const endpoint = features.multiplayer ? service : undefined;
const games = features.computer || Boolean(endpoint);
const profile = createProfile(root, features.computer, Boolean(endpoint));
const birds = new Map<string, { svg: SVGSVGElement; shuttle: Shuttle }>();
let color: string | undefined;
let count = 0;
let equipped = false;
let drag:
  | {
      id: number;
      start: Point;
      previous: Point;
      time: number;
      moved: boolean;
      scored: boolean;
      link: boolean;
    }
  | undefined;
let suppressClick = false;
let followThrough: Animation | undefined;

function save() {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({
        count,
        birds: share ? [] : [...birds.values()].map(({ shuttle }) => shuttle),
      }),
    );
  } catch {
    // Storage is optional. Keep playing in the current document.
  }
}

function add(shuttle: Shuttle) {
  const { id, x, y, angle } = shuttle;
  if (birds.has(id)) return;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "-49 -32 64 64");
  svg.innerHTML = '<use href="#shuttle"></use>';
  if (bandColors.includes(shuttle.color))
    svg.style.setProperty("--shuttle-band", shuttle.color);
  svg.style.left = x * 100 + "%";
  svg.style.top = y * 100 + "%";
  svg.style.transform = `rotate(${angle}rad)`;
  birds.set(id, { svg, shuttle });
  layer.append(svg);
}

function receive(update: Update) {
  if ("snapshot" in update) {
    birds.clear();
    layer.replaceChildren();
    update.snapshot.forEach(add);
  } else if ("drop" in update) {
    add(update.drop);
  } else if ("remove" in update) {
    birds.get(update.remove)?.svg.remove();
    birds.delete(update.remove);
  } else {
    const { id, ux, uy, power } = update.hit;
    const bird = birds.get(id);
    if (!bird) return;
    birds.delete(id);
    fly(bird.svg, bird.shuttle, ux, uy, power);
  }
}

const share = service ? shareShuttles(service, receive) : undefined;

function progress() {
  take
    .querySelectorAll("circle")
    .forEach((dot, i) => dot.classList.toggle("hit", i < count));
  robot.hidden = !features.computer || count < goal;
}

function equip(value: boolean) {
  followThrough?.cancel();
  drag = undefined;
  equipped = value;
  document.body.classList.toggle("practicing", value);
  take.setAttribute("aria-pressed", String(value));
  racket.style.display = "none";
}

const court = createCourt(root, profile, endpoint, () => {
  profile.close();
  equip(false);
  if (share) return;
  birds.clear();
  layer.replaceChildren();
  save();
});
take.onclick = () => {
  if (!features.racket) return;
  equip(!equipped);
  if (equipped && games) {
    profile.get();
    court.connect();
  } else court.disconnect();
};
robot.onclick = () => {
  if (features.computer && count >= goal) court.startComputer();
};

// Some touch browsers suppress the next click after a swipe. Activate once on
// release inside the same button and suppress the compatibility mouse event.
for (const button of root.querySelectorAll("button")) {
  button.addEventListener("touchend", (e) => {
    if (e.touches.length) return;
    e.preventDefault();
    const { clientX, clientY } = e.changedTouches[0];
    if (button.contains(document.elementFromPoint(clientX, clientY)))
      button.click();
  });
}

function position(e: PointerEvent) {
  return { x: e.clientX, y: e.clientY };
}

// Share whole percentages so a drop doesn't reveal precise pointer coordinates.
function relative(value: number, size: number) {
  const ratio = Math.min(1, Math.max(0, value / size));
  return share ? Math.round(ratio * 100) / 100 : ratio;
}

// Choose on the first drop, after the board has had a chance to arrive.
function visitorColor() {
  const key = "badminton-band-v1";
  try {
    const saved = localStorage.getItem(key);
    if (saved && bandColors.includes(saved)) return saved;
  } catch {
    // The current page can still use one color without storage.
  }
  const chosen = pickBandColor(
    [...birds.values()].map(({ shuttle }) => shuttle.color),
  );
  try {
    localStorage.setItem(key, chosen);
  } catch {
    // Storage is optional.
  }
  return chosen;
}

function drop(e: MouseEvent) {
  if (!dropsEnabled()) return;
  color ??= visitorColor();
  const shuttle = {
    id: crypto.randomUUID(),
    color,
    x: relative(e.clientX, layer.clientWidth),
    y: relative(e.clientY, layer.clientHeight),
    angle: Math.random() * 2 * Math.PI,
  };
  add(shuttle);
  share?.({ drop: shuttle });
  save();
}

// Travel just beyond the edge in the swing direction. A short flight on a phone
// should be as easy to follow as a long one on a desktop.
function fly(
  bird: SVGSVGElement,
  p: Shuttle,
  ux: number,
  uy: number,
  power: number,
) {
  const width = layer.clientWidth;
  const height = layer.clientHeight;
  const exitX = (ux > 0 ? 1 - p.x : p.x) * width;
  const exitY = (uy > 0 ? 1 - p.y : p.y) * height;
  const length = Math.min(
    ux ? (exitX + 32) / Math.abs(ux) : Infinity,
    uy ? (exitY + 32) / Math.abs(uy) : Infinity,
  );
  const dx = length * ux;
  const dy = length * uy;
  const lift = Math.min(100, p.y * height * 0.7, Math.abs(dx) * 0.18);
  const duration =
    690 -
    110 * power +
    650 * Math.max(Math.abs(dx) / width, Math.abs(dy) / height);

  // Bend the path under gravity and turn the cork into the direction of travel.
  let angle = p.angle;
  // Normalize quadratic drag to the available space so even a soft tap
  // travels off the page. The dip under gravity follows elapsed time.
  const loss = 0.6 + power;
  const frames = Array.from({ length: 33 }, (_, i) => {
    const t = i / 32;
    const progress = Math.log1p(loss * t) / Math.log1p(loss);
    const rate = loss / ((1 + loss * t) * Math.log1p(loss));
    const y = dy * progress - 4 * lift * t * (1 - t);
    const turn =
      Math.atan2(dy * rate + 4 * lift * (2 * t - 1), dx * rate) - angle;
    angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, i / 3);
    return {
      transform: `translate(${dx * progress}px,${y}px) rotate(${angle}rad)`,
    };
  });
  const flight = bird.animate(frames, {
    duration,
    fill: "forwards",
  });
  flight.onfinish = () => bird.remove();
}

// Sweep the entire segment, including shuttles between two sparse pointer events.
function sweep(from: Point, to: Point, elapsed: number) {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (!distance) return false;
  let hit = false;
  for (const [id, { shuttle: p }] of birds) {
    const x = p.x * layer.clientWidth - from.x,
      y = p.y * layer.clientHeight - from.y;
    const t = Math.max(
      0,
      Math.min(1, (x * dx + y * dy) / (distance * distance)),
    );
    const offset = Math.hypot(x - t * dx, y - t * dy) / 37;
    if (offset > 1) continue;
    hit = true;
    const power =
      Math.min(1, distance / Math.max(16, elapsed) / 2.5) *
      (1 - 0.4 * offset ** 2);
    const change = { hit: { id, ux: dx / distance, uy: dy / distance, power } };
    receive(change);
    share?.(change);
  }
  return hit;
}

function move(e: PointerEvent) {
  if (!equipped || !e.isPrimary) return;
  const p = position(e);
  racket.style.display = "block";
  racket.style.translate = `${p.x}px ${p.y}px`;
  if (!drag || drag.id !== e.pointerId) return;
  if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 10)
    return;
  drag.moved = true;
  const dx = p.x - drag.previous.x;
  const dy = p.y - drag.previous.y;
  if (dx || dy) racket.style.rotate = `${(62 * dx) / Math.hypot(dx, dy)}deg`;
  if (sweep(drag.previous, p, e.timeStamp - drag.time)) {
    if (!drag.scored) {
      drag.scored = true;
      count = Math.min(goal, count + 1);
      progress();
    }
    save();
  }
  drag.previous = p;
  drag.time = e.timeStamp;
}

// Native image and link dragging can cancel the pointer stream mid-swing.
document.addEventListener("dragstart", (e) => {
  if (equipped && (e.target as Element).closest("img, a")) e.preventDefault();
});
document.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  suppressClick = false;
  const target = e.target as Element;
  if (
    !equipped ||
    target.closest("button, dialog, .game-tools, .contact-links, .site-info")
  )
    return;
  target.setPointerCapture(e.pointerId);
  followThrough?.cancel();
  drag = {
    id: e.pointerId,
    start: position(e),
    previous: position(e),
    time: e.timeStamp,
    moved: false,
    scored: false,
    link: !!target.closest("a"),
  };
  move(e);
});
document.addEventListener("pointermove", move);
document.addEventListener("pointerup", (e) => {
  if (drag?.id !== e.pointerId) return;
  move(e);
  // A quick touch after a swipe may end without a synthetic click.
  suppressClick = drag.moved || !drag.link;
  if (!drag.moved && !drag.link) drop(e);
  drag = undefined;
  if (e.pointerType !== "mouse") {
    followThrough = racket.animate(
      [{ opacity: 1, offset: 0.4 }, { opacity: 0 }],
      180,
    );
    followThrough.onfinish = () => (racket.style.display = "none");
  }
});
document.addEventListener("pointercancel", () => {
  drag = undefined;
  racket.style.display = "none";
});
document.addEventListener(
  "click",
  (e) => {
    if (
      !features.clicks ||
      !e.detail ||
      (e.target as Element).closest(
        "#badminton, dialog, .contact-links, .site-info",
      )
    )
      return;
    if (suppressClick) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    drop(e);
  },
  true,
);
document.addEventListener("keydown", (e) => {
  if (equipped && e.key === "Escape" && !document.querySelector("dialog[open]"))
    take.click();
});
window.addEventListener("pagehide", () => {
  equip(false);
  court.disconnect();
});

try {
  const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
  if (features.clicks && saved) {
    count = saved.count;
    if (!share) {
      for (const bird of saved.birds) {
        bird.id ??= crypto.randomUUID();
        add(bird);
      }
    }
  }
} catch {
  // Start with an empty page if session storage is unavailable.
}
take.hidden = !features.racket;
take
  .querySelector(".swing-count")!
  .toggleAttribute("hidden", !features.computer);
progress();
root.hidden = !features.clicks;

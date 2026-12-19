import { createCourt } from "./court";
import { dropsEnabled } from "./dropPreference";
import { gameFeatures } from "./features";
import { createProfile } from "./profile";
import { step, type Point } from "./match";
import { shareShuttles } from "./socket";
import { fullSpeed, strike } from "./strike";
import { readSwing, sample, track, type Sample } from "./swing";
import {
  bandColors,
  pickBandColor,
  type Hit,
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
type Bird = { svg: SVGSVGElement; shuttle: Shuttle; flying?: boolean };
const birds = new Map<string, Bird>();
let color: string | undefined;
let count = 0;
let equipped = false;
type Drag = {
  id: number;
  start: Point;
  samples: Sample[];
  moved: boolean;
  contact?: string;
  struck: boolean;
  link: boolean;
};
let drag: Drag | undefined;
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

function place(svg: SVGSVGElement, { x, y, angle }: Shuttle) {
  svg.style.left = x * 100 + "%";
  svg.style.top = y * 100 + "%";
  svg.style.transform = `rotate(${angle}rad)`;
}

function add(shuttle: Shuttle) {
  const { id } = shuttle;
  if (birds.has(id)) return;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "-49 -32 64 64");
  svg.innerHTML = '<use href="#shuttle"></use>';
  if (bandColors.includes(shuttle.color))
    svg.style.setProperty("--shuttle-band", shuttle.color);
  place(svg, shuttle);
  birds.set(id, { svg, shuttle });
  layer.append(svg);
}

function remove(id: string) {
  birds.get(id)?.svg.remove();
  birds.delete(id);
}

function receive(update: Update) {
  if ("snapshot" in update) {
    birds.clear();
    layer.replaceChildren();
    update.snapshot.forEach(add);
  } else if ("drop" in update) {
    add(update.drop);
  } else if ("remove" in update) {
    remove(update.remove);
  } else {
    if (update.shuttle) {
      // Another visitor hit first. Start from the shared position.
      remove(update.hit.id);
      add(update.shuttle);
    }
    const bird = birds.get(update.hit.id);
    if (bird) fly(bird, update.hit);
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

// Scale the shared flight to this screen.
function fly(bird: Bird, hit: Hit) {
  const { svg, shuttle } = bird;
  const { path, landed } = strike(shuttle, hit);
  const end = landed ?? shuttle;
  const width = layer.clientWidth;
  const height = layer.clientHeight;
  let angle = shuttle.angle;
  const turn = (to: number, rate: number) => {
    angle += Math.atan2(Math.sin(to - angle), Math.cos(to - angle)) * rate;
  };
  const frames = path.map(({ x, y }, i) => {
    const last = path[i - 1];
    // The cork turns into the direction of travel right after the impact.
    if (last)
      turn(
        Math.atan2((y - last.y) * height, (x - last.x) * width),
        Math.min(1, i / 3),
      );
    return {
      transform: `translate(${(x - end.x) * width}px,${(y - end.y) * height}px) rotate(${angle}rad)`,
      opacity: 1,
    };
  });
  // Tip over onto the floor, or fade if the shuttle came down on the page edge.
  for (let i = 1; i <= 8; i++) {
    if (landed) turn(landed.angle, i / 8);
    const { x, y } = landed ?? path[path.length - 1];
    frames.push({
      transform: `translate(${(x - end.x) * width}px,${(y - end.y) * height}px) rotate(${angle}rad)`,
      opacity: landed ? 1 : 1 - i / 8,
    });
  }
  const duration = (frames.length - 1) * step * 1000;

  if (landed) {
    place(svg, landed);
    bird.shuttle = landed;
    bird.flying = true;
  } else birds.delete(shuttle.id);
  svg.animate(frames, {
    duration,
    fill: landed ? "none" : "forwards",
  }).onfinish = () => {
    bird.flying = false;
    if (!landed) svg.remove();
  };
}

// Find the first shuttle along the entire segment, including those between two
// sparse pointer events.
function touch(from: Point, to: Point) {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (!distance) return;
  let first: { id: string; t: number; offset: number } | undefined;
  for (const [id, { shuttle: p, flying }] of birds) {
    if (flying) continue;
    const x = p.x * layer.clientWidth - from.x,
      y = p.y * layer.clientHeight - from.y;
    const t = Math.max(
      0,
      Math.min(1, (x * dx + y * dy) / (distance * distance)),
    );
    const offset = Math.hypot(x - t * dx, y - t * dy);
    if (offset > 37) continue;
    if (!first || t < first.t || (t === first.t && offset < first.offset))
      first = { id, t, offset };
  }
  return first?.id;
}

// A stroke hits at most one shuttle, with the swing of a match.
function swing(stroke: Drag) {
  if (drag !== stroke || !stroke.contact) return;
  const shuttle = birds.get(stroke.contact)?.shuttle;
  stroke.contact = undefined;
  const read = readSwing(stroke.samples, layer.clientWidth);
  if (!shuttle || !read) return;
  stroke.struck = true;
  const { id, x, y } = shuttle;
  const { dx, dy, speed, curve = 0 } = read;
  const distance = Math.hypot(dx, dy);
  const change = {
    hit: {
      id,
      x,
      y,
      ux: dx / distance,
      uy: dy / distance,
      power: Math.min(1, speed / fullSpeed),
      curve,
    },
  };
  receive(change);
  share?.(change);
  count = Math.min(goal, count + 1);
  progress();
  save();
}

function move(e: PointerEvent) {
  if (!equipped || !e.isPrimary) return;
  const p = position(e);
  racket.style.display = "block";
  racket.style.translate = `${p.x}px ${p.y}px`;
  if (!drag || drag.id !== e.pointerId) return;
  const previous = drag.samples[drag.samples.length - 1];
  track(drag.samples, e);
  if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 10)
    return;
  const from = drag.moved ? previous : drag.start;
  drag.moved = true;
  const dx = p.x - from.x;
  const dy = p.y - from.y;
  if (dx || dy) racket.style.rotate = `${(62 * dx) / Math.hypot(dx, dy)}deg`;
  if (drag.struck || drag.contact) return;
  drag.contact = touch(from, p);
  // Include the follow-through so a swing that starts at the shuttle counts.
  if (drag.contact) setTimeout(swing, 80, drag);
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
    samples: [sample(e)],
    moved: false,
    struck: false,
    link: !!target.closest("a"),
  };
  move(e);
});
document.addEventListener("pointermove", move);
document.addEventListener("pointerup", (e) => {
  if (drag?.id !== e.pointerId) return;
  move(e);
  swing(drag);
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

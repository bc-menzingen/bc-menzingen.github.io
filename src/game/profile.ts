import { initialElo, playerName, validId, type Rankings } from "./rating";
import { closestRange, drawOpponent, league, trainingResult } from "./training";
import { styles } from "./opponents";

const storageKey = "badminton-player-v1";
// Older profiles saved a one-based level on either the original five levels
// or the first simulated ladder. Recover the difficulty before drawing a bot.
const previousLadder = [
  434, 477, 548, 605, 650, 731, 845, 933, 1026, 1084, 1273, 1385, 1515, 1720,
  1773,
];

function loadPlayer() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (
      typeof data?.id === "string" &&
      validId.test(data.id) &&
      Number.isSafeInteger(data.elo)
    ) {
      const target = Number.isSafeInteger(data.target)
        ? data.target
        : data.ladder
          ? previousLadder[data.level - 1]
          : [800, 900, 1000, 1100, 1200][data.level - 1];
      const range = closestRange(target ?? data.elo);
      return {
        id: data.id as string,
        elo: data.elo as number,
        range,
        bot:
          range.opponents.find((bot) => bot.name === data.opponent) ??
          drawOpponent(range),
      };
    }
  } catch {
    // Private browsing can disable storage.
  }
  const range = closestRange(initialElo);
  return {
    id: crypto.randomUUID(),
    elo: initialElo,
    range,
    bot: drawOpponent(range),
  };
}

export function createProfile(
  root: HTMLElement,
  computer: boolean,
  online: boolean,
) {
  const button = root.querySelector<HTMLButtonElement>("#show-ranking")!;
  const dialog = root.querySelector<HTMLDialogElement>("#ranking")!;
  const list = dialog.querySelector(".live-standings")!;
  const training = dialog.querySelector<HTMLElement>(".training")!;
  const roster = training.querySelector("details")!;
  training.hidden = !computer;
  let player: ReturnType<typeof loadPlayer> | undefined;
  let rankings: Rankings | undefined;

  function save() {
    if (!player) return;
    const { id, elo, range, bot } = player;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ id, elo, target: range.target, opponent: bot.name }),
      );
    } catch {
      // The current page can still keep score.
    }
  }

  function get() {
    if (!player) {
      player = loadPlayer();
      save();
      button.hidden = false;
    }
    return player;
  }

  function show() {
    const { id, elo, range, bot } = get();
    dialog.querySelector("h2")!.textContent = playerName(id);
    if (computer) {
      training.querySelector(".training-rating")!.textContent =
        `Training · ${elo} Elo`;
      training.querySelector(".training-range")!.textContent =
        `Auslosung · ${range.min}–${range.max} Elo`;
      training.querySelector(".next-opponent")!.textContent =
        `Als Nächstes · ${bot.name} · ${styles[bot.style].label}`;
      const rows = league.map((entry) => {
        const row = document.createElement("li");
        if (range.opponents.includes(entry)) row.className = "in-range";
        if (entry === bot) row.setAttribute("aria-current", "step");
        const score = document.createElement("b");
        score.textContent = String(entry.elo);
        row.append(`${entry.name} · ${styles[entry.style].label}`, score);
        return row;
      });
      training.querySelector("ol")!.replaceChildren(...rows);
    }
    const live = dialog.querySelector<HTMLElement>(".live-rating")!;
    live.hidden = !online;
    const me = rankings?.self;
    live.textContent = me
      ? `Duell · ${me.elo} Elo · ${me.rank ? "Rang " + me.rank : "Noch ohne Rang"}`
      : "Rangliste nicht verbunden";
    list.replaceChildren();
    for (const entry of rankings?.top ?? []) {
      const li = document.createElement("li");
      li.value = entry.rank;
      const score = document.createElement("b");
      score.textContent = String(entry.elo);
      li.append(entry.name, score);
      list.append(li);
    }
  }

  function centerDraw() {
    if (roster.open)
      roster
        .querySelector("[aria-current]")
        ?.scrollIntoView({ block: "center" });
  }

  roster.ontoggle = centerDraw;
  button.onclick = () => {
    show();
    dialog.showModal();
    centerDraw();
  };
  dialog.querySelector("button")!.onclick = () => dialog.close();

  return {
    get,
    close: () => dialog.close(),
    finishTraining(won: boolean) {
      const p = get();
      const result = trainingResult(p, won);
      const change = result.elo - p.elo;
      Object.assign(p, result);
      save();
      return change;
    },
    update(data: Rankings) {
      rankings = data;
      if (dialog.open) show();
    },
  };
}

export type Profile = ReturnType<typeof createProfile>;

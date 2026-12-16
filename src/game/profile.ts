import {
  closestLevel,
  league,
  initialElo,
  initialLevel,
  playerName,
  trainingResult,
  validId,
  type Rankings,
} from "./rating";
import { styles } from "./opponents";

const storageKey = "badminton-player-v1";

function loadPlayer() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (
      typeof data?.id === "string" &&
      validId.test(data.id) &&
      Number.isSafeInteger(data.elo) &&
      Number.isInteger(data.level) &&
      data.level >= 1 &&
      data.level <= league.length
    )
      return {
        id: data.id as string,
        elo: data.elo as number,
        // Migrate the former five levels by their opponent Elo, retaining the browser ID.
        level: data.ladder
          ? (data.level as number)
          : closestLevel(700 + 100 * data.level),
      };
  } catch {
    // Private browsing can disable storage.
  }
  return { id: crypto.randomUUID(), elo: initialElo, level: initialLevel };
}

export function createProfile(
  root: HTMLElement,
  computer: boolean,
  online: boolean,
) {
  const button = root.querySelector<HTMLButtonElement>("#show-ranking")!;
  const dialog = root.querySelector<HTMLDialogElement>("#ranking")!;
  const list = dialog.querySelector(".live-standings")!;
  const roster = dialog.querySelector<HTMLDetailsElement>("details")!;
  roster.hidden = !computer;
  let player: ReturnType<typeof loadPlayer> | undefined;
  let rankings: Rankings | undefined;

  function save() {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ ...player, ladder: 1 }),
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
    const { id, elo, level } = get();
    dialog.querySelector("h2")!.textContent = playerName(id);
    const training = dialog.querySelector<HTMLElement>(".training-rating")!;
    training.hidden = !computer;
    training.textContent = `Training · ${elo} Elo · Stufe ${level}/${league.length}`;
    if (computer) {
      const rows = league.map((bot, index) => {
        const row = document.createElement("li");
        if (index === level - 1) row.setAttribute("aria-current", "step");
        const score = document.createElement("b");
        score.textContent = String(bot.elo);
        row.append(`${bot.name} · ${styles[bot.style].label}`, score);
        return row;
      });
      roster.querySelector("ol")!.replaceChildren(...rows);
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

  button.onclick = () => {
    show();
    dialog.showModal();
  };
  dialog.querySelector("button")!.onclick = () => dialog.close();

  return {
    get,
    close: () => dialog.close(),
    finishTraining(won: boolean) {
      const p = get();
      const result = trainingResult(p.elo, p.level, won);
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

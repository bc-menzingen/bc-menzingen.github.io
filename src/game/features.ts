// An empty Actions variable keeps the defaults. Use "none" to switch everything off.
export function gameFeatures(value?: string) {
  const tags = new Set(
    (
      value?.trim() || "shuttle-clicks,racket,computer-game,multiplayer-game"
    ).split(/[\s,]+/),
  );
  const clicks = tags.has("shuttle-clicks");
  const racket = clicks && tags.has("racket");
  return {
    clicks,
    racket,
    computer: racket && tags.has("computer-game"),
    multiplayer: racket && tags.has("multiplayer-game"),
  };
}

// GitHub Actions passes an unset repository variable as an empty string.
export function gameFeatures(value = "") {
  const tags = new Set(value.split(/[\s,]+/));
  const clicks = tags.has("shuttle-clicks");
  const racket = clicks && tags.has("racket");
  return {
    clicks,
    racket,
    computer: racket && tags.has("computer-game"),
    multiplayer: racket && tags.has("multiplayer-game"),
  };
}

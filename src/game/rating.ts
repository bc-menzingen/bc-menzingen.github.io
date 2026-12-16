export const initialElo = 1000;
export const validId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export type Standing = { name: string; elo: number; rank: number };
export type Rankings = { self: Standing; top: Standing[] };

// Generate the same pseudonym from the random browser ID on both ends.
// No free-form names or browser IDs appear on the leaderboard.
export function playerName(id: string) {
  const first = [
    "Blitz",
    "Berg",
    "Nebel",
    "Stern",
    "Mond",
    "Wind",
    "Eis",
    "Gold",
    "Tal",
    "See",
    "Wald",
    "Rot",
  ];
  const second = [
    "fuchs",
    "luchs",
    "hase",
    "adler",
    "wolf",
    "bär",
    "spatz",
    "dachs",
    "falke",
    "uhu",
    "igel",
    "otter",
  ];
  const n = Number.parseInt(id.slice(0, 8), 16);
  return (
    first[n % first.length] +
    second[(n >>> 8) % second.length] +
    (10 + ((n >>> 16) % 90))
  );
}

export function eloDelta(elo: number, opponent: number, won: boolean) {
  const expected = 1 / (1 + 10 ** ((opponent - elo) / 400));
  return Math.round(32 * (Number(won) - expected));
}

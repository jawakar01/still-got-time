/**
 * The QR payload: game, date, time of day, stats and ranks. Nothing else.
 * Kept short because a smaller payload means larger QR modules, which scan more reliably.
 *
 *   SGT1  0  04U  D  22113  0A00...  X7Q  K2M9QZ
 *   magic |  |    |  stats  ranks    |    checksum
 *      game  day  time               hash of the character list
 */
import { blank, daysOf, games, goodSave, monthsOf } from "./state.ts";
import type { Game, Save } from "./planner.ts";
import { CantRead } from "./saves.ts";

const MARK = "SGT1",
  b36 = (n: number, w: number) => n.toString(36).toUpperCase().padStart(w, "0");
/** FNV-1a. Detects misreads. It is not a signature. */
function check(text: string, width: number): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return b36(h % 36 ** width, width);
}
const people = (g: Game) =>
  check([...g.stats, ...g.links.map(l => l.id), g.start, g.end].join(), 3);
const allDays = (g: Game) => monthsOf(g).flatMap(m => daysOf(g, m));

export function toCode(g: Game, s: Save): string {
  const body =
    MARK +
    games.findIndex(x => x.id === g.id) +
    b36(allDays(g).indexOf(s.date), 3) +
    (s.slot === "day" ? "D" : "N") +
    g.stats.map(k => b36(s.stats[k], 1)).join("") +
    g.links.map(l => b36(s.ranks[l.id] ?? 0, 1)).join("") +
    people(g);
  return body + check(body, 6);
}
/** Checks everything before trusting it. */
export function fromCode(text: string): { game: number; save: Save } {
  if (!text.startsWith("SGT"))
    throw new CantRead(
      "That's a different code. Point the camera at the one Still Got Time shows on your PC.",
    );
  const old = new CantRead(
    "This code comes from a different version of Still Got Time. Get the newest one on both your PC and your phone.",
  );
  if (!text.startsWith(MARK)) throw old;
  const body = text.slice(0, -6),
    g = games[+text[4]];
  if (!g || check(body, 6) !== text.slice(-6))
    throw new CantRead("The code didn't come through properly. Try again.");
  const n = g.stats.length,
    ranks = 9 + n;
  if (body.length !== ranks + g.links.length + 3 || body.slice(-3) !== people(g)) throw old;
  const save = {
    ...blank(g),
    date: allDays(g)[parseInt(text.slice(5, 8), 36)],
    slot: text[8] === "N" ? "night" : "day",
    stats: Object.fromEntries(g.stats.map((k, i) => [k, parseInt(body[9 + i], 36)])),
    ranks: Object.fromEntries(
      g.links
        .map((l, i) => [l.id, parseInt(body[ranks + i], 36)])
        .filter(([, r]) => (r as number) > 0),
    ),
  } as Save;
  if (!goodSave(g, save)) throw new CantRead("The code didn't come through properly. Try again.");
  return { game: games.indexOf(g), save };
}

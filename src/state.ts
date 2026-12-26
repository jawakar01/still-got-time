import p5r from "../data/p5r.json";
import p3r from "../data/p3r.json";
import metaphor from "../data/metaphor.json";
import p4g from "../data/p4g.json";
import { addDays, type Game, type Link, type Save } from "./planner.ts";

/** Saves and phone codes remember a game by its place here, so new games go at the end. */
export const games = [p5r, p3r, metaphor, p4g] as unknown as Game[];

/**
 * Persisted state. `cur` indexes the open game. `saves` has one entry per game, null until set up.
 * `cleared` keeps wiped progress, so it can be restored until the game is set up again.
 */
export interface State {
  v: 2;
  cur: number;
  saves: (Save | null)[];
  cleared: (Save | null)[];
  answers: boolean;
  names: boolean;
}
export const empty = (): State => ({
  v: 2,
  cur: 0,
  saves: games.map(() => null),
  cleared: games.map(() => null),
  answers: false,
  names: false,
});

export const blank = (g: Game): Save => ({
  date: g.start,
  slot: "day",
  stats: Object.fromEntries(g.stats.map(s => [s, 1])),
  ranks: {},
  pace: g.perfectPace,
  statSessions: g.statSessions,
  reserve: g.reserve,
  blocked: [],
  prog: {},
  sp: {},
  last: {},
  favs: [],
});

/** Real dates only. Metaphor has 30 days in every month. */
export const dayExists = (g: Game, d: string) =>
  d >= g.start && d <= g.end && !(g.monthDays && +d.slice(8) > g.monthDays);
export function monthsOf(g: Game): string[] {
  const out: string[] = [];
  for (let d = g.start; d <= g.end; d = addDays(d, 1))
    if (!out.includes(d.slice(0, 7))) out.push(d.slice(0, 7));
  return out;
}
export function daysOf(g: Game, month: string): string[] {
  const out: string[] = [];
  for (let d = month + "-01"; d.startsWith(month); d = addDays(d, 1))
    if (dayExists(g, d)) out.push(d);
  return out;
}
/** Days left in the plan, counting today. */
export function daysLeft(g: Game, from: string): number {
  let n = 0;
  for (let d = from; d <= g.end; d = addDays(d, 1)) if (dayExists(g, d)) n++;
  return n;
}
/** The rank to show. Some people join by themselves once the story reaches them. */
export const rankOf = (s: Save, l: Link) =>
  Math.max(s.ranks[l.id] ?? 0, l.freeFirst && s.date >= l.start ? 1 : 0);

const isNumber = (x: unknown, lo: number, hi: number) =>
  typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi;
/** Validates localStorage per game, so one corrupt entry resets that game instead of crashing the app. */
export function goodSave(g: Game, s: any): s is Save {
  return (
    !!s &&
    typeof s.date === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(s.date) &&
    dayExists(g, s.date) &&
    (s.slot === "day" || s.slot === "night") &&
    !!s.stats &&
    g.stats.every(k => isNumber(s.stats[k], 1, g.statMax)) &&
    !!s.ranks &&
    Object.values(s.ranks).every(r => isNumber(r, 0, g.maxRank)) &&
    isNumber(s.pace, 0, 20) &&
    isNumber(s.statSessions, 1, 20) &&
    isNumber(s.reserve, 0, 60) &&
    Array.isArray(s.blocked) &&
    s.blocked.every((b: unknown) => typeof b === "string")
  );
}
export function restore(text: string | null): State {
  try {
    const x = JSON.parse(text ?? "null");
    if (x?.v !== 2 || !Array.isArray(x.saves)) return empty();
    const read = (list: any) =>
      games.map((g, i) => (goodSave(g, list?.[i]) ? ({ ...blank(g), ...list[i] } as Save) : null));
    return {
      v: 2,
      saves: read(x.saves),
      cleared: read(x.cleared),
      cur: isNumber(x.cur, 0, games.length - 1) ? x.cur : 0,
      answers: x.answers === true,
      names: x.names === true,
    };
  } catch {
    return empty();
  }
}

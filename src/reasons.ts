// Says why the plan wants something, using only what is really in the plan. The words are written in main.ts.
import {
  addDays,
  deadlineOf,
  gameOf,
  isFree,
  openOn,
  targetOf,
  type Game,
  type Link,
  type Plan,
  type Save,
  type Step,
} from "./planner.ts";

export interface Opens {
  id: string;
  rank: number;
}
export type Reason =
  /** Raising a stat: the level that matters next, who it is for, and how many more sessions the plan spends on it. */
  | { kind: "stat"; level: number; who: Opens[]; more: number; by: string }
  /**
   * `more` is the hangouts planned after this one, `days` the days they could happen on, `last` the
   * final one of those. `short` means the plan can't finish this person.
   */
  | {
      kind: "link";
      more: number;
      days: number;
      last: string;
      short: boolean;
      opens: (Opens & { at: number })[];
    };

type LinkStep = Extract<Step, { kind: "link" }>;
const hangouts = (steps: Step[]) => steps.filter((y): y is LinkStep => y.kind === "link");

/** Days after `from` when this person could be seen, leaving the gap they need between visits. */
function daysFor(g: Game, s: Save, l: Link, from: string): { days: number; last: string } {
  let days = 0,
    last = from;
  for (let d = addDays(from, l.gap ?? 1); d <= deadlineOf(g, l);) {
    const can = (["day", "night"] as const).some(
      h => isFree(g, d, h, s.blocked) && openOn(g, l, d, h),
    );
    if (can) {
      days++;
      last = d;
    }
    d = addDays(d, can ? (l.gap ?? 1) : 1);
  }
  return { days, last };
}

/** Why the first step of the plan is worth doing. Null when there is nothing true to add. */
export function reason(whole: Game, s: Save, p: Plan): Reason | null {
  const g = gameOf(whole, p);
  const [x, ...rest] = p.steps,
    later = hangouts(rest);
  if (x?.kind === "stat") {
    const uses = later
      .filter(y => y.up)
      .flatMap(y =>
        g.links
          .find(l => l.id === y.id)!
          .gates.filter(
            q => q.rank === y.rank && q.stat === x.stat && q.level! > (s.stats[x.stat] ?? 1),
          )
          .map(q => ({ id: y.id, rank: y.rank, level: q.level! })),
      );
    if (!uses.length) return null;
    const level = Math.min(...uses.map(u => u.level)),
      at = p.steps.findIndex(
        y => y.kind === "stat" && y.stat === x.stat && y.up && y.level === level,
      );
    if (at < 0) return null;
    return {
      kind: "stat",
      level,
      by: p.steps[at].date,
      more: p.steps.slice(1, at + 1).filter(y => y.kind === "stat" && y.stat === x.stat).length,
      who: uses.filter(u => u.level === level).map(({ id, rank }) => ({ id, rank })),
    };
  }
  if (x?.kind === "link") {
    const l = g.links.find(y => y.id === x.id)!;
    const opens = g.links.flatMap(o =>
      o.gates
        .filter(
          q =>
            q.link === x.id &&
            q.min! >= x.rank &&
            later.some(y => y.id === o.id && y.rank === q.rank),
        )
        .map(q => ({ id: o.id, rank: q.rank, at: q.min! })),
    );
    return {
      kind: "link",
      more: later.filter(y => y.id === x.id).length,
      ...daysFor(g, s, l, x.date),
      short: p.misses.some(m => m.id === x.id),
      opens,
    };
  }
  return null;
}

/** Ranks the story gives on a known day, in order: bonds that need no free time, and people who join by themselves. */
export const storyRanks = (g: Game) =>
  [
    ...g.auto
      .flatMap(a =>
        Object.keys(a.ranks).map((k, i, all) => ({
          id: a.id,
          from: i ? +all[i - 1] : 0,
          to: +k,
          date: a.ranks[k],
        })),
      )
      .filter(x => /^\d{4}-/.test(x.date)),
    ...g.links.filter(l => l.freeFirst).map(l => ({ id: l.id, from: 0, to: 1, date: l.start })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

/** The day the plan finishes each person who isn't finished yet, in order. */
export const finishes = (g: Game, p: Plan) =>
  hangouts(p.steps)
    .filter(
      y =>
        y.up &&
        y.rank ===
          targetOf(
            g,
            g.links.find(l => l.id === y.id)!,
          ),
    )
    .map(y => ({ id: y.id, date: y.date }));

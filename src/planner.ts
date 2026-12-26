export type Slot = "day" | "night";
export interface Gate {
  rank: number;
  stat?: string;
  level?: number;
  from?: string;
  link?: string;
  min?: number;
  /** This rank only happens in one half of the day. */
  slot?: Slot;
  /** Days when this rank can't happen, though the person is around. */
  closed?: string[];
  /** The last day to reach this rank. Miss it and the person goes no further. */
  by?: string;
}
export interface Link {
  id: string;
  name: string;
  arcana: string;
  start: string;
  days: string;
  slot: Slot | "any";
  gates: Gate[];
  target?: number;
  deadline?: string;
  freeFirst?: boolean;
  spoiler?: boolean;
  check?: string;
  note?: string;
  /**
   * Overrides `days` during part of the year. `dates` lists exact days instead, like "01-13 01-14".
   * `maybe` works like the one below.
   */
  when?: { from: string; to: string; days: string; dates?: string; maybe?: string }[];
  /** Days sources disagree on. Never planned, but enough to stop us saying "can't be done". */
  maybe?: string;
  /** "no": not around when it rains. */
  rain?: "no";
  /** Only around when school is on. */
  school?: boolean;
  closed?: string[];
  /** Days between visits, when it is more than one. */
  gap?: number;
  /** Ranks that don't come from points, so a matching Persona does nothing. */
  noPersona?: boolean;
  /** Things to do or bring, one after another. */
  steps?: string[];
}
/** A bond that needs no free time. Each rank has a date, or words for the moment it happens. */
/** `ranks` holds a day, or words for what the rank takes. `from` is the first day, when rank 1 is written in words. */
export interface Auto {
  id: string;
  name: string;
  arcana: string;
  spoiler?: boolean;
  from?: string;
  ranks: Record<string, string>;
  note?: string;
}
export interface Game {
  id: string;
  title: string;
  bond: string;
  maxRank: number;
  weekdays: boolean;
  start: string;
  end: string;
  statMax: number;
  stats: string[];
  statSessions: number;
  reserve: number;
  perfectPace: number;
  blocked: string[];
  guide: string;
  auto: Auto[];
  links: Link[];
  calendar?: string;
  monthDays?: number;
  /** Set when dungeons only ever use one half of the day. */
  dungeonSlot?: Slot;
  /** Slots the story takes. Written "2016-05-11..2016-05-13", or "2016-05-16 day" for one half of a day. */
  closed?: string[];
  /** Evenings stuck at home and days stuck travelling. Not planned, but counted as possible. */
  home?: string[];
  rain?: string[];
  holidays?: string[];
  noSchool?: string[];
  /**
   * The game stops at `end` instead, unless `id` is at `rank` in time. A save dated `open` or later
   * proves it didn't stop. `links` overrides the people data for the shorter game.
   */
  early?: {
    end: string;
    id: string;
    rank: number;
    open: string;
    links: Record<string, Partial<Link>>;
  };
}
export interface Save {
  date: string;
  slot: Slot;
  stats: Record<string, number>;
  ranks: Record<string, number>;
  /** Every Nth rank-up needs one extra hangout. 0 = never. */
  pace: number;
  statSessions: number;
  reserve: number;
  blocked: string[];
  /** Hangouts and study sessions already banked towards the next rank. */
  prog?: Record<string, number>;
  sp?: Record<string, number>;
  /** The day each person was last seen. */
  last?: Record<string, string>;
  /** People who must never be given up on. */
  favs?: string[];
}
export type Step =
  | { date: string; slot: Slot; kind: "link"; id: string; rank: number; up: boolean }
  | { date: string; slot: Slot; kind: "stat"; stat: string; level: number; up: boolean }
  | { date: string; slot: Slot; kind: "buffer" | "free" };
/** `certain` means it can't be done at all. Otherwise the planner just couldn't fit them in. */
export interface Miss {
  id: string;
  reached: number;
  target: number;
  why: string;
  certain: boolean;
}
export interface Plan {
  ok: boolean;
  steps: Step[];
  misses: Miss[];
  ranks: Record<string, number>;
  /** Made for the shorter game, see `Game.early`. */
  early?: boolean;
}

const DAY = 86400000;
const NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayNumber = (d: string) => Date.parse(d + "T00:00:00Z") / DAY;
export const weekday = (d: string) => NAMES[new Date(d + "T00:00:00Z").getUTCDay()];
export const addDays = (d: string, n: number) =>
  new Date((dayNumber(d) + n) * DAY).toISOString().slice(0, 10);
export const targetOf = (g: Game, l: Link) => l.target ?? g.maxRank;
export const deadlineOf = (g: Game, l: Link) => l.deadline ?? g.end;

/** Is this slot covered by a list like ["2016-05-11..2016-05-13", "2016-05-16 day"]? */
export function inRanges(d: string, s: Slot, ranges: string[] = []): boolean {
  return ranges.some(r => {
    const [span, half] = r.split(" "),
      [a, b] = span.split("..");
    return d >= a && d <= (b ?? a) && (!half || half === s);
  });
}
/** A slot you can really use: not taken by the story and not blocked by the player. */
export const isFree = (g: Game, d: string, s: Slot, blocked: string[]) =>
  !inRanges(d, s, g.closed) && !inRanges(d, s, g.home) && !inRanges(d, s, blocked);

const shorter = new WeakMap<Game, Game>();
/** The game a plan was made for: the whole one, or the one that stops early. */
export function gameOf(g: Game, p?: Plan | null): Game {
  if (!p?.early || !g.early) return g;
  const { end, links } = g.early;
  let short = shorter.get(g);
  if (!short)
    shorter.set(
      g,
      (short = {
        ...g,
        end,
        early: undefined,
        links: g.links.map(l => ({ ...l, ...links[l.id] })),
      }),
    );
  return short;
}
const season = (l: Link, d: string) => l.when?.find(w => d >= w.from && d <= w.to);

/** Can this person be seen in this slot, going by what sources agree on? */
export function openOn(g: Game, l: Link, d: string, s: Slot): boolean {
  if (d < l.start || d > deadlineOf(g, l) || (l.slot !== "any" && l.slot !== s)) return false;
  if (inRanges(d, s, l.closed) || (l.rain === "no" && inRanges(d, s, g.rain))) return false;
  if (l.school && (weekday(d) === "Sun" || g.holidays?.includes(d) || inRanges(d, s, g.noSchool)))
    return false;
  const w = season(l, d),
    days = w?.days ?? l.days;
  if (w?.dates) return w.dates.split(" ").includes(d.slice(5));
  return days === "all" || days.split(" ").includes(weekday(d));
}
/** Optimistic version of `openOn`: also counts disputed days. Used only to prove something impossible. */
export function mightBeOpen(g: Game, l: Link, d: string, s: Slot): boolean {
  if (openOn(g, l, d, s)) return true;
  const maybe = season(l, d)?.maybe ?? l.maybe;
  if (!maybe || d < l.start || d > deadlineOf(g, l)) return false;
  const also = maybe.split(" ");
  if (also.includes("Rain") && inRanges(d, s, g.rain)) return true;
  return (
    (l.slot === "any" || l.slot === s) &&
    (maybe === "all" ||
      also.includes(weekday(d)) ||
      (also.includes("Hol") && !!g.holidays?.includes(d)))
  );
}
/** Hangouts needed to go from `rank` to `rank + 1`. */
export const visitsFor = (rank: number, pace: number) =>
  pace > 0 && rank > 0 && rank % pace === 0 ? 2 : 1;

/** Seeded PRNG, so the same save always gives the same plan. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** People missing from a plan. Favourites weigh more than everyone else together. */
const missed = (save: Save, p: Plan) =>
  p.misses.reduce((a, m) => a + (save.favs?.includes(m.id) ? 100 : 1), 0);

/** Plans the whole game when it stays open to the end, and the shorter one when it doesn't. */
export function plan(g: Game, save: Save): Plan {
  const e = g.early;
  if (!e || save.date >= e.open || (save.ranks[e.id] ?? 0) >= e.rank) return planFor(g, save);
  const short = (): Plan => ({ ...planFor(gameOf(g, { early: true } as Plan), save), early: true });
  if (
    save.date >
    deadlineOf(
      g,
      g.links.find(l => l.id === e.id)!,
    )
  )
    return short();
  const whole = planFor(g, save);
  if (whole.ranks[e.id] >= e.rank) return whole;
  if (whole.misses.find(m => m.id === e.id)?.certain) return short();
  // They were given up on. See if putting them first is worth it for the extra weeks.
  const first = planFor(g, { ...save, favs: [...(save.favs ?? []), e.id] }),
    other = short();
  return first.ranks[e.id] >= e.rank && missed(save, first) <= missed(save, other) ? first : other;
}

/**
 * How the plan is made:
 * 1. Greedy pass over every free slot in order. Each goes to whoever has the least slack left.
 * 2. Randomised restarts, keeping the best run, because the greedy pass can get stuck in a local optimum.
 * 3. If not everyone fits, give up on one person, plan again, and repeat until the rest all finish.
 * 4. Try to bring back each person we gave up on, in case there is room after all.
 */
function planFor(g: Game, save: Save): Plan {
  const L = g.links,
    n = L.length;
  const slots: { d: string; s: Slot; day: number }[] = [];
  /** Per person: possible slots under the generous rules, used for "can't be done". */
  const maybeDays = L.map(() => [] as string[]);
  for (let d = save.date; d <= g.end; d = addDays(d, 1))
    for (const s of ["day", "night"] as const) {
      if (
        (d === save.date && save.slot === "night" && s === "day") ||
        inRanges(d, s, g.closed) ||
        inRanges(d, s, save.blocked)
      )
        continue;
      L.forEach((l, i) => {
        if (maybeDays[i].at(-1) !== d && save.last?.[l.id] !== d && mightBeOpen(g, l, d, s))
          maybeDays[i].push(d);
      });
      if (!inRanges(d, s, g.home)) slots.push({ d, s, day: dayNumber(d) });
    }
  const N = slots.length,
    index = new Map(L.map((l, i) => [l.id, i]));
  const target = L.map(l => targetOf(g, l)),
    gap = L.map(l => l.gap ?? 1),
    favs = new Set(save.favs ?? []);
  const open = L.map(l => slots.map(x => openOn(g, l, x.d, x.s)));
  // left[i][k]: how many more times person i can be seen from slot k on
  const left = L.map((_, i) => {
    const a = new Int16Array(N + 1);
    for (let k = N - 1; k >= 0; k--) {
      a[k] = a[k + 1];
      if (open[i][k]) {
        let j = k + 1;
        while (j < N && slots[j].day < slots[k].day + gap[i]) j++;
        a[k] = Math.max(a[k], 1 + a[j]);
      }
    }
    return a;
  });
  const slotFrom = (d: string) => {
    const k = slots.findIndex(x => x.d >= d);
    return k < 0 ? N : k;
  };
  const dated = L.map(l =>
    l.gates.filter(q => q.from).map(q => ({ rank: q.rank, k: slotFrom(q.from!) })),
  );
  const lastCall = L.map(l =>
    l.gates.filter(q => q.by).map(q => ({ rank: q.rank, k: slotFrom(addDays(q.by!, 1)) })),
  );
  // upTo[r]: hangouts to go from rank 0 to rank r
  const upTo = [0];
  for (let r = 0; r < g.maxRank; r++) upTo.push(upTo[r] + visitsFor(r, save.pace));
  const startsAt = (i: number, d: string) =>
    Math.max(save.ranks[L[i].id] ?? 0, L[i].freeFirst && d >= L[i].start ? 1 : 0);

  /**
   * One walk through the calendar, aiming for goal[i] with each person. Spare slots go to anyone else.
   * `studyLate` pushes studying towards the evening, when fewer people are around.
   */
  const run = (goal: number[], noise: number, rand: () => number, studyLate = 0) => {
    const rank = L.map((_, i) => startsAt(i, save.date)),
      prog = L.map(l => save.prog?.[l.id] ?? 0);
    const last = L.map(l => {
      const d = save.last?.[l.id];
      return d ? dayNumber(d) : -1e9;
    });
    const stat: Record<string, number> = {},
      sp: Record<string, number> = {},
      statSlack: Record<string, number> = {};
    for (const s of g.stats) {
      stat[s] = save.stats[s] ?? 1;
      sp[s] = Math.min(save.sp?.[s] ?? 0, save.statSessions - 1);
    }
    const steps: Step[] = [];
    let debt = 0;
    const slack = new Float64Array(n),
      eff = new Float64Array(n),
      ready = new Uint8Array(n);
    for (let k = 0; k < N; k++) {
      const { d, s, day } = slots[k];
      for (let i = 0; i < n; i++) {
        if (L[i].freeFirst && rank[i] === 0 && d >= L[i].start) rank[i] = 1;
        slack[i] = Infinity;
        if (rank[i] < goal[i]) {
          slack[i] = left[i][k] - (upTo[goal[i]] - upTo[rank[i]] - prog[i]);
          for (const q of dated[i])
            if (q.k > k && q.rank > rank[i] && q.rank <= goal[i])
              slack[i] = Math.min(slack[i], left[i][q.k] - (upTo[goal[i]] - upTo[q.rank - 1]));
          for (const q of lastCall[i])
            if (q.rank > rank[i] && q.rank <= goal[i])
              slack[i] = Math.min(
                slack[i],
                left[i][k] - left[i][Math.max(q.k, k)] - (upTo[q.rank] - upTo[rank[i]] - prog[i]),
              );
        }
        eff[i] = slack[i];
        ready[i] = 0;
      }
      for (const st of g.stats) statSlack[st] = Infinity;
      for (let i = 0; i < n; i++) {
        if (rank[i] >= target[i]) continue;
        const wanted = rank[i] < goal[i] && slack[i] >= -goal[i];
        let ok = true;
        for (const q of L[i].gates) {
          if (q.rank <= rank[i]) continue;
          if (q.by && d > q.by) ok = false;
          const now = q.rank === rank[i] + 1,
            matters = wanted && q.rank <= goal[i];
          if (q.stat && stat[q.stat] < q.level!) {
            if (now) ok = false;
            if (matters) {
              const need = (q.level! - stat[q.stat]) * save.statSessions - sp[q.stat];
              statSlack[q.stat] = Math.min(
                statSlack[q.stat],
                slack[i] + upTo[q.rank - 1] - upTo[rank[i]] - need,
              );
            }
          }
          if (
            now &&
            ((q.from && d < q.from) || (q.slot && s !== q.slot) || inRanges(d, s, q.closed))
          )
            ok = false;
          if (q.link) {
            const j = index.get(q.link)!;
            if (rank[j] < q.min!) {
              if (now) ok = false;
              if (matters) eff[j] = Math.min(eff[j], slack[i] - (q.min! - rank[j]));
            }
          }
        }
        if (ok && open[i][k] && day >= last[i] + gap[i]) ready[i] = 1;
      }
      let best = Infinity,
        pick = -1,
        pickStat = "";
      for (let i = 0; i < n; i++)
        if (ready[i]) {
          // people we gave up on only get slots nobody else wants
          const v =
            (rank[i] >= goal[i] ? 9000 - rank[i] : slack[i] < 0 ? 400 - rank[i] : eff[i]) +
            noise * rand();
          if (v < best) {
            best = v;
            pick = i;
          }
        }
      for (const st of g.stats)
        if (statSlack[st] < Infinity) {
          const v =
            (statSlack[st] < -20 ? 300 : statSlack[st]) +
            (s === "day" ? studyLate : 0) +
            noise * rand();
          if (v < best) {
            best = v;
            pick = -1;
            pickStat = st;
          }
        }
      const dungeon = !g.dungeonSlot || g.dungeonSlot === s;
      if (dungeon) debt += save.reserve / 100;
      if (dungeon && debt >= 1 && (best > 12 || debt >= 5)) {
        debt--;
        steps.push({ date: d, slot: s, kind: "buffer" });
        continue;
      }
      if (pick >= 0) {
        last[pick] = day;
        prog[pick]++;
        const up = prog[pick] >= visitsFor(rank[pick], save.pace);
        steps.push({ date: d, slot: s, kind: "link", id: L[pick].id, rank: rank[pick] + 1, up });
        if (up) {
          rank[pick]++;
          prog[pick] = 0;
        }
      } else if (pickStat) {
        sp[pickStat]++;
        const up = sp[pickStat] >= save.statSessions;
        steps.push({
          date: d,
          slot: s,
          kind: "stat",
          stat: pickStat,
          level: stat[pickStat] + 1,
          up,
        });
        if (up) {
          stat[pickStat]++;
          sp[pickStat] = 0;
        }
      } else steps.push({ date: d, slot: s, kind: "free" });
    }
    return { steps, rank, stat };
  };
  type Run = ReturnType<typeof run>;

  /**
   * Truly impossible: even if every hangout ranks up, there are fewer possible days than ranks left.
   * Checked from today and again from each date that a rank has to wait for.
   */
  const impossible = L.map((_, i) => {
    const from = startsAt(i, save.date) || (L[i].freeFirst ? 1 : 0);
    let worst: { need: number; have: number } | null = null;
    const look = (need: number, have: number) => {
      if (have < need && (!worst || need - have > worst.need - worst.have)) worst = { need, have };
    };
    look(target[i] - from, maybeDays[i].length);
    for (const q of L[i].gates)
      if (q.from && q.rank > from && q.rank <= target[i])
        look(target[i] - q.rank + 1, maybeDays[i].filter(d => d >= q.from!).length);
    for (const q of L[i].gates)
      if (q.by && q.rank > from && q.rank <= target[i])
        look(q.rank - from, maybeDays[i].filter(d => d <= q.by!).length);
    return worst as { need: number; have: number } | null;
  });

  /** What to aim for with each person. Someone we gave up on may still be needed to unlock someone else. */
  const goals = (active: Set<number>) => {
    const goal = L.map((_, i) => (active.has(i) ? target[i] : 0));
    for (let again = true; again;) {
      again = false;
      L.forEach((l, i) => {
        for (const q of l.gates)
          if (q.link && q.rank <= goal[i]) {
            const j = index.get(q.link)!;
            if (goal[j] < q.min!) {
              goal[j] = q.min!;
              again = true;
            }
          }
      });
    }
    return goal;
  };
  const cost = (r: Run) => {
    let c = 0;
    for (let i = 0; i < n; i++)
      if (r.rank[i] < target[i]) c += (favs.has(L[i].id) ? 100000 : 1000) + target[i] - r.rank[i];
    return c;
  };
  const rand = rng(7);
  let best: Run | null = null;
  /** Up to `tries` runs for one group. Stops as soon as the whole group finishes. */
  const attempt = (active: Set<number>, tries: number) => {
    const goal = goals(active);
    let done = false,
      short = Infinity;
    for (let t = 0; t < tries && !done; t++) {
      const r = run(goal, t < 3 ? 0 : 1 + (t % 12) * 2, rand, [0, 10, 40][t % 3]);
      let miss = 0;
      for (const i of active) if (r.rank[i] < target[i]) miss += 20 + target[i] - r.rank[i];
      short = Math.min(short, miss);
      done = miss === 0;
      if (!best || cost(r) < cost(best)) best = r;
    }
    return { done, short };
  };
  /** Rough price of keeping someone: their hangouts, plus study that nobody else in the group needs. */
  const price = (i: number, active: Set<number>) => {
    let p = upTo[target[i]] - upTo[Math.min(target[i], startsAt(i, save.date))];
    for (const st of g.stats) {
      const most = (skip: number) => {
        let m = save.stats[st] ?? 1;
        for (const j of active)
          if (j !== skip) for (const q of L[j].gates) if (q.stat === st) m = Math.max(m, q.level!);
        return m;
      };
      p += (most(-1) - most(i)) * save.statSessions;
    }
    return p;
  };

  const todo = L.map((_, i) => i).filter(i => startsAt(i, save.date) < target[i]);
  const active = new Set(todo.filter(i => !impossible[i]));
  const dropped: number[] = [];
  let state = attempt(active, 60);
  while (!state.done && active.size) {
    const pool = [...active].filter(i => !favs.has(L[i].id));
    const canDrop = (pool.length ? pool : [...active])
      .sort((a, b) => price(b, active) - price(a, active))
      .slice(0, 8);
    let out = canDrop[0],
      low = Infinity;
    for (const i of canDrop) {
      const rest = new Set(active);
      rest.delete(i);
      const r = attempt(rest, 3);
      if (r.short < low) {
        low = r.short;
        out = i;
      }
      if (r.done) break;
    }
    active.delete(out);
    dropped.push(out);
    state = attempt(active, 12);
  }
  dropped.sort(
    (a, b) =>
      Number(favs.has(L[b].id)) - Number(favs.has(L[a].id)) || price(a, active) - price(b, active),
  );
  for (const i of dropped) {
    active.add(i);
    if (!attempt(active, 25).done) active.delete(i);
  }
  return finish(g, save, best ?? run(goals(active), 0, rand), impossible);
}

function finish(
  g: Game,
  save: Save,
  r: { steps: Step[]; rank: number[]; stat: Record<string, number> },
  impossible: ({ need: number; have: number } | null)[],
): Plan {
  const misses: Miss[] = [];
  g.links.forEach((l, i) => {
    const t = targetOf(g, l),
      no = impossible[i];
    if (r.rank[i] >= t) return;
    const gate = l.gates.find(q => q.rank === r.rank[i] + 1 && q.stat && r.stat[q.stat] < q.level!);
    misses.push({
      id: l.id,
      reached: r.rank[i],
      target: t,
      certain: !!no,
      why: no
        ? `needs at least ${no.need} more ${no.need === 1 ? "hangout" : "hangouts"}, and only ${no.have} possible ${no.have === 1 ? "day is" : "days are"} left`
        : gate
          ? `I couldn't fit them in, with ${gate.stat} ${gate.level} still to reach`
          : "I couldn't fit them in with everyone else",
    });
  });
  return {
    ok: !misses.length,
    steps: r.steps,
    misses,
    ranks: Object.fromEntries(g.links.map((l, i) => [l.id, r.rank[i]])),
  };
}

/**
 * Move on one slot. If the player followed the plan, the rest of the old plan still works,
 * so we only switch to a new plan when it is at least as good. The verdict never drops for doing as told.
 */
export function advance(
  g: Game,
  save: Save,
  p: Plan,
  followed: boolean,
): { save: Save; plan: Plan } {
  const [x, next] = p.steps,
    s: Save = {
      ...save,
      ranks: { ...save.ranks },
      stats: { ...save.stats },
      prog: { ...save.prog },
      sp: { ...save.sp },
      last: { ...save.last },
    };
  if (!x || !next) return { save, plan: p };
  for (const l of g.links)
    if (l.freeFirst && !s.ranks[l.id] && x.date >= l.start) s.ranks[l.id] = 1;
  if (followed && x.kind === "link") {
    s.last![x.id] = x.date;
    if (x.up) {
      s.ranks[x.id] = x.rank;
      s.prog![x.id] = 0;
    } else s.prog![x.id] = (s.prog![x.id] ?? 0) + 1;
  }
  if (followed && x.kind === "stat") {
    if (x.up) {
      s.stats[x.stat] = x.level;
      s.sp![x.stat] = 0;
    } else s.sp![x.stat] = (s.sp![x.stat] ?? 0) + 1;
  }
  s.date = next.date;
  s.slot = next.slot;
  const fresh = plan(g, s);
  if (!followed) return { save: s, plan: fresh };
  // Losing the extra weeks is worse too, even if as many people get finished.
  const bad = (x: Plan) => missed(s, x) + (x.early ? 0.5 : 0);
  if (bad(fresh) <= bad(p)) return { save: s, plan: fresh };
  const certain = new Map(fresh.misses.map(m => [m.id, m]));
  return {
    save: s,
    plan: {
      ...p,
      steps: p.steps.slice(1),
      misses: p.misses.map(m =>
        certain.get(m.id)?.certain ? { ...certain.get(m.id)!, reached: m.reached } : m,
      ),
    },
  };
}

export type Answers = Record<string, { source?: string; ranks: Record<number, string[]> }>;
export function parseAnswers(text: string): Answers {
  const out: Answers = {};
  let cur = "",
    src = "";
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    let m;
    if (!line || line.startsWith(";")) continue;
    if (line.startsWith("# ")) out[(cur = line.slice(2))] = { source: src || undefined, ranks: {} };
    else if (line.startsWith("source: ")) out[cur].source = src = line.slice(8);
    else if ((m = /^R(\d+): (.+)$/.exec(line)))
      out[cur].ranks[+m[1]] = m[2].split("|").map(x => x.trim());
    else throw new Error("Can't read answer line: " + line);
  }
  return out;
}

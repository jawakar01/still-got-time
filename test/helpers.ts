import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import {
  plan,
  gameOf,
  openOn,
  isFree,
  inRanges,
  visitsFor,
  targetOf,
  type Game,
  type Save,
  type Plan,
} from "../src/planner.ts";

export const load = (id: string): Game => JSON.parse(readFileSync(`data/${id}.json`, "utf8"));
export const fresh = (g: Game, over: Partial<Save> = {}): Save => ({
  date: g.start,
  slot: "day",
  stats: Object.fromEntries(g.stats.map(s => [s, 1])),
  ranks: {},
  pace: g.perfectPace,
  statSessions: g.statSessions,
  reserve: g.reserve,
  blocked: [],
  ...over,
});
/** Node can't import the JSON modules these files use without import attributes, so esbuild bundles them first. */
export async function loadApp() {
  const files = ["saves", "share", "state"].map(f => `export * from "./src/${f}.ts";`);
  const { outputFiles } = await build({
    stdin: { contents: files.join("\n"), resolveDir: process.cwd(), loader: "ts" },
    bundle: true,
    write: false,
    format: "esm",
    charset: "utf8",
  });
  const url = "data:text/javascript;charset=utf-8," + encodeURIComponent(outputFiles[0].text);
  return (await import(url)) as typeof import("../src/saves.ts") &
    typeof import("../src/share.ts") &
    typeof import("../src/state.ts");
}
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000;

/** Replays a plan from scratch and checks every rule, without trusting the planner's own bookkeeping. */
export function replay(whole: Game, s: Save, p: Plan = plan(whole, s)): Plan {
  const g = gameOf(whole, p);
  const stats = { ...s.stats },
    ranks: Record<string, number> = { ...s.ranks };
  const prog: Record<string, number> = { ...s.prog },
    sp: Record<string, number> = { ...s.sp },
    last: Record<string, string> = { ...s.last },
    seen = new Set<string>();
  const freebies = (d: string) => {
    for (const l of g.links) if (l.freeFirst && !ranks[l.id] && d >= l.start) ranks[l.id] = 1;
  };
  let before = "";
  freebies(s.date);
  for (const x of p.steps) {
    const key = x.date + (x.slot === "day" ? "a" : "b");
    assert(key > before, "slots out of order or used twice");
    before = key;
    seen.add(key);
    assert(
      x.date > s.date || (x.date === s.date && !(s.slot === "night" && x.slot === "day")),
      "planned something in the past",
    );
    assert(
      isFree(g, x.date, x.slot, s.blocked),
      `used a slot that isn't free: ${x.date} ${x.slot}`,
    );
    freebies(x.date);
    if (x.kind === "stat") {
      sp[x.stat] = (sp[x.stat] ?? 0) + 1;
      assert(stats[x.stat] < g.statMax, "studied past the maximum");
      if (sp[x.stat] === s.statSessions) {
        stats[x.stat]++;
        sp[x.stat] = 0;
      }
    }
    if (x.kind !== "link") continue;
    const l = g.links.find(y => y.id === x.id)!,
      r = ranks[l.id] ?? 0;
    assert(r < targetOf(g, l), `${l.id} is already done`);
    assert(openOn(g, l, x.date, x.slot), `${l.id} not around on ${x.date}`);
    if (last[l.id]) assert(days(last[l.id], x.date) >= (l.gap ?? 1), `${l.id} seen again too soon`);
    last[l.id] = x.date;
    for (const gt of l.gates)
      if (gt.by && gt.rank > r)
        assert(x.date <= gt.by, `${l.id} seen after missing rank ${gt.rank}`);
    for (const gt of l.gates)
      if (gt.rank === r + 1) {
        if (gt.stat) assert(stats[gt.stat] >= gt.level!, `${l.id} stat gate`);
        if (gt.from) assert(x.date >= gt.from, `${l.id} date gate`);
        if (gt.by) assert(x.date <= gt.by, `${l.id} rank too late`);
        if (gt.slot) assert.equal(x.slot, gt.slot, `${l.id} half of the day`);
        assert(!inRanges(x.date, x.slot, gt.closed), `${l.id} rank closed`);
        if (gt.link) assert((ranks[gt.link] ?? 0) >= gt.min!, `${l.id} link gate`);
      }
    prog[l.id] = (prog[l.id] ?? 0) + 1;
    if (prog[l.id] === visitsFor(r, s.pace)) {
      ranks[l.id] = r + 1;
      prog[l.id] = 0;
    }
  }
  for (const l of g.links) assert.equal(ranks[l.id] ?? 0, p.ranks[l.id], l.id);
  assert.equal(
    p.ok,
    g.links.every(l => p.ranks[l.id] >= targetOf(g, l)),
  );
  assert.deepEqual(
    p.misses.map(m => m.id),
    g.links.filter(l => p.ranks[l.id] < targetOf(g, l)).map(l => l.id),
  );
  return p;
}
export const finished = (g: Game, p: Plan) => g.links.length - p.misses.length;

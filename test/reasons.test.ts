import { test } from "node:test";
import assert from "node:assert/strict";
import { plan, deadlineOf, targetOf } from "../src/planner.ts";
import { reason, finishes } from "../src/reasons.ts";
import { load, fresh } from "./helpers.ts";

for (const [id, date] of [["p5r", "2016-07-10"], ["p3r", "2009-07-30"], ["metaphor", "2024-07-25"]]) test(`${id}: every reason given is true all the way through a plan`, () => {
  const g = load(id), s = fresh(g, { date }), p = plan(g, s), said = { stat: 0, link: 0 };
  const find = (who: string) => g.links.find(l => l.id === who)!;
  p.steps.forEach((x, k) => {
    const r = reason(g, s, { ...p, steps: p.steps.slice(k) }), rest = p.steps.slice(k + 1);
    if (r) said[r.kind]++;
    if (r?.kind === "stat" && x.kind === "stat") {
      assert(r.level > s.stats[x.stat]); assert(r.who.length); assert(r.by >= x.date);
      assert.equal(r.more, (r.level - s.stats[x.stat]) * s.statSessions - (s.sp?.[x.stat] ?? 0) - 1, "sessions left to that level");
      for (const w of r.who) { assert(find(w.id).gates.some(q => q.rank === w.rank && q.stat === x.stat && q.level === r.level)); assert(rest.some(y => y.kind === "link" && y.id === w.id && y.rank === w.rank && y.date >= r.by)); }
    }
    if (r?.kind === "link" && x.kind === "link") {
      assert(r.days >= r.more, `${x.id} on ${x.date}: ${r.more} hangouts but only ${r.days} days`);
      if (!r.short && !r.more) assert(x.up && x.rank === targetOf(g, find(x.id)), "the last hangout finishes them");
      for (const o of r.opens) assert(find(o.id).gates.some(q => q.rank === o.rank && q.link === x.id && q.min === o.at));
    }
    if (x.kind === "stat") { (s.sp ??= {})[x.stat] = x.up ? 0 : (s.sp[x.stat] ?? 0) + 1; if (x.up) s.stats[x.stat] = x.level; }
  });
  assert(said.stat > 5 && said.link > 20);
  const ends = finishes(g, p); assert.equal(ends.length, g.links.length - p.misses.length);
  for (const e of ends) { assert(e.date <= deadlineOf(g, find(e.id))); assert(!p.misses.some(m => m.id === e.id)); }
});

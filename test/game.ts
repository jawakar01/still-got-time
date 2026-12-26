import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  plan,
  advance,
  gameOf,
  mightBeOpen,
  inRanges,
  addDays,
  parseAnswers,
  targetOf,
  isFree,
  type Game,
  type Link,
  type Save,
} from "../src/planner.ts";
import { load, fresh, replay, finished } from "./helpers.ts";

/** `least` is a regression floor: how many people an empty save must still finish from each date. */
export function gameTests(id: string, least: Record<string, number>) {
  const g = load(id);
  /** Every day someone could possibly be seen between two dates. */
  const daysTo = (g: Game, l: Link, a: string, b: string) => {
    let n = 0;
    for (let d = a; d <= b; d = addDays(d, 1))
      if (
        (["day", "night"] as const).some(h => !inRanges(d, h, g.closed) && mightBeOpen(g, l, d, h))
      )
        n++;
    return n;
  };
  test(`${id}: data is sane`, () => {
    const ids = new Set(g.links.map(l => l.id));
    assert.equal(ids.size, g.links.length);
    const range = /^\d{4}-\d\d-\d\d(\.\.\d{4}-\d\d-\d\d)?( day| night)?$/;
    for (const list of [
      g.closed,
      g.home,
      g.rain,
      g.holidays,
      g.noSchool,
      ...g.links.map(l => l.closed),
    ])
      for (const r of list ?? []) assert.match(r, range);
    for (const l of g.links) {
      assert(l.start >= g.start && l.start <= g.end, l.id);
      for (const w of l.when ?? [])
        if (w.dates) for (const d of w.dates.split(" ")) assert.match(d, /^\d\d-\d\d$/, l.id);
      for (const w of [l.days, l.maybe, ...(l.when ?? []).flatMap(x => [x.days, x.maybe])])
        if (w && w !== "all")
          for (const d of w.split(" "))
            assert.match(d, /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun|Hol|Rain)$/, l.id);
      for (const gt of l.gates) {
        assert(gt.rank >= 1 && gt.rank <= g.maxRank);
        if (gt.stat) assert(g.stats.includes(gt.stat) && gt.level! <= g.statMax);
        if (gt.link) assert(ids.has(gt.link));
      }
    }
    for (const a of g.auto) {
      assert(!ids.has(a.id));
      const when = Object.values(a.ranks).filter(w => /^\d/.test(w));
      assert(when.length || a.note, a.id);
      for (const k of Object.keys(a.ranks)) assert(+k >= 1 && +k <= g.maxRank);
      when.forEach((w, i) => {
        assert.match(w, /^\d{4}-\d\d-\d\d$/);
        assert(!i || w >= when[i - 1], `${a.id} goes backwards on ${w}`);
      });
    }
    for (const [who, a] of Object.entries(
      parseAnswers(readFileSync(`data/${id}.answers.txt`, "utf8")),
    )) {
      assert(ids.has(who) || g.auto.some(b => b.id === who), `answers for unknown ${who}`);
      for (const r of Object.keys(a.ranks)) assert(+r >= 1 && +r <= g.maxRank);
    }
  });
  test(`${id}: a fresh start can max everyone, as 100% guides do`, () =>
    assert(replay(g, fresh(g)).ok));
  for (const [date, n] of Object.entries(least))
    test(`${id}: nothing done by ${date} still finishes ${n} or more`, () => {
      const p = replay(g, fresh(g, { date }));
      assert(finished(g, p) >= n, `only ${finished(g, p)}`);
    });
  test(`${id}: "can't be done" is only said when it is true`, () => {
    const whole = g;
    for (const date of Object.keys(least)) {
      const s = fresh(whole, { date }),
        p = plan(whole, s),
        g = gameOf(whole, p);
      for (const m of p.misses) {
        const l = g.links.find(x => x.id === m.id)!,
          from = l.freeFirst ? 1 : 0;
        let short = false;
        // count every day they could possibly be seen, from today and from each dated rank
        for (const [rank, start] of [
          [from + 1, date],
          ...l.gates
            .filter(q => q.from && q.rank > from && q.rank <= targetOf(g, l))
            .map(q => [q.rank, q.from!]),
        ] as [number, string][]) {
          const n = daysTo(g, l, start > date ? start : date, g.end);
          if (n < targetOf(g, l) - rank + 1) short = true;
        }
        for (const q of l.gates)
          if (q.by && q.rank <= targetOf(g, l) && daysTo(g, l, date, q.by) < q.rank - from)
            short = true;
        assert.equal(m.certain, short, `${m.id} on ${date}`);
        assert.equal(/couldn't fit/.test(m.why), !short);
      }
    }
  });
  test(`${id}: favourites are not given up on`, () => {
    const date = Object.keys(least)[1],
      s = fresh(g, { date }),
      lost = plan(g, s).misses.filter(m => !m.certain);
    let kept = 0;
    for (const m of lost.slice(0, 3))
      if (!replay(g, { ...s, favs: [m.id] }).misses.some(x => x.id === m.id)) kept++;
    assert(kept >= 1, "marking a favourite changed nothing");
  });
  test(`${id}: following the plan never makes the verdict worse`, () => {
    let s: Save = fresh(g, { date: Object.keys(least)[1] }),
      p = plan(g, s),
      n = finished(g, p);
    for (let i = 0; i < 25 && p.steps.length > 1; i++) {
      ({ save: s, plan: p } = advance(g, s, p, true));
      replay(g, s, p);
      assert(finished(g, p) >= n, `dropped from ${n} to ${finished(g, p)} on ${s.date}`);
      n = finished(g, p);
    }
  });
  test(`${id}: the last day and blocked days work`, () => {
    replay(g, fresh(g, { date: g.end, slot: "night" }));
    const mid = Object.keys(least)[0],
      blocked = [`${mid}..${addDays(mid, 9)}`],
      p = replay(g, fresh(g, { date: mid, blocked }));
    assert(p.steps[0].date > addDays(mid, 9));
    assert(isFree(g, p.steps[0].date, p.steps[0].slot, blocked));
  });
}

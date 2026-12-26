import { test } from "node:test";
import assert from "node:assert/strict";
import { plan, advance, gameOf, mightBeOpen, openOn, weekday } from "../src/planner.ts";
import { gameTests } from "./game.ts";
import { load, fresh, replay } from "./helpers.ts";
gameTests("p5r", { "2016-06-02": 18, "2016-07-10": 15, "2016-09-24": 10, "2016-11-01": 6 });
const g = load("p5r"),
  who = (id: string) => g.links.find(l => l.id === id)!;
test("in-game weekdays line up", () => assert.equal(weekday("2016-06-01"), "Wed"));
test("too late is reported as certain", () => {
  const p = plan(g, fresh(g, { date: "2016-11-10" }));
  assert.equal(p.ok, false);
  assert(p.misses.find(m => m.id === "maruki")!.certain);
});
test("rain, school holidays and seasons change who is around", () => {
  assert(!openOn(g, who("chihaya"), "2016-08-27", "night"), "Chihaya stays in when it rains");
  assert(openOn(g, who("chihaya"), "2016-08-28", "night"));
  assert(!openOn(g, who("maruki"), "2016-08-02", "day"), "no counselling in the summer break");
  assert(openOn(g, who("akechi"), "2016-07-19", "night"), "Akechi moves to Tuesdays in the summer");
  assert(!openOn(g, who("akechi"), "2016-09-20", "night"));
});
const done = (over: Record<string, number> = {}) => ({
  ...Object.fromEntries(
    g.links.map(l => [l.id, l.id === "akechi" ? 8 : l.id === "maruki" ? 9 : 10]),
  ),
  kasumi: 5,
  ...over,
});
const top = Object.fromEntries(g.stats.map(s => [s, 5]));
test("January is planned when the councillor is far enough, and only then", () => {
  const go = (date: string, ranks: Record<string, number>) =>
    replay(g, fresh(g, { date, stats: top, ranks }));
  const yes = go("2016-12-01", done());
  assert(yes.ok && !yes.early);
  assert.equal(yes.ranks.kasumi, 10);
  assert.equal(yes.steps.at(-1)!.date, "2017-02-01");
  const no = go("2016-12-01", done({ maruki: 8 }));
  assert(no.early);
  assert(no.steps.at(-1)!.date <= "2016-12-22");
  assert.deepEqual(
    no.misses.map(m => m.id),
    ["maruki"],
  );
  assert.equal(gameOf(g, no).end, "2016-12-22");
  assert(!go("2017-01-20", done({ maruki: 0 })).early, "being there in January proves it opened");
  assert(go("2016-12-27", done({ maruki: 8 })).early);
  assert.equal(go("2016-12-27", done({ maruki: 8 })).steps.length, 0);
});
test("nothing is planned between 23 December and 12 January", () => {
  const p = replay(g, fresh(g, { date: "2016-07-10" }));
  assert(!p.early);
  assert(p.steps.some(x => x.date > "2017-01-12"));
  assert(!p.steps.some(x => x.date > "2016-12-22" && x.date < "2017-01-13"));
});
test("Kasumi needs rank 5 in time to go further, and rank 6 waits for January", () => {
  const at = (date: string, rank: number) =>
    replay(g, fresh(g, { date, stats: top, ranks: done({ kasumi: rank }) }));
  assert(at("2016-12-01", 3).ok);
  const late = at("2017-01-13", 4);
  assert(late.misses.find(m => m.id === "kasumi")!.certain);
  assert(!late.steps.some(x => x.kind === "link"));
  assert(at("2017-01-13", 5).ok);
  assert(!at("2016-12-14", 1).ok);
});
test("in January people are planned only on days a guide lists, and Kawakami is back", () => {
  assert(openOn(g, who("ryuji"), "2017-01-14", "day"));
  assert(!openOn(g, who("ryuji"), "2017-01-15", "day"));
  assert(mightBeOpen(g, who("ryuji"), "2017-01-15", "day"));
  for (const l of g.links)
    assert.equal(
      openOn(g, l, "2017-02-01", l.slot === "night" ? "night" : "day"),
      !["yoshida", "maruki", "akechi"].includes(l.id),
      l.id,
    );
  assert(!openOn(g, who("kawakami"), "2016-12-02", "night"));
  assert(mightBeOpen(g, who("kawakami"), "2016-12-02", "night"));
  assert(openOn(g, who("kawakami"), "2017-01-13", "night"));
});
test("doing as told never loses January", () => {
  let s = fresh(g, {
      date: "2016-10-20",
      ranks: done({ maruki: 6, haru: 0, kasumi: 4, ohya: 5 }),
      stats: top,
    }),
    p = plan(g, s);
  assert(!p.early);
  for (let i = 0; i < 40; i++) {
    ({ save: s, plan: p } = advance(g, s, p, true));
    assert(!p.early, s.date);
  }
});

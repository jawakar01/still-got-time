import { test } from "node:test";
import assert from "node:assert/strict";
import { plan, openOn, weekday } from "../src/planner.ts";
import { gameTests } from "./game.ts";
import { load, fresh } from "./helpers.ts";
gameTests("p5r", { "2016-06-02": 17, "2016-07-10": 14, "2016-09-24": 9, "2016-11-01": 6 });
const g = load("p5r"), who = (id: string) => g.links.find(l => l.id === id)!;
test("in-game weekdays line up", () => assert.equal(weekday("2016-06-01"), "Wed"));
test("too late is reported as certain", () => {
  const p = plan(g, fresh(g, { date: "2016-11-10" })); assert.equal(p.ok, false); assert(p.misses.find(m => m.id === "maruki")!.certain);
});
test("rain, school holidays and seasons change who is around", () => {
  assert(!openOn(g, who("chihaya"), "2016-08-27", "night"), "Chihaya stays in when it rains");
  assert(openOn(g, who("chihaya"), "2016-08-28", "night"));
  assert(!openOn(g, who("maruki"), "2016-08-02", "day"), "no counselling in the summer break");
  assert(openOn(g, who("akechi"), "2016-07-19", "night"), "Akechi moves to Tuesdays in the summer");
  assert(!openOn(g, who("akechi"), "2016-09-20", "night"));
});

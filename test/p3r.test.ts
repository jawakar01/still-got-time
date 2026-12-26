import { test } from "node:test";
import assert from "node:assert/strict";
import { openOn, plan, weekday } from "../src/planner.ts";
import { gameTests } from "./game.ts";
import { load, fresh } from "./helpers.ts";
gameTests("p3r", { "2009-06-18": 16, "2009-07-30": 13, "2009-09-11": 10, "2009-12-04": 4 });
const g = load("p3r");
test("in-game weekdays line up", () => assert.equal(weekday("2009-04-22"), "Wed"));
test("school friends are never planned in the school holidays", () => {
  const school = new Set(g.links.filter(l => l.school).map(l => l.id));
  assert.equal(school.size, 11);
  for (const x of plan(g, fresh(g)).steps)
    if (x.kind === "link" && school.has(x.id))
      assert(!(x.date >= "2009-07-26" && x.date <= "2009-09-01"), `${x.id} ${x.date}`);
  assert(
    openOn(
      g,
      g.links.find(l => l.id === "maya")!,
      "2009-08-09",
      "day",
    ),
    "Maya is online, not at school",
  );
});

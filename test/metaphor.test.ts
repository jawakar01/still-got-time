import { test } from "node:test";
import assert from "node:assert/strict";
import { plan } from "../src/planner.ts";
import { gameTests } from "./game.ts";
import { load, fresh } from "./helpers.ts";
gameTests("metaphor", { "2024-07-04": 9, "2024-07-25": 8, "2024-09-05": 4, "2024-10-18": 0 });
test("months have 30 days", () => {
  for (const x of plan(load("metaphor"), fresh(load("metaphor"))).steps)
    assert.notEqual(x.date.slice(8), "31");
});

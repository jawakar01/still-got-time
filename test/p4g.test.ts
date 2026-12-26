import { test } from "node:test";
import assert from "node:assert/strict";
import { openOn, weekday } from "../src/planner.ts";
import { gameTests } from "./game.ts";
import { load } from "./helpers.ts";
gameTests("p4g", { "2011-06-20": 16, "2011-08-01": 14, "2011-10-12": 7, "2011-12-08": 4 });
const g = load("p4g");
test("in-game weekdays line up", () => assert.equal(weekday("2011-04-18"), "Mon"));

/** Days two full walkthroughs see each person (steamah.com and gamewith.jp). The data has to agree with all of them. */
const VISITS: Record<string, string> = {
  yosuke: "4/20 4/22 4/24 6/20 7/14 8/4 9/4 9/11 10/3 12/17 12/21 1/21",
  chie: "5/4 5/6 5/8 6/5 7/5 7/15 8/2 8/22 9/12 12/17",
  marie: "4/18 5/1 5/28 6/11 7/2 8/3 8/24 9/7 9/23 9/24 10/13 12/8 12/18",
  strength: "4/19 4/21 4/26 5/31 9/13 9/17 9/20 9/27 12/10 1/10 1/12",
  sun: "4/25 4/28 5/12 5/19 6/2 7/26 9/6 9/26 10/4 12/13 12/19 12/20",
  yukiko: "5/24 5/25 5/26 6/1 6/13 7/13 7/18 8/8 1/16",
  eri: "5/20 5/21 5/23 7/29 7/30 11/7 11/12 11/25 12/12 12/16",
  kanji: "6/9 6/19 7/3 7/6 7/7 7/24 10/20 10/23 11/16 11/17 1/15",
  ai: "6/24 9/21 9/28 9/29 10/21 11/9 11/10 12/9 12/14",
  naoki: "6/29 6/30 7/4 7/25 9/5 9/16 11/8 11/15 12/15 12/21 1/19",
  rise: "8/5 8/9 8/13 8/14 8/26 8/28 9/3 9/30 11/13 1/13",
  hisano: "7/31 9/18 9/19 9/25 10/2 10/16 11/6 11/23 11/27 12/11",
  naoto: "10/22 10/24 10/25 10/26 11/1 11/2 11/9 11/14 11/22 11/24 11/26 1/14",
  fox: "5/6 5/18 5/22 6/3 6/14 7/8 7/16 7/27 9/14",
  sayoko: "7/1n 7/6n 7/7n 7/15n 7/29n 8/3n 8/5n 8/10n 9/2n 9/28n 10/26n 10/27n",
  shu: "10/1n 10/4n 10/6n 10/8n 10/11n 10/22n 10/25n 11/1n 11/3n 11/8n 11/10n 11/12n 11/15n 11/17n",
  adachi: "5/13 5/30 6/5n 6/10n 6/11n 6/26 6/28",
  nanako: "5/7n 5/18n 5/20n 6/2n 6/15n 7/27n 7/30n 8/11n 9/1n 9/16n 9/23n 9/24n 9/30n",
  dojima: "5/6n 5/19n 5/28n 5/29n 5/31n 6/27n 8/14n 8/22n 9/4n 9/5n 9/6n 9/13n 9/26n 9/29n",
};
test("everyone is around on the days full walkthroughs see them", () => {
  const wrong: string[] = [];
  for (const l of g.links)
    for (const v of VISITS[l.id].split(" ")) {
      const [, m, d, n] = /^(\d+)\/(\d+)(n?)$/.exec(v)!,
        date = `${+m > 3 ? 2011 : 2012}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
      if (!openOn(g, l, date, n ? "night" : "day")) wrong.push(`${l.id} ${v}`);
    }
  assert.deepEqual(wrong, []);
});

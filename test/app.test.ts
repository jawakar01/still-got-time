import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { parseAnswers } from "../src/planner.ts";

const bundle = async (entry: string, format: "esm" | "iife") => (await build({ entryPoints: [entry], bundle: true, write: false, format, charset: "utf8" })).outputFiles[0].text;
const state = await import("data:text/javascript;charset=utf-8," + encodeURIComponent(await bundle("src/state.ts", "esm"))) as typeof import("../src/state.ts");

test("no answer is inside the app itself, only in files opened by Show answers", async () => {
  const app = (await bundle("src/main.ts", "iife")).toLowerCase(); let checked = 0;
  for (const id of ["p5r", "p3r", "metaphor", "p4g"]) for (const who of Object.values(parseAnswers(readFileSync(`data/${id}.answers.txt`, "utf8")))) for (const list of Object.values(who.ranks)) for (const x of list) {
    const words = x.replace(/^(\+\d+)? ?\?? ?/, "").toLowerCase(); if (words.length < 12) continue;
    checked++; assert(!app.includes(words), `answer text in the app: ${words}`);
  }
  assert(checked > 200);
});
test("damaged progress is dropped without touching the other games", () => {
  const [p5r, p3r] = state.games, good = { ...state.blank(p3r), date: "2009-06-01" };
  const st = state.restore(JSON.stringify({ v: 2, cur: 0, saves: [{ ...state.blank(p5r), date: "<img>" }, good, null], answers: "yes" }));
  assert.equal(st.saves[0], null); assert.equal(st.saves[1]!.date, "2009-06-01"); assert.equal(st.cur, 0); assert.equal(st.answers, false);
  for (const junk of [null, "", "{", "[]", '{"v":9}']) assert.deepEqual(state.restore(junk), state.empty());
});
test("cleared progress is still there after closing the app, but only if it is sound", () => {
  const p5r = state.games[0], s = { ...state.blank(p5r), date: "2016-07-05" }, back = (x: unknown) => state.restore(JSON.stringify({ ...state.empty(), cleared: [x] })).cleared[0];
  assert.deepEqual(back(s), s); assert.equal(back({ ...s, date: "<img>" }), null); assert.deepEqual(state.restore('{"v":2,"saves":[]}').cleared, state.games.map(() => null));
});
test("answers and spoiler names start hidden", () => { assert.equal(state.empty().answers, false); assert.equal(state.empty().names, false); });
test("days left counts today, and skips days Metaphor does not have", () => {
  const [p5r, , m] = state.games; assert.equal(state.daysLeft(p5r, p5r.end), 1); assert.equal(state.daysLeft(p5r, "2016-12-01"), 22); assert.equal(state.daysLeft(m, "2024-08-30") - state.daysLeft(m, "2024-09-01"), 1);
});
test("the day picker only offers real days", () => {
  const m = state.games[2]; assert.equal(state.daysOf(m, "2024-07").length, 30); assert.equal(state.daysOf(m, "2024-06")[0], m.start);
  assert.equal(state.daysOf(state.games[0], "2016-12").at(-1), "2016-12-22");
});

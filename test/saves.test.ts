import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import encodeQR from "qr";
import { decodeQR } from "qr/decode.js";
import { crc32 } from "../vendor/persona-save-lab/p5r/container.js";
import { p5r, p3r, p4g, type P5, type P3, type P4 } from "./save-fixtures.ts";
import { loadApp } from "./helpers.ts";

const app = await loadApp();
const five: P5 = {
  day: 181,
  time: 5,
  level: 43,
  hours: 62,
  stats: [82, 5, 34, 113, 14],
  people: [
    [8, 7],
    [23, 10],
    [1, 6],
    [35, 9],
    [36, 5],
    [27, 3],
  ],
};
const three: P3 = {
  month: 9,
  day: 11,
  week: "Friday",
  time: "AfterSchool",
  level: 38,
  hours: 41,
  stats: [100, 14, 80],
  people: { Fool: 6, Magician: 10, Hanged: 4, Lovers: 2, Priestess: 1 },
  updated: true,
};
const says = (what: RegExp) => (e: Error) => {
  assert(e instanceof app.CantRead, String(e));
  assert.match(e.message, what);
  assert.doesNotMatch(e.message, /github|repo|json|parse|decrypt|offset|payload|checksum/i);
  return true;
};

test("the checksum matches the published test value", () =>
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0x0376e6e7));
test("Persona 5 Royal: date, time, level, stats and ranks come out right", async () => {
  assert.deepEqual(await app.readSave(p5r(five)), {
    game: "p5r",
    date: "2016-09-29",
    slot: "night",
    unsure: false,
    level: 43,
    hours: 62,
    stats: { Knowledge: 3, Charm: 1, Proficiency: 3, Guts: 5, Kindness: 2 },
    ranks: { ryuji: 7, makoto: 10, maruki: 9, kasumi: 5, chihaya: 3 },
  });
});
test("Persona 3 Reload: both file layouts give the same answer", async () => {
  const want = {
    game: "p3r",
    date: "2009-09-11",
    slot: "day",
    unsure: false,
    level: 38,
    hours: 41,
    stats: { Academics: 4, Charm: 1, Courage: 6 },
    ranks: { kenji: 10, maiko: 4, yukari: 2, fuuka: 1 },
  };
  for (const updated of [true, false])
    assert.deepEqual(await app.readSave(p3r({ ...three, updated })), want);
  assert.equal(
    (await app.readSave(p3r({ ...three, month: 1, day: 8, time: "Night" }))).date,
    "2010-01-08",
  );
});
const four: P4 = {
  day: 81,
  phase: 5,
  level: 27,
  stats: [40, 29, 130, 0, 53],
  people: [
    [1, 4],
    [7, 5],
    [17, 4],
    [6, 6],
    [31, 5],
    [20, 3],
  ],
};
test("Persona 4 Golden: both sizes give the same answer, and the date is always checked by the person", async () => {
  for (const size of [216381, 217937])
    assert.deepEqual(await app.readSave(p4g({ ...four, size })), {
      game: "p4g",
      date: "2011-06-21",
      slot: "night",
      unsure: true,
      level: 27,
      stats: { Courage: 3, Knowledge: 1, Diligence: 5, Understanding: 1, Expression: 4 },
      ranks: { yosuke: 5, strength: 4, yukiko: 6, adachi: 5 },
    });
  assert.equal((await app.readSave(p4g({ ...four, day: 300 }))).date, "2012-01-26");
  for (const bad of [
    { day: 900 },
    { phase: 9 },
    { level: 0 },
    { people: [[7, 40]] },
    { people: [[99, 1]] },
  ] as Partial<P4>[])
    await assert.rejects(app.readSave(p4g({ ...four, ...bad })), says(/couldn't read this save/));
  await assert.rejects(app.readSave(p4g({ ...four, size: 200000 })), says(/doesn't look like/));
});
test("a time of day we don't know is flagged, not guessed silently", async () => {
  assert.equal((await app.readSave(p5r({ ...five, time: 1 }))).unsure, true);
  const late = await app.readSave(p3r({ ...three, time: "Midnight" }));
  assert.equal(late.unsure, true);
  assert.equal(late.date, "2009-09-12");
  assert.equal((await app.readSave(p3r({ ...three, week: "Monday" }))).unsure, true);
});
test("saves before or after the days we plan for say so", async () => {
  const early = await app.readSave(p5r({ ...five, day: 9 }));
  assert.equal(early.outside, "before");
  assert.equal(early.date, "2016-04-12");
  assert.equal((await app.readSave(p5r({ ...five, day: 320 }))).outside, "after");
  const jan = await app.readSave(p5r({ ...five, day: 290 }));
  assert.equal(jan.outside, undefined);
  assert.equal(jan.date, "2017-01-16");
  assert.equal((await app.readSave(p3r({ ...three, month: 3, day: 1 }))).outside, "after");
});
test("damaged, unknown and wrong files stop with a plain message", async () => {
  const cut = p5r(five).slice(0, -16),
    flipped = p5r(five);
  flipped[200] ^= 1;
  const p3cut = p3r(three).slice(0, 3000);
  for (const bad of [
    cut,
    flipped,
    p3cut,
    p5r({ ...five, version: 0x32 }),
    p5r({ ...five, people: [[8, 60]] }),
    p5r({ ...five, people: [[999, 1]] }),
    p3r({ ...three, version: 9 }),
    p3r({ ...three, noParty: true }),
    p3r({ ...three, people: { Magician: 77 } }),
    p3r({ ...three, month: 2, day: 31 }),
  ])
    await assert.rejects(app.readSave(bad), says(/couldn't read this save/));
  for (const wrong of [
    new Uint8Array(),
    new Uint8Array(500),
    new TextEncoder().encode("hello there, not a save"),
  ])
    await assert.rejects(app.readSave(wrong), says(/doesn't look like/));
  await assert.rejects(app.readSave(p3r({ ...three, aigis: true })), says(/Episode Aigis/));
});

/** Draws a code as a photo: black and white squares with `scale` pixels each. */
function photo(text: string, scale: number, fade = 0) {
  const rows = encodeQR(text, "raw", { ecc: "medium", border: 4 }),
    n = rows.length * scale,
    data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      data.set(
        [0, 1, 2]
          .map(() => (rows[Math.floor(y / scale)][Math.floor(x / scale)] ? fade : 255 - fade))
          .concat(255),
        (y * n + x) * 4,
      );
  return { width: n, height: n, data };
}
test("the code carries every value from PC to phone, for every game", () => {
  let seed = 5;
  const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (const g of app.games)
    for (let i = 0; i < 25; i++) {
      const days = app.monthsOf(g).flatMap(m => app.daysOf(g, m)),
        ranks = Object.fromEntries(
          g.links.map(l => [l.id, pick(g.maxRank + 1)]).filter(x => x[1]),
        ) as Record<string, number>;
      const save = {
        ...app.blank(g),
        date: i ? days[pick(days.length)] : days.at(-1)!,
        slot: pick(2) ? ("day" as const) : ("night" as const),
        stats: Object.fromEntries(g.stats.map(s => [s, 1 + pick(g.statMax)])),
        ranks,
      };
      const text = app.toCode(g, save);
      assert.match(text, /^[0-9A-Z]{30,60}$/);
      const got = app.fromCode(i % 5 ? text : decodeQR(photo(text, 4 + (i % 3), i * 3)));
      assert.equal(app.games[got.game].id, g.id);
      assert.deepEqual(got.save, save);
    }
});
test("the code never holds more than date, time, stats and ranks", () => {
  const g = app.games[0],
    a = { ...app.blank(g), favs: ["ann"], blocked: ["2016-05-01"], last: { ann: "2016-05-01" } };
  assert.equal(app.toCode(g, a), app.toCode(g, app.blank(g)));
});
test("bad codes are refused", () => {
  const g = app.games[1],
    good = app.toCode(g, app.blank(g));
  for (let i = 5; i < good.length; i++)
    assert.throws(
      () => app.fromCode(good.slice(0, i) + (good[i] === "1" ? "2" : "1") + good.slice(i + 1)),
      says(/properly|different version/),
      `place ${i}`,
    );
  assert.throws(() => app.fromCode("https://example.com"), says(/different code/));
  assert.throws(() => app.fromCode("SGT9" + good.slice(4)), says(/different version/));
  assert.throws(() => app.fromCode("SGT1"), app.CantRead);
  assert.throws(() => app.fromCode(good.slice(0, -1)), app.CantRead);
});
test("no real save is kept in the project", () => {
  const walk = (d: string): string[] =>
    readdirSync(d, { withFileTypes: true }).flatMap(f =>
      f.isDirectory() ? walk(`${d}/${f.name}`) : [`${d}/${f.name}`],
    );
  for (const f of ["src", "test", "data", "docs", "vendor", "assets"]
    .filter(existsSync)
    .flatMap(walk)) {
    assert.doesNotMatch(f, /\.(sav|dat)$/i);
    const b = readFileSync(f);
    assert(!(b.length > 60 && b.subarray(0, 4).toString("latin1") === "DATA"), f);
  }
});

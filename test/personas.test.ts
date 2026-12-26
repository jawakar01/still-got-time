import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAnswers } from "../src/planner.ts";
import { load } from "./helpers.ts";

type Row = [string, number, string, string?];
const read = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const all: Record<string, Record<string, Row[]>> = read("data/personas.json");
/** Which arcana two arcana make. Persona 4 Golden's table has a second half, for fusing three. */
const tables: Record<string, { arcana: string[]; table: number[][] }> =
  read("test/fusion-tables.json");
const GAMES = ["p5r", "p4g", "p3r"];

/** Works out a fusion from the game's own rules, so no recipe in the app has to be taken on trust. */
function fusions(id: string) {
  const { arcana, table } = tables[id],
    who = new Map(
      Object.entries(all[id]).flatMap(([a, rows]) =>
        rows.map(([name, level, how]) => [
          name,
          { name, level, a: arcana.indexOf(a), special: how.startsWith("special") },
        ]),
      ),
    );
  const normal = (a: number, b: number) =>
    id === "p4g" ? table[Math.min(a, b)][Math.max(a, b)] : table[Math.max(a, b)][Math.min(a, b)];
  const made = (a: number, used: string[]) =>
    [...who.values()]
      .filter(p => p.a === a && !p.special && !used.includes(p.name))
      .sort((x, y) => x.level - y.level);
  const fuse = (names: string[]): string | undefined => {
    const p = names
        .map(n => {
          const x = who.get(n);
          assert(x, `${id} has no Persona called ${n}`);
          return x;
        })
        .sort((x, y) => y.level - x.level || x.a - y.a),
      sum = p.reduce((n, x) => n + x.level, 0);
    for (const rows of Object.values(all[id]))
      for (const [name, , how] of rows)
        if (
          how.startsWith("special: ") &&
          how.slice(9).split(" + ").sort().join() === [...names].sort().join()
        )
          return name;
    if (p.length === 2)
      return p[0].a === p[1].a
        ? made(p[0].a, names)
            .filter(x => 2 * x.level <= sum + 2)
            .at(-1)?.name
        : made(normal(p[0].a, p[1].a), names).find(x => 2 * x.level >= sum + 1)?.name;
    if (p.length !== 3 || id !== "p4g") return;
    const two = p[1].a === p[2].a ? p[1].a : normal(p[1].a, p[2].a),
      a = two < 0 ? -1 : two === p[0].a ? two : table[Math.max(two, p[0].a)][Math.min(two, p[0].a)];
    return made(a, names).find(x => x.level >= sum / 3 + 4.25)?.name;
  };
  return { who, fuse };
}

test("recipes that guides agree on come out right", () => {
  for (const [id, list] of Object.entries({
    p5r: [
      "Silky + Berith = Jack Frost",
      "Suzaku + Berith = Ame-no-Uzume",
      "Yaksini + Kelpie = Phoenix",
      "Thoth + Anzu = Lachesis",
      "Lilim + Anzu = Hecatoncheires",
      "Fortuna + Girimehkala = Horus",
    ],
    p4g: [
      "Sylph + Archangel = Ippon-Datara",
      "Anzu + Berith = Matador",
      "King Frost + Hua Po = Kusi Mitama",
      "Samael + Mothman = Yatagarasu",
      "Power + Oberon + Anzu = Matador",
      "Mithra + Yatsufusa + Decarabia = Ganesha",
    ],
    p3r: [
      "Nigi Mitama + Nekomata = Archangel",
      "King Frost + Take-Mikazuchi = Oberon",
      "Lamia + Dakini = Mothman",
      "Mishaguji + Parvati = Titania",
      "Siegfried + Mother Harlot = Loki",
    ],
  }))
    for (const x of list) {
      const [from, to] = x.split(" = ");
      assert.equal(fusions(id).fuse(from.split(" + ")), to, `${id}: ${x}`);
    }
});
for (const id of GAMES)
  test(`${id}: every Persona recipe in the app works`, () => {
    const { who, fuse } = fusions(id);
    let n = 0;
    for (const [name, level, how, when] of Object.values(all[id]).flat()) {
      assert(name && Number.isInteger(level) && level > 0 && level < 100, name);
      assert(when === undefined || when.length > 2, name);
      if (how.startsWith("special: ")) {
        for (const x of how.slice(9).split(" + ")) assert(who.has(x), `${name} needs ${x}`);
        continue;
      }
      if (/^(you|easier) /.test(how)) continue;
      assert.equal(fuse(how.split(" + ")), name, `${how} = ${name}`);
      n++;
    }
    assert(n > 120, `only ${n}`);
  });
for (const id of GAMES)
  test(`${id}: everyone has matching Personas, and one that rank 10 unlocks`, () => {
    const g = load(id);
    for (const x of [...g.links, ...g.auto]) {
      const rows = all[id][x.arcana] ?? [];
      assert(
        rows.some(r => !r[3]),
        `${x.id}: nothing to carry`,
      );
      assert(
        rows.some(r => r[3] === "max"),
        `${x.id}: nothing unlocked`,
      );
    }
  });
for (const [id, who] of [
  ["p5r", "twins"],
  ["p4g", "margaret"],
])
  test(`${id}: the steps for ${who} really make what is asked for`, () => {
    const { fuse, who: known } = fusions(id),
      g = load(id),
      asks = g.auto.find(a => a.id === who)!.ranks,
      steps = parseAnswers(readFileSync(`data/${id}.answers.txt`, "utf8"))[who].ranks;
    for (let r = who === "twins" ? 1 : 2; r <= 10; r++) {
      const m = /^(.+) with ([^,]+)/.exec(asks[r])!,
        text = steps[r].join(" | "),
        found = [
          ...text.matchAll(
            /((?:[A-Z][\w'-]*(?: [A-Z][\w'-]*)*(?: \+ )?){2,}) = ([A-Z][\w'-]*(?: [A-Z][\w'-]*)*)(?:, level (\d+))?/g,
          ),
        ];
      assert(text.includes(m[2]), `rank ${r} never mentions ${m[2]}`);
      assert(
        found.some(f => f[2] === m[1]),
        `rank ${r} never makes ${m[1]}`,
      );
      assert.equal(
        found.length,
        text.split(" = ").length - 1,
        `rank ${r} has a recipe the test can't read`,
      );
      for (const [, from, to, level] of found) {
        assert.equal(fuse(from.split(" + ")), to, `rank ${r}: ${from} = ${to}`);
        if (level) assert.equal(known.get(to)!.level, +level, `rank ${r}: ${to}`);
      }
    }
  });

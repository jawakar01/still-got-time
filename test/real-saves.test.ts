// Reads the Steam saves on this PC, when there are any. CI has none, so these tests skip there.
// Paths contain a Steam ID, so failures name only the slot.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadApp, replay } from "./helpers.ts";

const app = await loadApp();
const list = (dir: string) => (existsSync(dir) ? readdirSync(dir).map(f => join(dir, f)) : []);
const steam = (game: string) => list(join(process.env.APPDATA ?? "", "SEGA", game, "Steam"));
const userdata = join(process.env["ProgramFiles(x86)"] ?? "", "Steam", "userdata");

const files: Record<string, string[]> = {
  p5r: steam("P5R")
    .flatMap(user => list(join(user, "savedata")))
    .filter(f => /DATA\d+$/.test(f))
    .map(f => join(f, "DATA.DAT"))
    .filter(existsSync),
  p3r: steam("P3R")
    .flatMap(list)
    .filter(f => /SaveData\d+\.sav$/.test(f)),
  p4g: list(userdata)
    .flatMap(user => list(join(user, "1113000", "remote")))
    .filter(f => /data0\d+\.bin$/.test(f)),
};

for (const [id, paths] of Object.entries(files)) {
  const skip = paths.length ? false : "no saves on this PC";
  test(`${id}: every real save opens and gives a valid plan`, { skip }, async t => {
    const game = app.games.find(g => g.id === id)!;
    let planned = 0;
    for (const path of paths) {
      const slot = path.match(/(DATA\d+|SaveData\d+|data0\d+)/)![0];
      let found;
      try {
        found = await app.readSave(new Uint8Array(readFileSync(path)));
      } catch (e) {
        if (e instanceof app.CantRead && /Episode Aigis/.test(e.message)) continue;
        assert.fail(`${slot}: ${(e as Error).message}`);
      }
      assert.equal(found.game, id, slot);
      if (found.outside === "after") continue;
      const { date, slot: time, stats, ranks } = found;
      const save = { ...app.blank(game), date, slot: time, stats, ranks };
      replay(game, save);
      assert.deepEqual(app.fromCode(app.toCode(game, save)).save, save, slot);
      planned++;
    }
    t.diagnostic(`${paths.length} saves read, ${planned} planned`);
  });
}

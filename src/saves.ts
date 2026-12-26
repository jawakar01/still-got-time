// Reads a save and keeps only what the planner needs. Nothing here can change a file.
import { games } from "./state.ts";
import { addDays, weekday, type Game, type Slot } from "./planner.ts";
import { P5RSave } from "../vendor/persona-save-lab/p5r/p5r-save.js";
import { isContainer } from "../vendor/persona-save-lab/p5r/container.js";
import { getConfidants } from "../vendor/persona-save-lab/p5r/confidants.js";
import {
  SOCIAL_STATS as P5_STATS,
  SOCIAL_STATS_OFFSET,
} from "../vendor/persona-save-lab/p5r/constants.js";
import { decodeSave } from "../vendor/persona-save-lab/p3r/steam-crypto.js";
import { P3RSave } from "../vendor/persona-save-lab/p3r/gvas-save.js";
import { getSocialData } from "../vendor/persona-save-lab/p3r/core-values.js";
import { STEAM_MAGIC } from "../vendor/persona-save-lab/p3r/constants.js";

export interface Found {
  /** Which game the file turned out to belong to. */
  game: string;
  date: string;
  slot: Slot;
  stats: Record<string, number>;
  ranks: Record<string, number>;
  level: number;
  hours?: number;
  /** True when the date or time of day is a guess, so the person is asked to check it. */
  unsure: boolean;
  /** Set when the save is fine but outside the days we plan for. */
  outside?: "before" | "after";
}
/** Its message is written for the person using the app. */
export class CantRead extends Error {}

const TOO_BIG = 32 * 1024 * 1024;
const levelOf = (points: number, levels: readonly (readonly [number, string])[]) =>
  levels.filter(([need]) => points >= need).length;
function pack(
  g: Game,
  people: { arcana: string; rank: number }[],
  rest: Omit<Found, "game" | "ranks" | "outside">,
): Found {
  const ranks: Record<string, number> = {};
  for (const { arcana, rank } of people) {
    if (rank > g.maxRank) throw new Error("rank out of range"); // the offsets are probably wrong for this file
    const l = g.links.find(x => x.arcana.startsWith(arcana));
    if (l && rank > 0) ranks[l.id] = rank;
  }
  const outside = rest.date > g.end ? "after" : rest.date < g.start ? "before" : undefined;
  // Before the first free day there is nothing to plan yet, so the plan starts on that day.
  return {
    game: g.id,
    ranks,
    ...rest,
    ...(outside === "before" ? { date: g.start, slot: "day" as const } : {}),
    ...(outside ? { outside } : {}),
  };
}

/** 3 is afternoon, 4 after school, 5 evening. Other values are unconfirmed, so they set `unsure`. */
const P5_TIMES: Record<number, Slot> = { 3: "day", 4: "day", 5: "night" };
async function readP5R(raw: Uint8Array): Promise<Found> {
  const s = await P5RSave.fromBytes(raw),
    h = new DataView(s.header!.buffer, s.header!.byteOffset, s.header!.byteLength),
    time = h.getUint8(6);
  const stats = Object.fromEntries(
    P5_STATS.map((x, i) => [
      x.label,
      levelOf(s.u16(SOCIAL_STATS_OFFSET + i * 2), x.levels as unknown as [number, string][]),
    ]),
  );
  return pack(games[0], getConfidants(s), {
    date: addDays("2016-04-01", h.getUint16(4, true)),
    slot: P5_TIMES[time] ?? "day",
    unsure: !(time in P5_TIMES),
    stats,
    level: h.getUint8(9),
    hours: Math.floor(h.getUint32(0, true) / 30 / 3600),
  });
}

const P3_TIMES: Record<string, Slot> = {
  EarlyMorning: "day",
  Morning: "day",
  AM: "day",
  Noon: "day",
  PM: "day",
  AfterSchool: "day",
  Night: "night",
};
function readP3R(raw: Uint8Array): Found {
  const s = new P3RSave(decodeSave(raw).decrypted);
  if (s.isEpisodeAigis)
    throw new CantRead(
      "This is an Episode Aigis save. That story has no Social Links, so there's nothing to plan.",
    );
  if (!(s as unknown as { layoutConfirmed: boolean }).layoutConfirmed)
    throw new Error("unknown layout");
  const h = s.getHeader(),
    two = (x: number) => String(x).padStart(2, "0");
  if (!h.month || !h.day || h.month > 12 || h.day > 31) throw new Error("no date");
  const today = `${h.month >= 4 ? 2009 : 2010}-${two(h.month)}-${two(h.day)}`,
    zone = h.timeZone ?? "",
    late = zone === "Shadow" || zone === "Midnight",
    social = getSocialData(s);
  if (addDays(today, 0) !== today) throw new Error("no such day");
  // After midnight that day's evening is gone, so the next free time is tomorrow.
  return pack(games[1], social.links, {
    date: late ? addDays(today, 1) : today,
    slot: P3_TIMES[zone] ?? "day",
    unsure: !(zone in P3_TIMES) || (!!h.week && !h.week.startsWith(weekday(today))),
    stats: Object.fromEntries(
      social.stats.map(x => [
        x.key[0].toUpperCase() + x.key.slice(1),
        levelOf(x.value, x.levels as unknown as [number, string][]),
      ]),
    ),
    level: h.playerLevel ?? 0,
    hours: Math.floor((h.playTime ?? 0) / 3600),
  });
}

/**
 * Persona 4 Golden on Steam. Unencrypted and without a magic number, so file size is the only way to
 * recognise it. The sizes are the 2020 and 2023 versions, and the later one only appends data after
 * the fields read here. Offsets are in docs/save-formats.md.
 */
const P4_SIZES = [216381, 217937];
const P4_STATS: [string, number[]][] = [
  ["Courage", [16, 40, 80, 140]],
  ["Knowledge", [30, 80, 150, 240]],
  ["Diligence", [16, 40, 80, 130]],
  ["Understanding", [16, 40, 80, 140]],
  ["Expression", [13, 33, 53, 85]],
];
/** The game's number for each person, from 1. Some have a second number for when you are dating. */
const P4_PEOPLE = [
  "Fool",
  "Justice",
  "Lovers",
  "Lovers",
  "Priestess",
  "Priestess",
  "Magician",
  "Hierophant",
  "Devil",
  "Emperor",
  "Chariot",
  "Chariot",
  "Hermit",
  "Fortune",
  "Fortune",
  "Strength",
  "Strength",
  "Hanged Man",
  "Death",
  "Empress",
  "Moon",
  "Moon",
  "Tower",
  "Star",
  "Sun",
  "Sun",
  "Sun",
  "Sun",
  "Temperance",
  "Judgement",
  "Jester",
  "Jester",
  "Aeon",
  "Aeon",
];
function readP4G(raw: Uint8Array): Found {
  const v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength),
    day = v.getUint16(6484, true),
    phase = v.getUint8(6486),
    level = v.getUint8(3290),
    people = [];
  for (let i = 0; i < 23; i++) {
    const at = 6512 + i * 16,
      id = v.getUint8(at);
    if (!id) continue;
    if (id > P4_PEOPLE.length) throw new Error("unknown person");
    people.push({ arcana: P4_PEOPLE[id - 1], rank: v.getUint8(at + 2) });
  }
  if (day > 365 || phase > 5 || level < 1 || level > 99)
    throw new Error("not where things should be");
  // Nobody has written down that day 0 is 1 April, so the person always checks the date.
  return pack(
    games.find(g => g.id === "p4g")!,
    people,
    {
      date: addDays("2011-04-01", day),
      slot: phase === 5 ? "night" : "day",
      unsure: true,
      stats: Object.fromEntries(
        P4_STATS.map(([name, needs], i) => [
          name,
          1 + needs.filter(n => v.getUint16(3336 + i * 2, true) >= n).length,
        ]),
      ),
      level,
    },
  );
}

export async function readSave(raw: Uint8Array): Promise<Found> {
  const p3 = raw.length > 4 && STEAM_MAGIC.every((b, i) => raw[i] === b);
  const p4 = !p3 && P4_SIZES.includes(raw.length) && !isContainer(raw);
  if (raw.length > TOO_BIG || (!isContainer(raw) && !p3 && !p4))
    throw new CantRead(
      "This doesn't look like a Persona 5 Royal, Persona 4 Golden or Persona 3 Reload save from Steam.",
    );
  try {
    return p4 ? readP4G(raw) : p3 ? readP3R(raw) : await readP5R(raw);
  } catch (e) {
    throw e instanceof CantRead
      ? e
      : new CantRead(
          "I couldn't read this save. It may be damaged, or from a version of the game I don't know yet.",
        );
  }
}

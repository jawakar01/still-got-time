// Reads a save and keeps only what the planner needs. Nothing here can change a file.
import { games } from "./state.ts";
import { addDays, weekday, type Game, type Slot } from "./planner.ts";
import { P5RSave } from "../vendor/persona-save-lab/p5r/p5r-save.js";
import { isContainer } from "../vendor/persona-save-lab/p5r/container.js";
import { getConfidants } from "../vendor/persona-save-lab/p5r/confidants.js";
import { SOCIAL_STATS as P5_STATS, SOCIAL_STATS_OFFSET } from "../vendor/persona-save-lab/p5r/constants.js";
import { decodeSave } from "../vendor/persona-save-lab/p3r/steam-crypto.js";
import { P3RSave } from "../vendor/persona-save-lab/p3r/gvas-save.js";
import { getSocialData } from "../vendor/persona-save-lab/p3r/core-values.js";
import { STEAM_MAGIC } from "../vendor/persona-save-lab/p3r/constants.js";

export interface Found {
  /** Which game the file turned out to belong to. */
  game: string; date: string; slot: Slot; stats: Record<string, number>; ranks: Record<string, number>; level: number; hours: number;
  /** True when the time of day is a guess, so the person is asked to check it. */
  unsure: boolean;
  /** Set when the save is fine but outside the days we plan for. */
  outside?: "before" | "after";
}
/** Its message is written for the person using the app. */
export class CantRead extends Error {}

const TOO_BIG = 32 * 1024 * 1024;
const levelOf = (points: number, levels: readonly (readonly [number, string])[]) => levels.filter(([need]) => points >= need).length;
function pack(g: Game, people: { arcana: string; rank: number }[], rest: Omit<Found, "game" | "ranks" | "outside">): Found {
  const ranks: Record<string, number> = {};
  for (const { arcana, rank } of people) {
    if (rank > g.maxRank) throw new Error("rank out of range"); // a sign that we are reading the wrong place
    const l = g.links.find(x => x.arcana.startsWith(arcana)); if (l && rank > 0) ranks[l.id] = rank;
  }
  const outside = rest.date > g.end ? "after" : rest.date < g.start ? "before" : undefined;
  // Before the first free day there is nothing to plan yet, so the plan starts on that day.
  return { game: g.id, ranks, ...rest, ...(outside === "before" ? { date: g.start, slot: "day" as const } : {}), ...(outside ? { outside } : {}) };
}

/** Afternoon and after school are the daytime slot, evening is the evening slot. The other numbers are not confirmed. */
const P5_TIMES: Record<number, Slot> = { 3: "day", 4: "day", 5: "night" };
async function readP5R(raw: Uint8Array): Promise<Found> {
  const s = await P5RSave.fromBytes(raw), h = new DataView(s.header!.buffer, s.header!.byteOffset, s.header!.byteLength), time = h.getUint8(6);
  const stats = Object.fromEntries(P5_STATS.map((x, i) => [x.label, levelOf(s.u16(SOCIAL_STATS_OFFSET + i * 2), x.levels as unknown as [number, string][])]));
  return pack(games[0], getConfidants(s), { date: addDays("2016-04-01", h.getUint16(4, true)), slot: P5_TIMES[time] ?? "day", unsure: !(time in P5_TIMES), stats, level: h.getUint8(9), hours: Math.floor(h.getUint32(0, true) / 30 / 3600) });
}

const P3_TIMES: Record<string, Slot> = { EarlyMorning: "day", Morning: "day", AM: "day", Noon: "day", PM: "day", AfterSchool: "day", Night: "night" };
function readP3R(raw: Uint8Array): Found {
  const s = new P3RSave(decodeSave(raw).decrypted);
  if (s.isEpisodeAigis) throw new CantRead("This is an Episode Aigis save. That story has no Social Links, so there's nothing to plan.");
  if (!(s as unknown as { layoutConfirmed: boolean }).layoutConfirmed) throw new Error("unknown layout");
  const h = s.getHeader(), two = (x: number) => String(x).padStart(2, "0"); if (!h.month || !h.day || h.month > 12 || h.day > 31) throw new Error("no date");
  const today = `${h.month >= 4 ? 2009 : 2010}-${two(h.month)}-${two(h.day)}`, zone = h.timeZone ?? "", late = zone === "Shadow" || zone === "Midnight", social = getSocialData(s);
  if (addDays(today, 0) !== today) throw new Error("no such day");
  // After midnight that day's evening is gone, so the next free time is tomorrow.
  return pack(games[1], social.links, { date: late ? addDays(today, 1) : today, slot: P3_TIMES[zone] ?? "day", unsure: !(zone in P3_TIMES) || (!!h.week && !h.week.startsWith(weekday(today))),
    stats: Object.fromEntries(social.stats.map(x => [x.key[0].toUpperCase() + x.key.slice(1), levelOf(x.value, x.levels as unknown as [number, string][])])), level: h.playerLevel ?? 0, hours: Math.floor((h.playTime ?? 0) / 3600) });
}

export async function readSave(raw: Uint8Array): Promise<Found> {
  const p3 = raw.length > 4 && STEAM_MAGIC.every((b, i) => raw[i] === b);
  if (raw.length > TOO_BIG || (!isContainer(raw) && !p3)) throw new CantRead("This doesn't look like a Persona 5 Royal or Persona 3 Reload save from Steam.");
  try { return p3 ? readP3R(raw) : await readP5R(raw); }
  catch (e) { throw e instanceof CantRead ? e : new CantRead("I couldn't read this save. It may be damaged, or from a version of the game I don't know yet."); }
}

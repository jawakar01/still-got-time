// Synthetic save fixtures. Real saves contain a name and Steam ID, so none are stored in the repo.
import { createCipheriv } from "node:crypto";
import { deflateSync } from "node:zlib";
import { crc32 } from "../vendor/persona-save-lab/p5r/container.js";
import {
  CONTAINER_KEY_BASE64,
  EDITED_BLOCKS,
  PARTY_MEMBERS,
} from "../vendor/persona-save-lab/p5r/constants.js";
import { encryptSteam } from "../vendor/persona-save-lab/p3r/steam-crypto.js";
import { SOCIAL_LINKS, PARTY_FORMATION_BASE } from "../vendor/persona-save-lab/p3r/constants.js";

const up16 = (n: number) => (n + 15) & ~15,
  pad = (b: Buffer) => Buffer.concat([b, Buffer.alloc(up16(b.length) - b.length)]);
export interface P5 {
  day: number;
  time: number;
  level: number;
  hours: number;
  stats: number[];
  people: [id: number, rank: number][];
  version?: number;
}
export function p5r(x: P5): Uint8Array {
  const header = Buffer.alloc(0x190);
  header.writeUInt32LE(x.hours * 3600 * 30, 0);
  header.writeUInt16LE(x.day, 4);
  header[6] = x.time;
  header[9] = x.level;
  header.write("Secret Name", 0x10);
  const parts = [Buffer.alloc(16)];
  parts[0].writeUInt32LE(x.version ?? 0x31, 0);
  (EDITED_BLOCKS as unknown as [number, number, number][]).forEach(([id, , size], i) => {
    const head = Buffer.alloc(16),
      b = Buffer.alloc(size);
    head.writeUInt32LE(id, 0);
    head.writeUInt32LE(size, 4);
    if (i < 10) b.writeUInt16LE(PARTY_MEMBERS[i].id, 0x2c - 0x20 + 0x14);
    if (id === 0x1001a)
      x.people.forEach(([who, rank], k) => {
        b.writeUInt16LE(who, k * 16 + 6);
        b.writeUInt16LE(rank, k * 16 + 8);
      });
    if (id === 0x1001d) x.stats.forEach((v, k) => b.writeUInt16LE(v, k * 2));
    parts.push(head, pad(b));
  });
  const end = Buffer.alloc(16);
  end.writeUInt32LE(0xffffffff, 0);
  const data = Buffer.concat([...parts, end]);
  const zh = deflateSync(header),
    zd = deflateSync(data),
    meta = Buffer.alloc(0x20);
  meta.writeUInt16LE(0x40 + 0x190, 0);
  meta.writeUInt16LE(0x40 + zh.length, 2);
  meta.writeUInt32LE(data.length, 4);
  meta.writeUInt32LE(zd.length, 8);
  meta.writeUInt32LE(3, 12);
  meta.writeUInt32LE(crc32(data), 16);
  const iv = Buffer.alloc(16, 7),
    c = createCipheriv(
      "aes-256-cbc",
      Buffer.from(CONTAINER_KEY_BASE64, "base64"),
      iv,
    ).setAutoPadding(false);
  const body = Buffer.concat([c.update(Buffer.concat([meta, pad(zh), pad(zd)])), c.final()]),
    out = Buffer.concat([Buffer.from("DATA"), Buffer.alloc(12), iv, body]);
  out.writeUInt32LE(0x80000000, 12);
  out.writeUInt32LE(crc32(out.subarray(8)), 4);
  return new Uint8Array(out);
}

export interface P3 {
  month: number;
  day: number;
  week: string;
  time: string;
  level: number;
  hours: number;
  stats: [number, number, number];
  people: Record<string, number>;
  updated: boolean;
  aigis?: boolean;
  version?: number;
  noParty?: boolean;
}
const u32 = (n: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(n >>> 0);
    return b;
  },
  str = (s: string) => Buffer.concat([u32(s.length + 1), Buffer.from(s + "\0")]);
const num = (name: string, type: string, v: number) =>
  Buffer.concat([str(name), str(type), u32(4), u32(0), Buffer.from([0]), u32(v)]);
const word = (name: string, kind: string, v: string) => {
  const val = str(`${kind}::${v}`);
  return Buffer.concat([
    str(name),
    str("EnumProperty"),
    u32(val.length),
    u32(0),
    str(kind),
    Buffer.from([0]),
    val,
  ]);
};
export function p3r(x: P3): Uint8Array {
  const words = new Map<number, number>(),
    put = (i: number, v: number) =>
      v && words.set(!x.updated ? i : i >= 1925 ? i + 4 : i >= 1511 ? i + 3 : i, v);
  for (let i = 0; i < 1200; i++) put(i, i + 1);
  if (!x.noParty) put(PARTY_FORMATION_BASE, 1);
  x.stats.forEach((v, i) => put(5352 + i * 2, v));
  for (const l of SOCIAL_LINKS) put(l.index, x.people[l.arcana] ? x.people[l.arcana] | 0x30000 : 0);
  const area = [...words]
    .sort((a, b) => a[0] - b[0])
    .map(([i, v]) =>
      Buffer.concat([
        str("SaveDataArea"),
        str("UInt32Property"),
        u32(4),
        u32(i),
        Buffer.from([0]),
        u32(v),
      ]),
    );
  return encryptSteam(
    new Uint8Array(
      Buffer.concat([
        Buffer.from("GVAS"),
        u32(x.version ?? 2),
        str(x.aigis ? "/Script/xrd777.AstreaSaveGame" : "/Script/xrd777.XRD777SaveGame"),
        num("Month", "IntProperty", x.month),
        num("Day", "IntProperty", x.day),
        word("Week", "ECldWeek", x.week),
        word("TimeZone", "ECldTimeZone", x.time),
        num("PlayerLevel", "UInt32Property", x.level),
        num("PlayTime", "UInt32Property", x.hours * 3600 * 30),
        ...area,
      ]),
    ),
  );
}

export interface P4 {
  day: number;
  phase: number;
  level: number;
  stats: number[];
  people: [id: number, rank: number][];
  size?: number;
}
export function p4g(x: P4): Uint8Array {
  const b = Buffer.alloc(x.size ?? 217937);
  b.writeUInt16LE(x.day, 6484);
  b[6486] = x.phase;
  b[3290] = x.level;
  x.stats.forEach((v, i) => b.writeUInt16LE(v, 3336 + i * 2));
  x.people.forEach(([id, rank], i) => {
    b[6512 + i * 16] = id;
    b[6514 + i * 16] = rank;
  });
  return new Uint8Array(b);
}

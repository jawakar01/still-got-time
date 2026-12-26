// Draws the paint, dots, water and drafting lines used by the themes. Everything here is original.
// Run: node assets/art.mjs
import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("assets/art", { recursive: true });
const rng = s => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const n = v => v.toFixed(0);
const save = (name, box, body, extra = "") =>
  writeFileSync(
    `assets/art/${name}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" ${extra}>${body}</svg>`,
  );

/** A thrown splash of paint: a lumpy pool, thin arms, and loose drops further out. */
function splat(name, seed, { squash = 0.62, arms = 26, drops = 60, lean = 0 }) {
  const r = rng(seed),
    C = 500,
    base = 235,
    N = 220,
    reach = Array.from({ length: N }, () => 0);
  const waves = Array.from({ length: 5 }, (_, i) => [i + 2, r() * 7, (0.13 * r()) / (i * 0.5 + 1)]);
  for (let a = 0; a < arms; a++) {
    const at = Math.floor(r() * N),
      long = 0.12 + r() * r() * 0.85,
      wide = 1 + Math.floor(r() * 2);
    for (let k = -wide - 1; k <= wide + 1; k++) {
      const i = (at + k + N) % N;
      reach[i] = Math.max(reach[i], long * Math.max(0, 1 - Math.abs(k) / (wide + 1.2)) ** 1.6);
    }
  }
  const place = (t, R) => [
    C + Math.cos(t) * R + Math.sin(t) * R * lean,
    C + Math.sin(t) * R * squash,
  ];
  const pts = reach.map((x, i) => {
    const t = (i / N) * Math.PI * 2;
    return place(
      t,
      base *
        (1 +
          waves.reduce((s, [f, p, k]) => s + Math.sin(t * f + p) * k, 0) +
          x +
          (r() - 0.5) * 0.035),
    );
  });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M${mid(pts.at(-1), pts[0]).map(n)}`;
  pts.forEach((p, i) => {
    d += `Q${p.map(n)} ${mid(p, pts[(i + 1) % N]).map(n)}`;
  });
  let dots = "";
  for (let i = 0; i < drops; i++) {
    const t = r() * Math.PI * 2,
      s = 2 + r() ** 3 * 20,
      [x, y] = place(t, base * (1.15 + r() * 0.85));
    dots += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(s * (1 + r()))}" ry="${n(s)}" transform="rotate(${n((t * 180) / Math.PI)} ${n(x)} ${n(y)})"/>`;
  }
  save(name, "0 0 1000 1000", `<path d="${d}Z"/>${dots}`, 'preserveAspectRatio="none"');
}
splat("splat-a", 11, { arms: 30 });
splat("splat-b", 47, { squash: 0.5, lean: -0.5, arms: 22, drops: 80 });

{
  // A dry brush stroke: many bristles side by side that start and run out at different points.
  const r = rng(21);
  let d = "";
  for (let y = 5; y <= 95; y += 5) {
    const edge = Math.abs(y - 50) / 50,
      from = r() * 14 + edge ** 4 * 40,
      to = 975 - r() ** 2 * 150 - edge ** 3 * 70,
      bend = (r() - 0.5) * 5;
    d += `<path d="M${n(from)} ${y}C300 ${(y + bend).toFixed(1)} 700 ${(y - bend).toFixed(1)} ${n(to)} ${(y + bend / 2).toFixed(1)}" stroke-width="${(7 + r() * 3).toFixed(1)}"/>`;
  }
  save(
    "brush",
    "0 0 1000 100",
    d,
    'preserveAspectRatio="none" fill="none" stroke="#000" stroke-linecap="round"',
  );
}
{
  // Printed dots that shrink towards one corner.
  let d = "";
  for (let y = 0; y < 26; y++)
    for (let x = 0; x < 26; x++) {
      const s = 9.5 * (1 - ((x + 25 - y) / 50) * 1.25);
      if (s > 0.8)
        d += `<circle cx="${x * 20 + (y % 2) * 10}" cy="${y * 20}" r="${s.toFixed(1)}"/>`;
    }
  save("dots", "0 0 520 520", d);
}
// The surface of the sea. Repeats sideways.
save(
  "wave",
  "0 0 1200 80",
  '<path d="M0 34C150 4 270 4 420 32S700 66 840 40 1080 8 1200 34V80H0Z"/>',
  'preserveAspectRatio="none"',
);
{
  // Drafting lines, like the working sketch behind a painting.
  let t = "";
  for (let i = 0; i < 72; i++)
    t += `<path d="M500 ${i % 6 ? 34 : 20}V48" transform="rotate(${i * 5} 500 500)"/>`;
  save(
    "draft",
    "0 0 1000 1000",
    `<circle cx="500" cy="500" r="452"/><circle cx="500" cy="500" r="300"/><path d="M181 181H819V819H181ZM500 0V1000M0 500H1000M181 181 819 819M819 181 181 819"/>${t}`,
    'fill="none" stroke="#fff" stroke-width="2"',
  );
}
// The same sea for Persona 3's button, in two layers.
save(
  "wave-tab",
  "0 0 1200 200",
  '<path fill="#8df0ff" d="M0 74C150 14 270 14 420 70S700 138 840 86 1080 22 1200 74V200H0Z"/><path fill="#0a3bd0" d="M0 128C120 160 250 164 400 124S700 70 860 118 1100 166 1200 128V200H0Z"/>',
  'preserveAspectRatio="none"',
);
// ---------- Metaphor's button: a painted sky, a burning sun, and a crowd on the march.
const pick = (r, list) => list[Math.floor(r() * list.length)];
{
  // Loose brush marks. Teal on the left runs into red and orange on the right, then fades to bare paper.
  const r = rng(5);
  let d = "";
  const TEAL = ["#58b0a6", "#6cbfb3", "#8fd0c4", "#4ba39b", "#b5ddd2"],
    HOT = ["#f0573a", "#f4683c", "#f7873f", "#ee5040", "#fba94c"],
    GLOW = ["#ffd263", "#ffc04f", "#fbb04a", "#ffe08d"],
    PAPER = ["#f3ead9", "#eadfca", "#f8f2e6", "#e4dccb", "#efe0c8"];
  for (let i = 0; i < 640; i++) {
    const x = r() * 1000,
      y = (i / 640) * 1080 - 40,
      j = (r() - 0.5) * 150,
      edge = 610 - Math.abs(x - 500) * 0.12 + j,
      glow = Math.hypot(x - 800, (y - 235) * 1.1) + j * 0.5;
    const set =
      y > edge ? PAPER : glow < 120 ? GLOW : x + j * 1.1 + (y - 200) * 0.25 < 440 ? TEAL : HOT;
    const turn =
        (y > edge ? -8 : x < 440 ? -34 : (Math.atan2(y - 235, x - 800) * 180) / Math.PI + 90) +
        (r() - 0.5) * 26,
      a = (turn * Math.PI) / 180,
      long = 80 + r() * 170,
      wide = 10 + r() * 30,
      side = [-Math.sin(a), Math.cos(a)];
    // Along the stroke and across it: a sharp start, a full belly, and a ragged end where the paint runs out
    const at = (u, v) =>
        `${n(x + Math.cos(a) * long * u + side[0] * wide * v)} ${n(y + Math.sin(a) * long * u + side[1] * wide * v)}`,
      bow = (r() - 0.5) * 1.2;
    d += `<path d="M${at(-0.5, bow)}Q${at(-0.2, -0.6)} ${at(0.32 + r() * 0.2, -0.5)}L${at(0.3, -0.2)}L${at(0.5, -0.05 + r() * 0.1)}L${at(0.28, 0.15)}L${at(0.36 + r() * 0.12, 0.42)}Q${at(-0.15, 0.7)} ${at(-0.5, bow)}Z" fill="${pick(r, set)}" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`;
  }
  // Torn scraps of paper caught in the wind
  for (let i = 0; i < 12; i++) {
    const x = 60 + r() * 900,
      y = 30 + r() * 560,
      s = 6 + r() * 15,
      t = r() * 6.3,
      p = [0, 1.9, 2.8, 4.4].map(
        q => `${n(x + Math.cos(t + q) * s)} ${n(y + Math.sin(t + q) * s * (0.8 + r()))}`,
      );
    d += `<path d="M${p.join("L")}Z" fill="${pick(r, ["#fffaf0", "#fffaf0", "#ffd263", "#d8eee6"])}"/>`;
  }
  save(
    "painting",
    "0 0 1000 1000",
    `<linearGradient id="a" x2="0" y2="1"><stop stop-color="#f58a4c"/><stop offset=".5" stop-color="#f1c79a"/><stop offset=".72" stop-color="#efe6d5"/></linearGradient><path fill="url(#a)" d="M0 0H1000V1000H0Z"/>${d}`,
    'preserveAspectRatio="none"',
  );
}
{
  // The sun: licks of flame around a bright middle.
  const r = rng(9);
  let d = "";
  for (const [count, from, to, colours] of [
    [46, 330, 500, ["#cf1040", "#e0322f", "#ee5040"]],
    [40, 320, 452, ["#f4683c", "#f7873f"]],
    [34, 320, 405, ["#ffc04f", "#ffd263"]],
  ])
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r() * 0.1,
        tip = from + (to - from) * (0.45 + r() * 0.55),
        w = 0.09 + r() * 0.07,
        lean = 0.1 + r() * 0.12,
        at = (t, R) => `${n(500 + Math.cos(t) * R)} ${n(500 + Math.sin(t) * R)}`;
      d += `<path fill="${pick(r, colours)}" d="M${at(a - w, from - 50)}Q${at(a - w * 0.2, (from + tip) / 2)} ${at(a + lean, tip)}Q${at(a + w * 1.3, (from + tip) / 2)} ${at(a + w, from - 50)}Z"/>`;
    }
  save(
    "sun",
    "0 0 1000 1000",
    `<circle cx="500" cy="500" r="345" fill="#ffc04f"/>${d}<circle cx="500" cy="500" r="290" fill="#ffd263"/><circle cx="470" cy="475" r="190" fill="#fff0b8"/>`,
  );
}
{
  // A crowd with capes, hats, spears and flags. Repeats sideways.
  const r = rng(33);
  let d = "";
  const figure = (x, foot, h, colour) => {
    const w = h * (0.13 + r() * 0.07),
      top = foot - h,
      neck = top + h * 0.2,
      step = (r() - 0.5) * w;
    let f = "";
    f += `<path d="M${n(x - w * 0.55)} ${n(neck)}Q${n(x)} ${n(neck - h * 0.05)} ${n(x + w * 0.55)} ${n(neck)}L${n(x + w * (0.9 + r() * 0.7))} ${n(foot - h * (0.12 + r() * 0.2))}L${n(x - w * (0.9 + r() * 0.7))} ${n(foot - h * (0.12 + r() * 0.2))}Z"/><path d="M${n(x - w * 0.5)} ${n(foot - h * 0.35)}L${n(x - w * 0.5 - step)} ${n(foot)}h${n(w * 0.35)}L${n(x)} ${n(foot - h * 0.3)}L${n(x + w * 0.3 + step)} ${n(foot)}h${n(w * 0.35)}L${n(x + w * 0.5)} ${n(foot - h * 0.35)}Z"/><circle cx="${n(x)}" cy="${n(top + h * 0.1)}" r="${n(h * 0.075)}"/>`;
    const extra = r(),
      side = r() < 0.5 ? -1 : 1,
      hx = x + side * w * 1.1;
    if (extra < 0.16)
      f += `<path d="M${n(hx)} ${n(foot)}L${n(hx + side * 4)} ${n(top - h * 0.35)}l3 0L${n(hx + 4)} ${n(foot)}Z"/>`;
    else if (extra < 0.25)
      f += `<path d="M${n(hx)} ${n(foot)}V${n(top - h * 0.4)}h3V${n(foot)}Z"/><path d="M${n(hx + 3)} ${n(top - h * 0.4)}q${n(h * 0.14)} ${n(h * 0.08)} ${n(h * 0.32)} 0l${n(-h * 0.07)} ${n(h * 0.1)} ${n(h * 0.07)} ${n(h * 0.1)}q${n(-h * 0.18)} ${n(h * 0.08)} ${n(-h * 0.32)} 0Z"/>`;
    else if (extra < 0.45)
      f += `<path d="M${n(x - h * 0.13)} ${n(top + h * 0.07)}h${n(h * 0.26)}L${n(x + side * h * 0.05)} ${n(top - h * 0.14)}Z"/>`;
    else if (extra < 0.6)
      f += `<path d="M${n(x - h * 0.07)} ${n(top + h * 0.08)}l${n(-h * 0.03)} ${n(-h * 0.16)} ${n(h * 0.09)} ${n(h * 0.08)} ${n(h * 0.09)} ${n(-h * 0.08)} ${n(-h * 0.03)} ${n(h * 0.16)}Z"/>`;
    d += `<g fill="${colour}">${f}</g>`;
  };
  for (let x = 40; x < 1580; x += 17 + r() * 12)
    figure(x, 196 + r() * 8, 74 + r() * 24, pick(r, ["#a9cdc4", "#b8d6cc", "#9fc6bd"]));
  for (let x = 45; x < 1570; x += 28 + r() * 22)
    figure(
      x,
      222 + r() * 8,
      104 + r() * 30,
      pick(r, ["#7fb1a9", "#74a89f", "#8bbab1", "#f3b955", "#7fb1a9"]),
    );
  for (let x = 60; x < 1550; x += 62 + r() * 60)
    figure(
      x,
      256,
      136 + r() * 36,
      pick(r, ["#5d958e", "#669d95", "#5d958e", "#ee5b41", "#5d958e", "#f2ad45"]),
    );
  save("crowd", "0 0 1600 260", d);
}

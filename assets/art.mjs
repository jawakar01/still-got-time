// Draws the paint, dots, water and drafting lines used by the themes. Everything here is original.
// Run: node assets/art.mjs
import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("assets/art", { recursive: true });
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const n = v => v.toFixed(0);
const save = (name, box, body, extra = "") => writeFileSync(`assets/art/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" ${extra}>${body}</svg>`);

/** A thrown splash of paint: a lumpy pool, thin arms, and loose drops further out. */
function splat(name, seed, { squash = 0.62, arms = 26, drops = 60, lean = 0 }) {
  const r = rng(seed), C = 500, base = 235, N = 220, reach = Array.from({ length: N }, () => 0);
  const waves = Array.from({ length: 5 }, (_, i) => [i + 2, r() * 7, (0.13 * r()) / (i * 0.5 + 1)]);
  for (let a = 0; a < arms; a++) {
    const at = Math.floor(r() * N), long = 0.12 + r() * r() * 0.85, wide = 1 + Math.floor(r() * 2);
    for (let k = -wide - 1; k <= wide + 1; k++) { const i = (at + k + N) % N; reach[i] = Math.max(reach[i], long * Math.max(0, 1 - Math.abs(k) / (wide + 1.2)) ** 1.6); }
  }
  const place = (t, R) => [C + Math.cos(t) * R + Math.sin(t) * R * lean, C + Math.sin(t) * R * squash];
  const pts = reach.map((x, i) => { const t = (i / N) * Math.PI * 2; return place(t, base * (1 + waves.reduce((s, [f, p, k]) => s + Math.sin(t * f + p) * k, 0) + x + (r() - 0.5) * 0.035)); });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M${mid(pts.at(-1), pts[0]).map(n)}`; pts.forEach((p, i) => { d += `Q${p.map(n)} ${mid(p, pts[(i + 1) % N]).map(n)}`; });
  let dots = "";
  for (let i = 0; i < drops; i++) {
    const t = r() * Math.PI * 2, s = 2 + r() ** 3 * 20, [x, y] = place(t, base * (1.15 + r() * 0.85));
    dots += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(s * (1 + r()))}" ry="${n(s)}" transform="rotate(${n((t * 180) / Math.PI)} ${n(x)} ${n(y)})"/>`;
  }
  save(name, "0 0 1000 1000", `<path d="${d}Z"/>${dots}`, 'preserveAspectRatio="none"');
}
splat("splat-a", 11, { arms: 30 });
splat("splat-b", 47, { squash: 0.5, lean: -0.5, arms: 22, drops: 80 });

{ // A dry brush stroke: many bristles side by side that start and run out at different points.
  const r = rng(21); let d = "";
  for (let y = 5; y <= 95; y += 5) {
    const edge = Math.abs(y - 50) / 50, from = r() * 14 + edge ** 4 * 40, to = 975 - r() ** 2 * 150 - edge ** 3 * 70, bend = (r() - 0.5) * 5;
    d += `<path d="M${n(from)} ${y}C300 ${(y + bend).toFixed(1)} 700 ${(y - bend).toFixed(1)} ${n(to)} ${(y + bend / 2).toFixed(1)}" stroke-width="${(7 + r() * 3).toFixed(1)}"/>`;
  }
  save("brush", "0 0 1000 100", d, 'preserveAspectRatio="none" fill="none" stroke="#000" stroke-linecap="round"');
}
{ // Printed dots that shrink towards one corner.
  let d = "";
  for (let y = 0; y < 26; y++) for (let x = 0; x < 26; x++) { const s = 9.5 * (1 - ((x + 25 - y) / 50) * 1.25); if (s > 0.8) d += `<circle cx="${x * 20 + (y % 2) * 10}" cy="${y * 20}" r="${s.toFixed(1)}"/>`; }
  save("dots", "0 0 520 520", d);
}
// The surface of the sea. Repeats sideways.
save("wave", "0 0 1200 80", '<path d="M0 34C150 4 270 4 420 32S700 66 840 40 1080 8 1200 34V80H0Z"/>', 'preserveAspectRatio="none"');
{ // Drafting lines, like the working sketch behind a painting.
  let t = ""; for (let i = 0; i < 72; i++) t += `<path d="M500 ${i % 6 ? 34 : 20}V48" transform="rotate(${i * 5} 500 500)"/>`;
  save("draft", "0 0 1000 1000", `<circle cx="500" cy="500" r="452"/><circle cx="500" cy="500" r="300"/><path d="M181 181H819V819H181ZM500 0V1000M0 500H1000M181 181 819 819M819 181 181 819"/>${t}`, 'fill="none" stroke="#fff" stroke-width="2"');
}

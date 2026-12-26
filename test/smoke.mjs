// End-to-end test of the built website with Playwright, at five viewport sizes.
// Usage: node test/smoke.mjs <folder or URL> [chromium|firefox|webkit] [screenshot folder]
// SMOKE_CHANNEL=chrome (or msedge) uses an installed browser.
import * as playwright from "playwright-core";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { p5r, p3r, p4g } from "./save-fixtures.ts";

const [, , where = "dist", engine = "chromium", pictures] = process.argv,
  live = /^https?:/.test(where),
  channel = process.env.SMOKE_CHANNEL || undefined;
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
  ".xml": "application/xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};
/** Matches GitHub Pages, which serves 404.html for missing paths. */
const server = live
  ? null
  : createServer((q, a) => {
      const p = new URL(q.url, "http://x").pathname,
        send = (code, f) => {
          const file = readFileSync(join(where, f));
          a.writeHead(code, { "content-type": types[extname(f)] ?? "application/octet-stream" });
          a.end(file);
        };
      try {
        send(200, p.endsWith("/") ? p + "index.html" : p);
      } catch {
        send(404, "404.html");
      }
    }).listen(0, "127.0.0.1");
if (server) await new Promise(r => server.once("listening", r));
const site = live ? where.replace(/\/$/, "") : `http://127.0.0.1:${server.address().port}`;
const dir = join(tmpdir(), "sgt-smoke-" + process.pid);
mkdirSync(dir, { recursive: true });
if (pictures) mkdirSync(pictures, { recursive: true });
const saves = {
  p5r: [
    p5r({
      day: 181,
      time: 5,
      level: 43,
      hours: 62,
      stats: [82, 5, 34, 113, 14],
      people: [
        [8, 7],
        [23, 10],
        [35, 9],
        [36, 5],
        [27, 3],
      ],
    }),
    /29 September/,
  ],
  p3r: [
    p3r({
      month: 9,
      day: 11,
      week: "Friday",
      time: "Night",
      level: 38,
      hours: 41,
      stats: [100, 46, 60],
      people: { Magician: 10, Chariot: 8 },
      updated: true,
    }),
    /11 September/,
  ],
  p4g: [
    p4g({
      day: 81,
      phase: 5,
      level: 27,
      stats: [40, 29, 130, 0, 53],
      people: [
        [7, 5],
        [6, 6],
        [20, 3],
      ],
    }),
    /21 June/,
  ],
};
for (const [g, [bytes]] of Object.entries(saves)) writeFileSync(join(dir, g), bytes);

const need = (ok, what) => {
  if (!ok) throw new Error(what);
};
const browser = await playwright[engine].launch({ channel }),
  axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const sizes = [
  ["small phone", 320, 640, true],
  ["phone", 390, 844, true],
  ["phone on its side", 844, 390, true],
  ["tablet", 768, 1024, true],
  ["laptop", 1280, 860, false],
];

async function run([name, width, height, touch]) {
  const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: touch,
      reducedMotion: "reduce",
      ...(touch && engine !== "firefox" ? { isMobile: true } : {}),
    }),
    page = await context.newPage(),
    wrong = [];
  page.setDefaultTimeout(20000);
  page.on("pageerror", e => wrong.push("error: " + e.message));
  page.on("console", m => {
    if (
      m.type() === "error" &&
      !/status of 404|ERR_FAILED|access control checks|Failed to load resource/i.test(m.text())
    )
      wrong.push("console: " + m.text());
  });
  page.on("request", r => {
    if (!r.url().startsWith(site) && !/^(data|blob|about):/.test(r.url()))
      wrong.push("asked another site: " + r.url());
  });
  const press = a => page.locator(`#app [data-a=${a}]`).filter({ visible: true }).first().click(),
    text = () => page.locator("#app").innerText();
  const fits = async what => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    need(over <= 0, `${what} is ${over}px too wide`);
  };
  const shot = what =>
    pictures ? page.screenshot({ path: join(pictures, `${engine}-${width}-${what}.png`) }) : null;
  try {
    await page.goto(site + "/");
    await page.waitForSelector("#app .games");
    for (const g of ["p5r", "p3r", "metaphor", "p4g"]) {
      if (g !== "p5r") {
        await page.locator(`.g-${g}`).click();
        await page.waitForSelector(`html[data-game=${g}]`);
      }
      await page.waitForSelector("#app [data-a=type]");
      await fits(g + " start");
      if (saves[g]) await page.locator("#app input[type=file]").setInputFiles(join(dir, g));
      else await press("type");
      await page.locator("#app [data-a=finish]").click();
      await page.waitForSelector("#app .verdict");
      if (saves[g])
        need(
          saves[g][1].test(await page.locator(".date").getAttribute("aria-label")),
          g + " opened on the wrong day",
        );
      await fits(g + " plan");
      await shot(g + "-today");
      const was = await page.locator(".date").getAttribute("aria-label");
      await press("done");
      await page.waitForFunction(
        x => document.querySelector(".date")?.getAttribute("aria-label") !== x,
        was,
      );
      for (const t of ["people", "plan", "answers", "settings"]) {
        const tab = page.locator(`.main [data-id=${t}]`);
        if (!(await tab.isVisible())) continue;
        await tab.click();
        await fits(`${g} ${t}`);
        if (t === "answers") {
          if (await page.locator("#app main [data-a=answers].go").count())
            await page.locator("#app main [data-a=answers].go").click();
          await page.waitForSelector("#app main .person");
          need(!/Not added yet/.test(await text()), g + " has people without answers");
          await page.locator("#app main .person .name").first().click();
          await page.locator("#app main .rank button").nth(2).click();
          await fits(g + " open answer");
          await shot(g + "-answers");
        }
      }
      await page.locator(".main [data-id=today]").click();
    }
    await page.reload();
    await page.waitForSelector("#app .verdict");
    need(
      (await page.locator("html").getAttribute("data-game")) === "p4g",
      "the plan was gone after a reload",
    );
    // January
    await page.locator(".g-p5r").click();
    await page.locator(".main [data-id=settings]").click();
    await page.locator("[data-c=month]").selectOption("2017-01");
    await page.locator("[data-c=day]").selectOption("2017-01-14");
    // Replanning is debounced, and the redraw after it must not swallow a slow tap.
    const slowTap = async (id, what) => {
      // Firefox can scroll back to the box you typed in, so first be sure the menu stays on screen
      const away = () =>
        page.evaluate(id => {
          const e = document.querySelector(`.main [data-id=${id}]`),
            b = e.getBoundingClientRect(),
            off = b.top < 0 || b.bottom > innerHeight;
          if (off) e.scrollIntoView({ block: "nearest", behavior: "instant" });
          return off;
        }, id);
      for (let i = 0; i < 10 && (await away()); i++) await page.waitForTimeout(400);
      const [x, y] = await page.evaluate(id => {
        const e = document.querySelector(`.main [data-id=${id}]`);
        e.scrollIntoView({ block: "nearest", behavior: "instant" });
        const b = e.getBoundingClientRect();
        return [b.x + b.width / 2, b.y + b.height / 2];
      }, id);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.waitForTimeout(400);
      await page.mouse.up();
      await page.waitForSelector(`.main .${id}.on`, { timeout: 3000 }).catch(() => {
        throw new Error("a slow tap was lost after " + what);
      });
    };
    await slowTap("today", "changing the day");
    await page.locator(".main [data-id=settings]").click();
    await page.locator("[data-c=sessions]").fill("");
    await page.locator("[data-c=sessions]").pressSequentially("7");
    await slowTap("today", "typing a number");
    await page.locator(".main [data-id=settings]").click();
    need((await page.locator("[data-c=sessions]").inputValue()) === "7", "a typed number was lost");
    await page.locator(".main [data-id=today]").click();
    // no connection for the answers
    await page.locator(".main [data-id=answers]").click();
    await page.locator("#app main [data-a=answers]").first().click();
    await page.route("**/answers/*", r => r.abort());
    await page.locator("#app main [data-a=answers].go").click();
    await page.waitForSelector("[data-a=retry]");
    await page.unroute("**/answers/*");
    await press("retry");
    await page.waitForSelector("#app main .person");
    // delete everything
    await page.locator(".main [data-id=settings]").click();
    await press("wipe");
    await press("wipeall");
    await page.waitForSelector("#app [data-a=type]");
    need(
      (await page.evaluate(() => localStorage.length)) === 0,
      "something was left after Delete everything",
    );
    for (const [path, says] of [
      ["/about.html", /Privacy/i],
      ["/no/such/page", /nothing here/i],
    ]) {
      await page.goto(site + path);
      need(says.test(await page.locator("body").innerText()), path + " is wrong");
      await fits(path);
    }
  } catch (e) {
    if (pictures)
      await page
        .screenshot({ path: join(pictures, `${engine}-${width}-stopped.png`) })
        .catch(() => {});
    wrong.push("stopped: " + e.message.split("\n")[0]);
  }
  await context.close();
  console.log(
    `${wrong.length ? "✖" : "✔"} ${engine} ${name} (${width} wide)${wrong.map(x => "\n    " + x).join("")}`,
  );
  return wrong.length;
}
/**
 * axe-core audit. The CSP blocks injected scripts, so this context bypasses it. Contrast is disabled,
 * because axe can't measure text over animated backgrounds.
 */
async function accessibility() {
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      bypassCSP: true,
      reducedMotion: "reduce",
    }),
    page = await context.newPage(),
    wrong = [];
  const look = async what => {
    await page.addScriptTag({ content: axe });
    for (const v of await page.evaluate(async () =>
      (
        await window.axe.run(document, { rules: { "color-contrast": { enabled: false } } })
      ).violations.map(
        v => `${v.id}, ${v.nodes.length} times, like ${v.nodes[0].html.slice(0, 140)}`,
      ),
    ))
      wrong.push(`${what}: ${v}`);
  };
  try {
    await page.goto(site + "/");
    await page.waitForSelector("#app .games");
    await look("start");
    await page.locator("#app [data-a=type]").click();
    await look("setup");
    await page.locator("[data-a=finish]").click();
    await page.waitForSelector(".verdict");
    await look("today");
    for (const t of ["people", "plan", "answers", "settings"]) {
      await page.locator(`.main [data-id=${t}]`).click();
      if (t === "answers") {
        await page.locator("main [data-a=answers].go").click();
        await page.waitForSelector("main .person");
      }
      await look(t);
    }
    await page.goto(site + "/about.html");
    await look("about");
  } catch (e) {
    wrong.push("stopped: " + e.message.split("\n")[0]);
  }
  await context.close();
  const all = [...new Set(wrong)];
  console.log(
    `${all.length ? "✖" : "✔"} ${engine} accessibility${all.map(x => "\n    " + x).join("")}`,
  );
  return all.length;
}
/** What search engines and link previews read. */
async function search() {
  const get = async p => {
      const r = await fetch(site + p);
      return { code: r.status, text: await r.text() };
    },
    wrong = [],
    home = (await get("/")).text;
  const say = (ok, what) => {
    if (!ok) wrong.push(what);
  };
  say(/<title>[^<]{20,65}<\/title>/.test(home), "title");
  say(/name="description" content="[^"]{70,170}"/.test(home), "description");
  say(/rel="canonical"/.test(home), "canonical");
  say(/Content-Security-Policy/.test(home), "security rules are missing");
  for (const m of home.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      say(JSON.parse(m[1])["@context"] === "https://schema.org", "structured data");
    } catch {
      wrong.push("structured data can't be read");
    }
  }
  say(/ld\+json/.test(home), "no structured data");
  say(/Sitemap:/.test((await get("/robots.txt")).text), "robots.txt");
  const map = (await get("/sitemap.xml")).text;
  for (const [, u] of map.matchAll(/<loc>https:\/\/[^/]+([^<]*)<\/loc>/g))
    say((await get(u)).code === 200, "the sitemap lists a missing page: " + u);
  say(/<loc>/.test(map), "sitemap.xml");
  for (const p of ["/share.jpg", "/icon.png", "/icon-256.png"])
    say((await get(p)).code === 200, p + " is missing");
  say((await get("/no/such/page")).code === 404, "a missing page should say 404");
  console.log(
    `${wrong.length ? "✖" : "✔"} search and link previews${wrong.map(x => "\n    " + x).join("")}`,
  );
  return wrong.length;
}
const bad = (await Promise.all([...sizes.map(run), accessibility(), search()])).reduce(
  (a, b) => a + b,
  0,
);
await browser.close();
server?.close();
process.exit(bad ? 1 : 0);

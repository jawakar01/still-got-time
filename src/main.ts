import {
  plan,
  advance,
  gameOf,
  parseAnswers,
  targetOf,
  deadlineOf,
  weekday,
  addDays,
  type Answers,
  type Auto,
  type Link,
  type Miss,
  type Plan,
  type Save,
  type Step,
} from "./planner.ts";
import {
  games,
  blank,
  empty,
  restore,
  monthsOf,
  daysOf,
  daysLeft,
  rankOf,
  type State,
} from "./state.ts";
import { finishes, reason, storyRanks, type Opens } from "./reasons.ts";
import * as motion from "./motion.ts";
import { fromCode, toCode } from "./share.ts";
import { startCamera } from "./scan.ts";
import type { Found } from "./saves.ts";
import encodeQR from "qr";
import personas from "../data/personas.json";

/** Lets formatters and editors treat the template as HTML. It doesn't escape values: use `esc`. */
const html = (parts: TemplateStringsArray, ...values: unknown[]) =>
  String.raw({ raw: parts }, ...values);

type Tab = "today" | "people" | "plan" | "answers" | "settings";
const KEY = "still-got-time";
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const FULL: Record<string, string> = {
  Sun: "Sunday",
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
};

let st: State = restore(localStorage.getItem(KEY));
let tab: Tab = "today",
  selected = "",
  month = "",
  hangout: { id: string; at: number } | null = null;
/** Answers to the setup questions, until "Show my plan" is pressed. */
const drafts: (Save | null)[] = games.map(() => null);
/** True after "Delete everything" is pressed once, until the person makes up their mind. */
let sure = false;
let P: Plan | null = null,
  history: string[] = [],
  openRanks = new Set<string>();
/** Filled in only after "Show answers" is pressed. */
const loaded: Record<string, Answers> = {};

const app = document.getElementById("app")!;
/** Screens that replace the plan view while they are open. */
type Panel =
  | { at: "start" }
  | { at: "form"; from: "type" | "save" | "scan"; unsure?: boolean; early?: boolean }
  | { at: "send" }
  | { at: "scan" }
  | { at: "answers" };
let panel: Panel | null = null,
  notice = "";
const tauri = (window as any).__TAURI__,
  web = !tauri,
  phone = (web ? /Android|iPhone/ : /Android/).test(navigator.userAgent),
  pc = !!tauri && !phone;
// Reserves space for the Android navigation bar, see --low in style.css.
document.documentElement.classList.toggle("android", phone && !web);
/** The whole game, for dates and progress. `G` is the one the plan was made for, which may stop early. */
const whole = () => games[st.cur],
  G = () => gameOf(whole(), P),
  checking = () => panel?.at === "form";
/** The values on screen. While someone checks new ones, their old progress stays untouched. */
const S = () => (checking() ? null : st.saves[st.cur]) ?? (drafts[st.cur] ??= blank(whole())),
  ready = () => !!st.saves[st.cur] && !checking();
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const nice = (d: string) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`;
const time = (s: string) => (s === "day" ? "daytime" : "evening");
const link = (id: string) => G().links.find(l => l.id === id)!;
/** Each game has its own word: Confidant, Social Link or Bond. */
const answersName = () => `${G().bond} answers`;
/** Listing some people is a spoiler in itself, so they stay hidden until met or unlocked in Settings. */
const hidden = (l: Link) => !!l.spoiler && !st.names && !(S().ranks[l.id] > 0);
const label = (l: Link) => (hidden(l) ? `Hidden person (${l.arcana})` : l.name);
/** Story bonds follow the same rule: hidden until the day they begin. */
const shy = (a: Auto) => !!a.spoiler && !st.names && !(S().date >= (a.from ?? a.ranks[1] ?? "9"));
const autoName = (a: Auto) => (shy(a) ? `Hidden person (${a.arcana})` : a.name);
type StoryRank = ReturnType<typeof storyRanks>[number];
const storyText = (x: StoryRank) => {
  const a = G().auto.find(y => y.id === x.id),
    n = a ? autoName(a) : label(link(x.id));
  return x.from ? `${n} goes from rank ${x.from} to ${x.to}` : `${n} starts at rank ${x.to}`;
};

function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify(st));
  } catch {
    /* localStorage is full or disabled: state lasts until the app closes */
  }
}
let due = 0;
/** Plan cache, so Undo and switching games don't replan. */
const plans = new Map<string, Plan>(),
  planKey = () => G().id + JSON.stringify(S());
const keepPlan = (p: Plan) => {
  plans.set(planKey(), p);
  if (plans.size > 120) plans.delete(plans.keys().next().value!);
  return p;
};
const replan = () => {
  clearTimeout(due);
  due = 0;
  P = ready() ? (plans.get(planKey()) ?? keepPlan(plan(whole(), S()))) : null;
};
type Next = { save: Save; plan: Plan };
/**
 * The worker precomputes the plan for both "done" and "skipped". If it failed to start or the tap
 * comes first, the main thread plans synchronously.
 */
let worker: Worker | null = null,
  asked = "",
  next: { key: string; followed: Next; other: Next } | null = null;
try {
  worker = new Worker("ahead.js");
  worker.onmessage = e => {
    next = e.data;
    asked = "";
    lookAhead();
  };
  worker.onerror = () => {
    worker = null;
  };
} catch {
  worker = null;
}
function lookAhead() {
  if (!worker || asked || due || !P || P.steps.length < 2) return;
  const key = planKey();
  if (next?.key === key) return;
  asked = key;
  worker.postMessage({ key, game: whole(), save: S(), plan: P });
}
/**
 * A redraw replaces every button, and a click is lost if its target is removed between pointerdown
 * and pointerup. Redraws that no tap asked for are deferred until the pointer is released.
 */
let hands = 0,
  later = 0;
addEventListener(
  "pointerdown",
  e => {
    hands = (e.target as HTMLElement).closest?.("button") ? performance.now() + 1000 : 0;
  },
  true,
);
for (const x of ["pointerup", "pointercancel"])
  addEventListener(
    x,
    () => {
      if (hands) hands = performance.now() + 60;
    },
    true,
  );
addEventListener(
  "click",
  () => {
    hands = 0;
  },
  true,
);
const drawSoon = () => {
  clearTimeout(later);
  if (performance.now() < hands) later = window.setTimeout(drawSoon, 40);
  else draw();
};
/** Debounced: planning can take most of a second on a phone, so quick taps share one replan. */
const replanSoon = () => {
  clearTimeout(due);
  due = window.setTimeout(() => {
    replan();
    drawSoon();
  }, 150);
};
/** All progress changes go through here, because this is where the undo history is recorded. */
function edit(change: () => void, thenPlan = true) {
  history.push(JSON.stringify(st));
  if (history.length > 100) history.shift();
  change();
  if (thenPlan) replanSoon();
  store();
  drawSoon();
}

/** Failed and in-flight answer requests. A network error must not look like "no answers". */
const broken = new Set<string>();
let fetching = "";
async function loadAnswers() {
  const id = G().id;
  if (loaded[id] || !st.answers || broken.has(id) || fetching === id) return;
  fetching = id;
  try {
    const r = await fetch(`answers/${id}.txt`);
    if (!r.ok) throw new Error();
    const text = await r.text();
    if (st.answers) loaded[id] = parseAnswers(text);
  } catch {
    broken.add(id);
  }
  if (fetching === id) fetching = "";
  drawSoon();
}

const button = (
  action: string,
  text: string,
  cls = "",
  data: Record<string, string | number> = {},
  off = false,
) =>
  html`<button
    data-a="${action}"
    class="${cls}"
    ${Object.entries(data)
      .map(([k, v]) => `data-${k}="${esc(v)}"`)
      .join(" ")}
    ${off ? "disabled" : ""}
  >
    ${esc(text)}
  </button>`;
const stepper = (
  kind: "stat" | "rank",
  id: string,
  v: number,
  min: number,
  max: number,
  name: string,
) =>
  html`<div class="step">
    <button
      data-a="${kind}"
      data-id="${esc(id)}"
      data-n="-1"
      aria-label="Lower ${esc(name)}"
      ${v <= min ? "disabled" : ""}
    >
      −</button
    ><output>${v}<small>/${max}</small></output>
    <button
      data-a="${kind}"
      data-id="${esc(id)}"
      data-n="1"
      aria-label="Raise ${esc(name)}"
      ${v >= max ? "disabled" : ""}
    >
      +
    </button>
  </div>`;
const toggle = (action: string, on: boolean, text: string) =>
  html`<label class="toggle"
    ><input type="checkbox" data-c="${action}" ${on ? "checked" : ""} /> ${esc(text)}</label
  >`;
const stepTitle = (x: Step) =>
  x.kind === "link"
    ? label(link(x.id))
    : x.kind === "stat"
      ? `Raise ${x.stat}`
      : x.kind === "buffer"
        ? "Dungeon or story"
        : "Free time";
const stepDetail = (x: Step) =>
  x.kind === "link"
    ? x.up
      ? `Rank ${x.rank}`
      : "Extra hangout"
    : x.kind === "stat" && x.up
      ? `Reaches ${x.level}`
      : "";

function datePicker(s: Save): string {
  const g = whole(),
    ym = s.date.slice(0, 7);
  return html`<div class="pick">
      <label
        >Month<select data-c="month">
          ${monthsOf(g)
            .map(
              m =>
                html`<option value="${m}" ${m === ym ? "selected" : ""}>
                  ${MONTHS[+m.slice(5) - 1]}
                </option>`,
            )
            .join("")}
        </select></label
      >
      <label
        >Day<select data-c="day">
          ${daysOf(g, ym)
            .map(
              d =>
                html`<option value="${d}" ${d === s.date ? "selected" : ""}>
                  ${+d.slice(8)}
                </option>`,
            )
            .join("")}
        </select></label
      >
    </div>
    <div class="seg" role="group" aria-label="Time of day">
      ${(["day", "night"] as const)
        .map(
          x =>
            html`<button
              data-a="slot"
              data-id="${x}"
              class="${s.slot === x ? "on" : ""}"
              aria-pressed="${s.slot === x}"
            >
              ${x === "day" ? "Daytime" : "Evening"}
            </button>`,
        )
        .join("")}
    </div>`;
}
/** Today's date the way the games write it, month first. */
function calendar(s: Save): string {
  const g = G(),
    pad = (x: number) => (g.id === "metaphor" ? String(x).padStart(2, "0") : String(x)),
    left = daysLeft(g, s.date),
    wd = g.weekdays ? FULL[weekday(s.date)] : "";
  return html`<section
    class="date"
    aria-label="${nice(s.date)}, ${wd ? wd + ", " : ""}${time(s.slot)}. ${left} days left."
  >
    ${wd ? html`<span class="ghost" aria-hidden="true">${wd}</span>` : ""}
    <div class="num" aria-hidden="true">
      <span class="m">${pad(+s.date.slice(5, 7))}</span><span class="cutline"></span
      ><span class="n">${pad(+s.date.slice(8))}</span>
    </div>
    <div class="wd" aria-hidden="true">
      ${wd ? html`<b>${wd}</b>` : ""}<span>${s.slot === "day" ? "Daytime" : "Evening"}</span>
    </div>
    <p class="left" aria-hidden="true">${left} ${left === 1 ? "day" : "days"} left</p>
  </section>`;
}
/** Persona 5's look: every letter cut from a different page. Screen readers get the plain words. */
function big(text: string, look = G().id): string {
  if (look !== "p5r") return esc(text);
  let k = text.length;
  return html`<span class="sr">${esc(text)}</span
    ><span aria-hidden="true"
      >${text
        .split(" ")
        .map(
          w =>
            html`<span class="cut"
              >${[...w]
                .map(ch => {
                  k = (k * 7 + ch.charCodeAt(0)) % 997;
                  return html`<i class="c${k % 8}">${esc(ch)}</i>`;
                })
                .join("")}</span
            >`,
        )
        .join(" ")}</span
    >`;
}
const statList = () =>
  html`<div class="stats">
    ${G()
      .stats.map(
        k =>
          html`<div class="row">
            <b>${esc(k)}</b>${stepper("stat", k, S().stats[k], 1, G().statMax, k)}
          </div>`,
      )
      .join("")}
  </div>`;

const SHORT = ["Persona 5", "Persona 3", "Metaphor", "Persona 4"];
const gameTabs = () =>
  html`<nav class="games" aria-label="Game">
    ${games
      .map(
        (g, i) =>
          html`<button
            data-a="game"
            data-id="${i}"
            class="g-${g.id}"
            aria-label="${esc(g.title)}"
            ${i === st.cur ? `aria-current="true"` : ""}
          >
            <img src="logos/${g.id}.${g.id === "p4g" ? "webp" : "svg"}" alt="" />
          </button>`,
      )
      .join("")}
  </nav>`;
const CAN_OPEN = (g = G()) => g.id !== "metaphor";
interface Row {
  saved: number;
  found?: Found;
  problem?: string;
}
const slots: Record<string, { busy: boolean; rows: Row[] }> = {};
const when = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
function slotList(): string {
  const x = slots[G().id];
  if (!x || (x.busy && !x.rows.length)) return html`<p class="lead">Looking for your saves.</p>`;
  if (!x.rows.length)
    return html`<p class="lead">
      I couldn't find any ${esc(G().title)} saves on this PC. You can choose the file yourself.
    </p>`;
  return html`<p class="lead">Which one are you playing?</p>
    <div class="slots">
      ${x.rows
        .map((r, i) => {
          const f = r.found,
            no = r.problem ?? (f?.outside === "after" ? "Past the last day I can plan for." : "");
          return html`<button
            data-a="slotpick"
            data-id="${i}"
            class="slotrow"
            ${no ? "disabled" : ""}
          >
            <b
              >${
                f && f.outside !== "before"
                  ? `${nice(f.date)}, ${f.unsure ? "time not sure" : time(f.slot)}`
                  : f
                    ? "The first few days"
                    : "Can't open this one"
              }</b
            >
            <small
              >${
                f
                  ? `Level ${f.level} · ${
                      f.hours === undefined
                        ? ""
                        : `${f.hours} ${f.hours === 1 ? "hour" : "hours"} played · `
                    }`
                  : ""
              }saved
              ${esc(when(r.saved))}${no ? html`<br />${esc(no)}` : ""}</small
            >
          </button>`;
        })
        .join("")}
    </div>
    ${x.busy ? html`<p class="small">Still looking.</p>` : ""}`;
}
const fileButton = (text: string, cls = "") =>
  html`<label class="file ${cls}"
    ><input type="file" data-c="file" /><span>${esc(text)}</span></label
  >`;
const note = () => (notice ? html`<p class="notice" role="alert">${esc(notice)}</p>` : "");
/** Two ways out: back to the plan if there is one, otherwise the game tabs above are enough. */
const back = () => (st.saves[st.cur] ? button("closepanel", "Back to my plan", "quiet") : "");
/** Browsers can't scan the disk, so the web version tells people where to look. */
const FOLDERS: Record<string, [path: string, then: string]> = {
  p5r: [
    "%APPDATA%\\SEGA\\P5R\\Steam",
    'Open the folder with the long number, then "savedata". Each DATA folder is one save slot. Choose the DATA.DAT file inside.',
  ],
  p3r: [
    "%APPDATA%\\SEGA\\P3R\\Steam",
    "Open the folder with the long number. Each SaveData file is one save slot.",
  ],
  p4g: [
    "%ProgramFiles(x86)%\\Steam\\userdata",
    'Open the folder with the number, then "1113000", then "remote". Each data file, like data0001.bin, is one save slot.',
  ],
};
const aboutLink = html`<p class="small"><a href="about.html">Questions, privacy and terms</a></p>`;
const DOWNLOADS = "https://github.com/jawakar01/still-got-time/releases/latest";
function webHelp(): string {
  const f = FOLDERS[G().id];
  return `${
    f
      ? html`<details class="where">
          <summary>Where is my save?</summary>
          ${phone ? "<p>Steam keeps it on your PC, so it's easiest to open this page there.</p>" : ""}
          <ol>
            <li>On your PC, press the Windows key and R together.</li>
            <li>Paste this and press Enter:<code>${esc(f[0])}</code></li>
            <li>${esc(f[1])}</li>
          </ol>
        </details>`
      : ""
  }
    ${
      f
        ? html`<p class="small">
            Your save is read on this device and isn't uploaded anywhere. Playing on a console? Type
            it in, it takes about two minutes.
          </p>`
        : ""
    }
    ${
      /iPhone/.test(navigator.userAgent)
        ? ""
        : html`<p class="small">
            ${
              phone
                ? "There is also an Android app that works offline."
                : "The Windows app finds your Steam saves for you and works offline."
            }
            ${button("open", "Get the app", "quiet", { id: DOWNLOADS })}
          </p>`
    }`;
}
function startScreen(): string {
  const g = G(),
    open = CAN_OPEN(g),
    type = button("type", "I'll type it in myself", open || (phone && !web) ? "" : "go big");
  return html`<main class="narrow start">
    <h1>${big("Where are you?")}</h1>
    ${
      web && !st.saves[st.cur]
        ? html`<p class="lead">
            Tell me how far you are in ${esc(g.title)}. I'll tell you if you can still max everyone,
            and plan every free day you have left.
          </p>`
        : ""
    }
    ${note()}
    ${
      !st.saves[st.cur] && st.cleared[st.cur]
        ? html`<div class="notice again" role="status">
            <p>
              All clear. Now put in your real ${esc(g.title)} progress. The save file in your game
              wasn't touched.
            </p>
            ${button("unreset", "Undo")}
          </div>`
        : ""
    }
    ${
      pc && open
        ? html`<section class="card">${slotList()}</section>
            <div class="act">${fileButton("Choose a file")}${type}</div>`
        : html`${
              open
                ? ""
                : html`<p class="lead">
                    ${
                      web || !phone
                        ? "I can't open saves from this game yet, so tell me where you are. It takes about two minutes."
                        : "Scan the code from your PC, or tell me where you are."
                    }
                  </p>`
            }
            <div class="choices">
              ${phone && !web ? button("scan", "Scan from my PC", "go big") : ""}${
                open ? fileButton("Open a save file", phone && !web ? "" : "go big") : ""
              }${type}${phone && web ? button("scan", "Scan from my PC") : ""}
            </div>
            ${
              web
                ? webHelp()
                : phone
                  ? html`<p class="small">
                      To scan, open Still Got Time on your PC and choose "Send to my
                      phone".${open ? " Playing on a console? Type it in, it takes about two minutes." : ""}
                    </p>`
                  : ""
            }`
    }
    ${
      back() ||
      html`<section class="card">
        <h2>Only want the ${answersName()}?</h2>
        <p>You don't need a save or a date for those.</p>
        ${button("justanswers", `Show me the ${answersName()}`)}
      </section>`
    }${web ? aboutLink : ""}
    <p class="small">Unofficial fan project. Not connected to Atlus or Sega.</p>
  </main>`;
}
function sendScreen(): string {
  const s = S();
  let code = "";
  try {
    code = encodeQR(toCode(whole(), s), "svg", { ecc: "medium", border: 3 });
  } catch {
    /* handled below */
  }
  return html`<main class="narrow send">
    <h1>${big("Send to my phone")}</h1>
    ${
      code
        ? html`<div class="code" role="img" aria-label="Code to scan with your phone">${code}</div>`
        : "<p>Something went wrong making the code. Go back and try again.</p>"
    }
    <ol class="lead">
      <li>Open Still Got Time on your phone.</li>
      <li>Tap "Scan from my PC".</li>
      <li>Point it at this code.</li>
    </ol>
    <p>
      It sends ${nice(s.date)}, ${time(s.slot)}, with your stats and ranks. Not your name, and not
      your save.
    </p>
    <p class="small">
      After that, your PC and phone don't update each other. Tap "Done, next slot" on your phone as
      you play, or scan a new code.
    </p>
    ${back()}
  </main>`;
}
const scanScreen = () =>
  html`<main class="narrow scanning">
    <h1>${big("Scan from my PC")}</h1>
    <p class="lead">On your PC, choose "Send to my phone", then point the camera at the code.</p>
    <div class="cam"><video playsinline muted aria-label="Camera"></video></div>
    <div id="scannote" aria-live="polite">${note()}</div>
    ${button("start", "Go back")}
  </main>`;
function setupScreen(): string {
  const p = panel?.at === "form" ? panel : null,
    loaded = !!p && p.from !== "type",
    old = st.saves[st.cur];
  const g = G(),
    s = S(),
    around = g.links.filter(l => l.start <= s.date || s.ranks[l.id] > 0),
    later = g.links.length - around.length;
  return html`<main class="narrow">
    <h1>${big(loaded ? "Does this look right?" : "Where are you?")}</h1>
    <p class="lead">
      ${
        loaded
          ? "Fix anything that's off. This only changes the plan, never your save."
          : `Copy these from ${esc(g.title)}. I'll tell you if you can still max everyone, and what to do next.`
      }
    </p>
    ${
      p?.early
        ? html`<p class="notice">
            Your save is from before the first free day, so the plan starts on ${nice(g.start)}.
          </p>`
        : p?.unsure
          ? html`<p class="notice">
              I'm not certain I read the date and time right. Please check them.
            </p>`
          : ""
    }
    ${
      old
        ? html`<p class="notice">
            This replaces the progress you have here now: ${nice(old.date)}, ${time(old.slot)}.
          </p>`
        : ""
    }
    <section class="card">
      <h2>Today's date</h2>
      ${datePicker(s)}
    </section>
    <section class="card">
      <h2>Your stats</h2>
      ${statList()}
    </section>
    <section class="card">
      <h2>Your ranks</h2>
      ${
        around.length
          ? around
              .map(
                l =>
                  html`<div class="row">
                    <span><b>${esc(label(l))}</b><small>${esc(l.arcana)}</small></span
                    >${stepper("rank", l.id, rankOf(s, l), 0, targetOf(g, l), label(l))}
                  </div>`,
              )
              .join("")
          : html`<p>Nobody to add yet.</p>`
      }
      ${later ? html`<p class="small">${later} more show up later in the game.</p>` : ""}
    </section>
    <div class="sticky">
      ${button("finish", old ? "Replace my progress" : "Show my plan", "go big")}
    </div>
    ${old ? button("closepanel", "Keep what I have") : button("start", "Go back")}
    <p class="small">Unofficial fan project. Not connected to Atlus or Sega.</p>
  </main>`;
}

const listed = (xs: string[]) =>
  xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** One or two plain sentences on why this step comes now. */
function why(p: Plan): string {
  const x = p.steps[0],
    r = reason(G(), S(), p),
    ranks = (xs: Opens[]) =>
      listed([
        ...xs.slice(0, 3).map(o => `rank ${o.rank} with ${label(link(o.id))}`),
        ...(xs.length > 3 ? [`${xs.length - 3} more`] : []),
      ]);
  if (x.kind === "free") return "The plan doesn't need this slot, so it's yours.";
  if (r?.kind === "stat" && x.kind === "stat")
    return `You need ${x.stat} ${r.level} for ${ranks(r.who)}. ${
      r.more
        ? `After this, ${count(r.more, "more session")} ${r.more === 1 ? "gets" : "get"} you there by ${nice(r.by)}.`
        : "This gets you there."
    }`;
  if (r?.kind !== "link" || x.kind !== "link") return "";
  const opens = r.opens
    .map(o => ` ${o.at === x.rank ? "This rank" : `Rank ${o.at}`} also opens ${ranks([o])}.`)
    .join("");
  return (
    (x.up ? "" : `You won't rank up this time, but it counts towards rank ${x.rank}. `) +
    (r.short
      ? "I couldn't fit in all their ranks, but this still gets you closer."
      : !r.more
        ? "This finishes them."
        : `They need ${count(r.more, "more hangout")} after this, and there ${r.days === 1 ? "is" : "are"} ${count(r.days, "day")} left to do it, up to ${nice(r.last)}.`) +
    opens
  );
}
function comingUp(p: Plan): string {
  const x = p.steps[0],
    on = (y: Step) =>
      y.date === x.date
        ? "This evening"
        : `${G().weekdays ? `${weekday(y.date)} ` : ""}${nice(y.date)}, ${time(y.slot)}`;
  return p.steps.length < 2
    ? ""
    : html`<div class="soon">
        <h3>After this</h3>
        <ol>
          ${p.steps
            .slice(1, 5)
            .map(
              y =>
                html`<li class="${y.kind}">
                  <small>${on(y)}</small
                  ><b>${esc(stepTitle(y))}</b
                  >${stepDetail(y) ? html` <span>${esc(stepDetail(y))}</span>` : ""}
                </li>`,
            )
            .join("")}
        </ol>
      </div>`;
}
/** Every month on one line: what has gone, today, who gets finished when, and the last days to see people. */
function yearStrip(p: Plan): string {
  const g = G(),
    s = S(),
    ends = finishes(g, p),
    done = g.links.filter(l => rankOf(s, l) >= targetOf(g, l)).length,
    now = s.date.slice(0, 7),
    at = (d: string) => `left:${(((+d.slice(8) - 0.5) / 31) * 100).toFixed(1)}%`;
  // Someone who only leaves in the game's last two weeks is no warning, that is just the end.
  const last = new Map<string, string[]>();
  for (const e of ends) {
    const l = link(e.id);
    const stop = (d: string, who: string) => last.set(d, [...(last.get(d) ?? []), who]);
    if (l.deadline && l.deadline < addDays(g.end, -14)) stop(l.deadline, label(l));
    for (const q of l.gates)
      if (q.by && rankOf(s, l) < q.rank && targetOf(g, l) > q.rank)
        stop(q.by, `rank ${q.rank} with ${label(l)}`);
  }
  return html`<section class="card year">
    <h2>The rest of your game</h2>
    <p>
      ${done ? `${done} of ${g.links.length} finished so far. ` : ""}${
        ends.length
          ? "Names are on the day the plan finishes them, stats on the day they go up."
          : done === g.links.length
            ? "Nobody left to see."
            : "There isn't time to finish anyone else."
      }
    </p>
    <ol>
      ${monthsOf(g)
        .map(m => {
          const gone = m < now,
            mine = ends.filter(e => e.date.startsWith(m)),
            stops = [...last].filter(([d]) => d.startsWith(m)).sort(([a], [b]) => (a < b ? -1 : 1));
          const rows = [
            ...mine.map(e => ({
              d: e.date,
              html: html`<li><b>${+e.date.slice(8)}</b> ${esc(label(link(e.id)))}</li>`,
            })),
            ...p.steps.flatMap(x =>
              x.kind === "stat" && x.up && x.date.startsWith(m)
                ? [
                    {
                      d: x.date,
                      html: html`<li class="stat">
                        <b>${+x.date.slice(8)}</b> ${esc(x.stat)} ${x.level}
                      </li>`,
                    },
                  ]
                : [],
            ),
            ...stops.map(([d, who]) => ({
              d,
              html: html`<li class="stop">
                <b>${+d.slice(8)}</b> Last day for ${esc(listed(who))}
              </li>`,
            })),
          ].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
          return html`<li class="${gone ? "gone" : m === now ? "now" : ""}">
            <h3>${MONTHS[+m.slice(5) - 1]}</h3>
            <div
              class="line-of"
              aria-hidden="true"
              style="--f:${gone ? 100 : m === now ? ((+s.date.slice(8) - 0.5) / 31) * 100 : 0}%"
            >
              ${mine.map(e => html`<i class="end" style="${at(e.date)}"></i>`).join("")}
              ${stops.map(([d]) => html`<i class="stop" style="${at(d)}"></i>`).join("")}
              ${m === now ? html`<i class="here" style="${at(s.date)}"></i>` : ""}
            </div>
            ${m === now ? html`<p class="today">Today, ${nice(s.date)}</p>` : ""}
            ${
              rows.length
                ? html`<ul>
                    ${rows.map(r => r.html).join("")}
                  </ul>`
                : ""
            }
          </li>`;
        })
        .join("")}
    </ol>
  </section>`;
}

/** Name, level, how to make it, and what has to happen first ("max": this bond at rank 10). */
type Persona = [string, number, string, string?];
const ofArcana = (arcana: string) =>
  (personas as unknown as Record<string, Record<string, Persona[]>>)[G().id]?.[arcana] ?? [];
const an = (word: string) => `${/^[AEIOU]/.test(word) ? "an" : "a"} ${word}`;
const carry = (l: Link) => {
  const few = ofArcana(l.arcana)
    .filter(p => !p[3])
    .slice(0, 3)
    .map(p => p[0]);
  return hidden(l) || l.noPersona || !few.length
    ? ""
    : html`<p class="small">
        Carry ${an(l.arcana)} Persona, like ${esc(few.slice(0, -1).join(", "))} or
        ${esc(few.at(-1))}.
      </p>`;
};
const reward = (arcana: string) => {
  const p = ofArcana(arcana).find(x => x[3] === "max");
  return p ? html`<p>Rank 10 lets you make ${esc(p[0])}, level ${p[1]}.</p>` : "";
};
/** Every Persona that matches someone, lowest level first, with an easy way to make each. */
function bring(l: Link): string {
  const all = ofArcana(l.arcana),
    key = `bring:${l.id}`,
    on = openRanks.has(key);
  if (!all.length) return "";
  return html`<div class="rank">
    <button data-a="who" data-id="${key}" aria-expanded="${on}">${esc(l.arcana)} Personas</button>${
      !on
        ? ""
        : html`<p>
              ${
                l.noPersona
                  ? "A matching Persona isn't needed here. Their ranks don't come from points."
                  : `Have one of these with you when you meet ${esc(l.name)}, and good answers count for more. The level doesn't matter, so the easiest one will do.`
              }
            </p>
            <ul class="makes">
              ${all
                .map(
                  ([n, level, how, when]) =>
                    html`<li>
                      <b>${esc(n)}</b> <span>level ${level}</span
                      ><small
                        >${esc(how.replace(/^s/, "S").replace(/^e/, "E").replace(/^y/, "Y"))}${
                          when
                            ? `. Only ${esc(when === "max" ? "after this bond is at rank 10" : when)}`
                            : ""
                        }</small
                      >
                    </li>`,
                )
                .join("")}
            </ul>
            <p class="small">
              You can only make a Persona up to your own level. Paid extra Personas are left out,
              but they count too.${G().id === "p4g" ? " Special ones open on 20 July." : ""}
            </p>
            ${reward(l.arcana)}`
    }
  </div>`;
}

/** The next ranks that need no free time, so nobody spends a day trying to get them. */
function storyNote(): string {
  const s = S(),
    next = storyRanks(G()).filter(x => x.date >= s.date),
    same = next.filter(x => x.date === next[0].date);
  return next.length
    ? html`<p class="notice auto">
        Happens by itself ${next[0].date === s.date ? "today" : `on ${nice(next[0].date)}`}:
        ${esc(listed(same.map(storyText)))}.
      </p>`
    : "";
}
/** Bonds that rank up without using free time. A few of them still have answers. */
function storyList(all?: Answers): string {
  const g = G(),
    has = !!st.saves[st.cur],
    now = S().date;
  return html`<h3 ${all ? `role="heading" aria-level="2"` : ""}>
      No free time needed <span>${g.auto.length}</span>
    </h3>
    <p class="small">
      ${
        G().id === "p3r"
          ? "The story raises these for you."
          : "The story raises most of these for you. Tap one to see if it needs anything."
      }
    </p>
    ${g.auto
      .map(a => {
        const key = `auto:${a.id}`,
          open = openRanks.has(key),
          rows = Object.entries(a.ranks),
          next = rows.find(([, w]) => w > now && w[0] < "A");
        return html`<div class="person ${open ? "open" : ""}">
          <button class="name" data-a="who" data-id="${key}" aria-expanded="${open}">
            <b>${esc(autoName(a))}</b
            ><small
              >${esc(a.arcana)}${has && next ? ` · rank ${next[0]} on ${nice(next[1])}` : ""}</small
            >
          </button>
          ${
            !open
              ? ""
              : html`<div class="more">
                  ${
                    shy(a)
                      ? html`<p>${UNHIDE}</p>`
                      : `${
                          rows.length
                            ? html`<ul class="dates">
                                ${rows
                                  .map(
                                    ([k, w], i) =>
                                      html`<li>
                                        <b>${i ? `Rank ${rows[i - 1][0]} to ${k}` : `Rank ${k}`}</b>
                                        ${esc(w[0] < "A" ? nice(w) : w)}
                                      </li>`,
                                  )
                                  .join("")}
                              </ul>`
                            : ""
                        }${a.note ? html`<p>${esc(a.note)}</p>` : ""}${reward(a.arcana)}${
                          all?.[a.id] ? answerList(a.id, all[a.id]) : ""
                        }${
                          !all && rows.some(([, w]) => / with [A-Z][^\d]*$/.test(w))
                            ? html`<p>The ${answersName()} screen has the steps for each one.</p>`
                            : ""
                        }`
                  }
                </div>`
          }
        </div>`;
      })
      .join("")}`;
}

function today(p: Plan): string {
  const g = G(),
    s = S(),
    total = g.links.length,
    n = p.misses.length,
    sure = p.misses.filter(m => m.certain).length,
    x = p.steps[0];
  const spare = p.steps.filter(y => y.kind === "free").length;
  const sub = p.ok
    ? `Everyone fits by ${nice(g.end)}${
        spare
          ? `, with ${spare} free ${spare === 1 ? "slot" : "slots"} to spare`
          : ", but it's tight"
      }.`
    : [
        sure ? `${sure} can't be done any more.` : "",
        n - sure ? `I couldn't fit ${n - sure} ${sure ? "others " : ""}in.` : "",
      ]
        .filter(Boolean)
        .join(" ");
  // Some games stop early unless one person is far enough along. Say so while it still matters.
  const e = whole().early,
    key = e && link(e.id),
    extra =
      e && key && s.date < e.open && rankOf(s, key) < e.rank
        ? `${MONTHS[+e.open.slice(5, 7) - 1]} only opens if ${label(key)} is at rank ${e.rank} by ${nice(deadlineOf(g, key))}. ${
            p.early ? `This plan stops on ${nice(e.end)} without it.` : "This plan gets you there."
          }`
        : "";
  const same = x && x.date === s.date && x.slot === s.slot;
  return html`<div class="hero">
      ${calendar(s)}
      <section class="verdict">
        <h1 aria-live="polite">
          ${big(p.ok ? "Yes, you can still max everyone" : `You can still max ${total - n} of ${total}`)}
        </h1>
        <p class="lead">${sub}</p>
        ${extra ? html`<p>${esc(extra)}</p>` : ""}
        <div class="again">
          <p>Wrong save, or just testing?</p>
          ${button("reset", "Start over", "big")}
        </div>
        <div class="next">
          <div class="step-now">
            ${
              !x
                ? html`<h2>That's the last day</h2>
                    <p>Nothing left to plan. Nice run.</p>`
                : html`<p class="when">
                      ${same ? "Do this now" : `Your next free time: ${nice(x.date)}, ${time(x.slot)}`}
                    </p>
                    <h2 class="${x.kind}">${esc(stepTitle(x))}</h2>
                    ${stepDetail(x) ? html`<p class="lead">${esc(stepDetail(x))}</p>` : ""}
                    ${why(p) ? html`<p class="why">${esc(why(p))}</p>` : ""}
                    ${
                      x.kind === "link" && !hidden(link(x.id)) && link(x.id).note
                        ? html`<p class="small">${esc(link(x.id).note)}</p>`
                        : ""
                    }${x.kind === "link" ? carry(link(x.id)) : ""}
                    ${
                      x.kind === "buffer"
                        ? html`<p class="small">
                            Time set aside for dungeons. If you don't need it, see a friend instead.
                          </p>`
                        : ""
                    }
                    ${x.kind === "link" ? button("hangout", "I'm meeting them now", "", { id: x.id }) : ""}
                    <div class="act">
                      ${button("done", "Done, next slot", "go", {}, p.steps.length < 2)}
                      ${button("skip", "I did something else", "", {}, p.steps.length < 2)}
                    </div>`
            }
          </div>
          ${x ? comingUp(p) : ""}
        </div>
        ${storyNote()}
        ${button("undo", "Undo", "quiet undo", {}, !history.length)}${
          phone ? "" : button("send", "Send to my phone", "quiet undo")
        }${button("start", phone ? "Scan or load again" : "Load a newer save", "quiet undo")}
      </section>
    </div>
    ${yearStrip(p)}`;
}

function waiting(l: Link, r: number, s: Save): string {
  const q = l.gates.find(
    y =>
      y.rank > r &&
      !y.slot &&
      !y.closed &&
      (y.stat
        ? s.stats[y.stat] < y.level!
        : y.from
          ? s.date < y.from
          : rankOf(s, link(y.link!)) < y.min!),
  );
  if (s.date < l.start) return `Shows up on ${nice(l.start)}`;
  if (!q) return "";
  return `Rank ${q.rank} needs ${
    q.stat
      ? `${q.stat} ${q.level}`
      : q.from
        ? `${nice(q.from)} or later`
        : `${label(link(q.link!))} at rank ${q.min}`
  }`;
}
const byItself = (l: Link) => `Rank 1 happens by itself on ${nice(l.start)}.`;
function person(l: Link, miss?: Miss, doneBy?: string): string {
  const now = l.when?.find(w => w.from !== w.to && S().date >= w.from && S().date <= w.to),
    exact = now?.dates
      ?.split(" ")
      .filter(d => d >= S().date.slice(5))
      .slice(0, 5)
      .map(d => nice(`2000-${d}`));
  const g = G(),
    s = S(),
    r = rankOf(s, l),
    t = targetOf(g, l),
    open = selected === l.id,
    fav = !!s.favs?.includes(l.id),
    wait = r < t ? waiting(l, r, s) : "";
  const set =
      exact ??
      (now && !now.days
        ? []
        : !l.days &&
          (l.when ?? [])
            .filter(w => w.to >= s.date)
            .slice(0, 5)
            .map(w => nice(w.from))),
    soon = l.gates.find(q => q.by && q.rank > r && t > q.rank && s.date <= q.by);
  const about = !g.weekdays
    ? ""
    : set
      ? set.length
        ? `Next around: ${set.join(", ")}.`
        : now
          ? "Not around right now."
          : ""
      : `Around: ${(now?.days ?? l.days).replaceAll(" ", ", ").replace(/^all$/, "any day")}, ${
          l.slot === "any" ? "any time" : time(l.slot)
        }.`;
  return html`<div class="person ${open ? "open" : ""}">
    <button class="name" data-a="select" data-id="${l.id}" aria-expanded="${open}">
      <b>${esc(label(l))}${fav ? html` <em>Must finish</em>` : ""}</b>
      <small
        >${[
          esc(l.arcana),
          r < t && l.deadline ? `finish by ${nice(deadlineOf(g, l))}` : "",
          soon ? `rank ${soon.rank} by ${nice(soon.by!)}` : "",
          doneBy && !miss ? `planned for ${nice(doneBy)}` : "",
          esc(wait),
        ]
          .filter(Boolean)
          .join(" · ")}</small
      >
      ${miss ? html`<small class="bad">${esc(miss.why)}. Gets to rank ${miss.reached}.</small>` : ""}</button
    >${stepper("rank", l.id, r, 0, t, label(l))}
    ${
      open
        ? html`<div class="more">
            ${
              hidden(l)
                ? html`<p>Turn on names in Settings to see more.</p>`
                : html`<p>${esc(about)}${l.rain === "no" ? " Not when it rains." : ""}</p>
                    ${l.freeFirst ? html`<p>${byItself(l)}</p>` : ""}
                    ${l.note ? html`<p>${esc(l.note)}</p>` : ""}
                    ${
                      l.steps
                        ? html`<ol>
                            ${l.steps.map(x => html`<li>${esc(x)}</li>`).join("")}
                          </ol>`
                        : ""
                    }
                    ${l.check ? html`<p><b>Not sure:</b> ${esc(l.check)}</p>` : ""} ${bring(l)}`
            }
            ${button("fav", fav ? "Stop putting them first" : "Must finish this person", "", { id: l.id })}
            ${button("days", "See their days", "narrowonly", { id: l.id })}
          </div>`
        : ""
    }
  </div>`;
}
function people(p: Plan): string {
  const g = G(),
    s = S(),
    last: Record<string, string> = {},
    first: Record<string, number> = {};
  p.steps.forEach((x, i) => {
    if (x.kind === "link") {
      last[x.id] = x.date;
      first[x.id] ??= i;
    }
  });
  const done = g.links.filter(l => rankOf(s, l) >= targetOf(g, l)),
    miss = g.links.filter(l => p.misses.some(m => m.id === l.id));
  const rest = g.links
    .filter(l => !done.includes(l) && !miss.includes(l))
    .sort((a, b) => (first[a.id] ?? 1e9) - (first[b.id] ?? 1e9));
  // "First" means the plan sees them within the next two weeks or so
  const soon = rest.filter(l => (first[l.id] ?? 1e9) < 28),
    later = rest.filter(l => !soon.includes(l));
  const group = (title: string, ls: Link[], note = "") =>
    ls.length
      ? html`<h3>${title} <span>${ls.length}</span></h3>
          ${note ? html`<p class="small">${note}</p>` : ""}${ls
            .map(l =>
              person(
                l,
                p.misses.find(m => m.id === l.id),
                last[l.id],
              ),
            )
            .join("")}`
      : "";
  return html`<h2>Who's left</h2>
    ${group("Do these first", soon)} ${group("Can wait", later)}
    ${group("Can't finish in time", miss, 'Is one of these your favourite? Tap them and choose "Must finish this person".')}
    ${group("Done", done)} ${storyList()}`;
}
function planView(p: Plan): string {
  const g = G(),
    months = [...new Set(p.steps.map(x => x.date.slice(0, 7)))];
  if (!months.length)
    return html`<h2>The plan</h2>
      <p>No days left to plan.</p>`;
  if (!months.includes(month)) month = months[0];
  const at = months.indexOf(month),
    by = new Map<string, Record<string, Step>>();
  for (const x of p.steps)
    if (x.date.startsWith(month)) by.set(x.date, { ...by.get(x.date), [x.slot]: x });
  const story = storyRanks(g).filter(x => x.date.startsWith(month) && x.date >= S().date),
    days = [...new Set([...by.keys(), ...story.map(x => x.date)])].sort();
  const cell = (x?: Step) =>
    !x
      ? html`<div class="none">Busy</div>`
      : html`<div class="${x.kind}${x.kind === "link" && x.id === selected ? " hit" : ""}">
          ${esc(stepTitle(x))}${stepDetail(x) ? html`<small>${esc(stepDetail(x))}</small>` : ""}
        </div>`;
  return html`<div class="planhead">
      <h2>${MONTHS[+month.slice(5) - 1]}</h2>
      <div>
        ${button("month", "Earlier", "", { id: months[at - 1] ?? "" }, at === 0)}
        ${button("month", "Later", "", { id: months[at + 1] ?? "" }, at === months.length - 1)}
      </div>
    </div>
    ${
      selected
        ? html`<p class="small">
            Showing ${esc(label(link(selected)))}'s days, highlighted.
            ${button("select", "Clear", "quiet", { id: selected })}
          </p>`
        : ""
    }
    <div class="d head">
      <b>Day</b>
      <div>Daytime</div>
      <div>Evening</div>
    </div>
    ${days
      .map(d => {
        const z = by.get(d),
          up = story.filter(x => x.date === d);
        return html`<div class="d">
          <b>${+d.slice(8)}${g.weekdays ? html`<small>${weekday(d)}</small>` : ""}</b
          >${z ? cell(z.day) + cell(z.night) : ""}${
            up.length
              ? html`<div class="auto">By itself: ${esc(listed(up.map(storyText)))}</div>`
              : ""
          }
        </div>`;
      })
      .join("")}`;
}

const POINTS = {
  p5r: "Points assume you carry a Persona that matches the person.",
  p3r: "Points, where listed, assume you carry a matching Persona.",
  metaphor: "In this game answers never change your bond rank. Good ones only give bonus MAG.",
  p4g: "Points are music notes without a matching Persona. Carry one that matches the person and you get half as many again.",
} as Record<string, string>;
function option(text: string): string {
  // "+3 ? say this" -> points, "not confirmed" flag and text
  const m = /^(\+\d+)? ?(\?)? ?(.*)$/.exec(text)!,
    t = m[3] === "any" ? "Any answer works" : m[3];
  const two = esc(t[0].toUpperCase() + t.slice(1)).replace(
    /\. (?=(Daisuke|Ayane|Friends|Romance): )/g,
    ".<br>",
  ); // one line for each way it can go
  return `${two}${
    m[1] ? html` <b class="pts">${m[1]}${G().id === "metaphor" ? " MAG" : ""}</b>` : ""
  }${m[2] ? " <small>not confirmed</small>" : ""}`;
}
const waitingFor = () =>
  broken.has(G().id)
    ? html`<p role="alert">I couldn't load the answers. Check your connection.</p>
        ${button("retry", "Try again", "big")}`
    : "<p>Loading.</p>";
const missing = () =>
  html`<p>Not added yet. ${button("open", "See the full guide", "quiet", { id: G().guide })}</p>`;
const UNHIDE = `Turn on "Show everyone's name" to see this person.`;
const namesToggle = () =>
  toggle("names", st.names, "Show everyone's name, even people I haven't met");
/** Every rank of one person, opened one at a time. */
const answerList = (id: string, a: Answers[string]) => `${Array.from(
  { length: G().maxRank },
  (_, i) => i + 1,
)
  .map(k => {
    const key = `${id}:${k}`,
      on = openRanks.has(key),
      l = k === 1 && G().links.find(x => x.id === id && x.freeFirst);
    return html`<div class="rank">
      <button data-a="who" data-id="${key}" aria-expanded="${on}">Rank ${k}</button>${
        !on
          ? ""
          : `${l ? html`<p class="small">${byItself(l)}</p>` : ""}${
              !a.ranks[k]
                ? missing()
                : html`<ol>
                    ${a.ranks[k].map(x => html`<li>${option(x)}</li>`).join("")}
                  </ol>`
            }`
      }
    </div>`;
  })
  .join("")}
  ${a.source ? button("open", "Where this came from", "quiet", { id: a.source }) : ""}`;
/** Works with or without a save. Without one there is just nothing to say about where you are. */
function answersView(): string {
  const g = G(),
    has = !!st.saves[st.cur];
  if (!st.answers)
    return html`<div class="narrow">
      <h1>${big(`${answersName()} are hidden`)}</h1>
      <p class="lead">Some people like to choose for themselves. The plan works either way.</p>
      <p>If you want to know the best thing to say at each rank, turn them on here.</p>
      ${button("answers", `Show ${answersName()}`, "go big")}
    </div>`;
  const all = loaded[g.id];
  return html`<div class="narrow">
    <div class="planhead">
      <h1>${big(answersName())}</h1>
      ${button("answers", "Hide answers")}
    </div>
    <p class="small">${POINTS[g.id]} Tap a person, then a rank.</p>
    ${namesToggle()}
    ${
      !all
        ? waitingFor()
        : g.links
            .map(l => {
              const a = all[l.id],
                r = rankOf(S(), l),
                open = openRanks.has(l.id);
              return html`<div class="person">
                <button class="name" data-a="who" data-id="${l.id}" aria-expanded="${open}">
                  <b>${esc(label(l))}</b
                  ><small
                    >${
                      hidden(l)
                        ? esc(l.arcana)
                        : !a
                          ? "Not added yet"
                          : has
                            ? `You're at rank ${r}`
                            : esc(l.arcana)
                    }</small
                  >
                </button>
                ${
                  !open
                    ? ""
                    : html`<div class="more">
                        ${
                          hidden(l)
                            ? html`<p>${UNHIDE}</p>`
                            : `${bring(l)}${!a ? missing() : answerList(l.id, a)}`
                        }
                      </div>`
                }
              </div>`;
            })
            .join("") + storyList(all)
    }
  </div>`;
}
function hangoutView(): string {
  const l = link(hangout!.id),
    r = rankOf(S(), l),
    to = r + 1,
    list = st.answers ? loaded[G().id]?.[l.id]?.ranks[to] : undefined,
    at = Math.min(hangout!.at, (list?.length ?? 1) - 1),
    hide = hidden(l);
  const need = l.gates
    .filter(q => q.rank === to && !q.closed)
    .map(q =>
      q.slot
        ? `to go in the ${time(q.slot)}`
        : q.stat
          ? `${q.stat} ${q.level}`
          : q.from
            ? `${nice(q.from)} or later`
            : `${label(link(q.link!))} at rank ${q.min}`,
    );
  return html`<main class="hang">
    <div class="planhead">
      <div>
        <h2>${esc(label(l))}</h2>
        <p>Rank ${r} to ${to}</p>
        ${carry(l)}
      </div>
      ${button("leave", "Close")}
    </div>
    <div class="say">
      ${
        !st.answers
          ? html`${
                need.length
                  ? html`<p class="lead">You need ${esc(need.join(" and "))}.</p>`
                  : html`<p class="lead">Nothing special needed for this rank.</p>`
              }
              <p>${answersName()} are hidden.</p>
              ${button("answers", `Show ${answersName()}`, "big")}`
          : hide || !list
            ? hide
              ? "<p>Turn on names in Settings to see this person.</p>"
              : loaded[G().id]
                ? missing()
                : waitingFor()
            : html`<p class="when">Question ${at + 1} of ${list.length}</p>
                <p class="line">${option(list[at])}</p>
                <div class="act">
                  ${button("prev", "Back", "", {}, at === 0)}
                  ${button("nextq", "Next question", "go big", {}, at >= list.length - 1)}
                </div>`
      }
    </div>
    <div class="act">
      ${button("ranked", "We ranked up", "go big", { id: l.id }, r >= targetOf(G(), l))}
      ${button("norank", "No rank up this time", "", { id: l.id })}
    </div>
  </main>`;
}
function settings(): string {
  const s = S(),
    g = G();
  const pace = [
    [0, "Every hangout ranks up"],
    [6, "Best answers, matching Persona"],
    [3, "Good answers"],
    [2, "Mixed answers"],
    [1, "Every rank takes two hangouts"],
  ] as [number, string][];
  return html`<div class="narrow">
    <h1>${big("Settings")}</h1>
    <section class="card">
      <h2>Today's date</h2>
      ${datePicker(s)}
    </section>
    <section class="card">
      <h2>Your stats</h2>
      ${statList()}
    </section>
    <section class="card">
      <h2>Your progress</h2>
      <p class="small">
        ${
          phone
            ? "Bring it over from your PC, or open a save again."
            : "Load a newer save, or take your plan to your phone."
        }
      </p>
      <div class="act">
        ${button("start", phone ? "Scan or load again" : "Load a newer save")}${
          phone ? "" : button("send", "Send to my phone")
        }
      </div>
      <h3>Just testing, or typed something wrong?</h3>
      <p class="small">
        This clears your ${esc(g.title)} date, stats and ranks from this app, so you can put in the
        real ones. The save file in your game stays as it is. You can undo it.
      </p>
      ${button("reset", "Start over", "big")}
    </section>
    <section class="card">
      <h2>Spoilers</h2>
      ${namesToggle()}${toggle("answers", st.answers, `Show ${answersName()}`)}
    </section>
    <section class="card">
      <h2>What the plan assumes</h2>
      <p class="small">These are estimates. Change them to match how you play.</p>
      <label
        >How hangouts go<select data-c="pace">
          ${pace
            .map(
              ([v, t]) =>
                html`<option value="${v}" ${v === s.pace ? "selected" : ""}>${t}</option>`,
            )
            .join("")}
        </select></label
      >
      <label
        >Study sessions to raise a stat once<input
          data-c="sessions"
          type="number"
          inputmode="numeric"
          min="1"
          max="20"
          value="${s.statSessions}"
      /></label>
      <label
        >Free time lost to dungeons, in percent<input
          data-c="reserve"
          type="number"
          inputmode="numeric"
          min="0"
          max="60"
          value="${s.reserve}"
      /></label>
      <h3>Days I can't use</h3>
      ${
        s.blocked
          .map(
            b =>
              html`<div class="row">
                <span>${b.split("..").map(nice).join(" to ")}</span
                >${button("unblock", "Remove", "", { id: b })}
              </div>`,
          )
          .join("") || html`<p class="small">None. Story days and exams are already left out.</p>`
      }
      ${button("block", `Block ${nice(s.date)}`)}
    </section>
    <section class="card">
      <h2>Delete everything</h2>
      <p class="small">
        Clears all four games and your settings from this ${web ? "browser" : "app"}, including what
        Start over keeps for Undo. The saves in your games stay as they are.
      </p>
      ${
        sure
          ? html`<p role="alert"><b>This can't be undone.</b></p>
              <div class="act">
                ${button("wipeall", "Yes, delete it all", "go")} ${button("keep", "Keep it")}
              </div>`
          : button("wipe", "Delete everything")
      }
    </section>
    <section class="card about">
      <h2>About</h2>
      <p>
        Still Got Time is a free fan project. It is not connected to Atlus or Sega. It works
        offline, and nothing you enter leaves this device.
      </p>
      <p>
        Requirements and answers are checked against RPG Site, with Inverse, ClutchPoints and
        HayateButler's Steam guide. Dates and free time come from the Megami Tensei Wiki. Persona 5
        Royal's January days come from gamekimagure.work, checked against Samurai Gamers, TheGamer
        and kamigame. A plan is an estimate, not the game's own maths.
      </p>
      <p>
        The looks are my own tribute to each game's menus, drawn from scratch, except the four game
        logos, which belong to Atlus and Sega. Fonts: Anton, Bowlby One, Barlow, Montserrat,
        Playfair Display SC and Spectral, under the SIL Open Font License.
      </p>
      <p>
        Reading saves is built on Persona Save Lab by Luckyseer, and codes use qr by Paul Miller,
        both under the MIT licence.
      </p>
      ${web ? aboutLink : ""}
    </section>
  </div>`;
}

const ORDER = [
  "scan",
  "start",
  "setup",
  "today",
  "people",
  "plan",
  "answers",
  "settings",
  "send",
  "hangout",
];
const TABS: [Tab, string][] = [
  ["today", "Today"],
  ["people", "People"],
  ["plan", "Plan"],
  ["answers", "Answers"],
  ["settings", "Settings"],
];
let shown = "";
function draw() {
  clearTimeout(later);
  const was = motion.before();
  const f = document.activeElement as HTMLElement | null,
    d = f?.dataset,
    back = d?.a
      ? `[data-a="${d.a}"]${d.id ? `[data-id="${CSS.escape(d.id)}"]` : ""}${d.n ? `[data-n="${d.n}"]` : ""}`
      : d?.c
        ? `[data-c="${d.c}"]`
        : "";
  const g = G(),
    root = document.documentElement,
    all = daysLeft(g, g.start),
    where = `${g.id} ${
      hangout
        ? "hangout"
        : panel
          ? panel.at === "form"
            ? "setup"
            : panel.at
          : ready()
            ? tab
            : "start"
    }`,
    y = scrollY;
  root.dataset.game = g.id;
  root.style.setProperty("--gone", (1 - daysLeft(g, S().date) / all).toFixed(3));
  if (hangout && P) app.innerHTML = hangoutView();
  else if (panel || !P)
    app.innerHTML =
      panel?.at === "scan"
        ? scanScreen()
        : gameTabs() +
          (panel?.at === "form"
            ? setupScreen()
            : panel?.at === "send"
              ? sendScreen()
              : panel?.at === "answers"
                ? html`<main>${button("start", "Go back")}${answersView()}</main>`
                : startScreen());
  else {
    const nav = html`<nav class="main" aria-label="Main">
      ${TABS.map(
        ([t, n]) =>
          html`<button
            data-a="tab"
            data-id="${t}"
            class="${t} ${t === tab ? "on" : ""}"
            ${t === tab ? `aria-current="page"` : ""}
          >
            ${t === tab ? html`<i class="pill"></i>` : ""}
            ${
              t === "answers"
                ? html`${G().bond}<br />
                    answers`
                : n
            }
          </button>`,
      ).join("")}
    </nav>`;
    const main =
      tab === "answers"
        ? answersView()
        : tab === "settings"
          ? settings()
          : html`<div class="board show-${tab}">
              <section class="p-today">${today(P)}</section>
              <section class="p-people">${people(P)}</section>
              <section class="p-plan">${planView(P)}</section>
            </div>`;
    app.innerHTML = html`${gameTabs()}${nav}
      <main>${main}</main>`;
  }
  if (shown === where) {
    scrollTo(0, y);
    if (back) (document.querySelector(back) as HTMLElement | null)?.focus({ preventScroll: true });
  } else scrollTo(0, 0);
  const place = (w: string) => ORDER.indexOf(w.split(" ")[1]);
  motion.after(was, shown !== where, place(where) < place(shown) ? -1 : 1, covered);
  if (shown !== where && where.endsWith(" start")) void lookForSaves();
  shown = where;
  syncBack();
  void camera();
  lookAhead();
  void keepAwake(!!hangout);
  if (st.answers && (ready() || panel?.at === "answers")) void loadAnswers();
}

/** Navigation depth. At 0, Back leaves the app. */
const depth = () => {
  const has = +!!st.saves[st.cur];
  return (
    +(!!has && tab !== "today") +
    +!!hangout +
    (!panel
      ? 0
      : panel.at === "form" || panel.at === "scan" || panel.at === "answers"
        ? has + 1
        : has)
  );
};
let deep = +window.history.state || 0,
  goingBack = false;
/** One history entry per screen, because Android's Back button follows the WebView's history. */
function syncBack() {
  const d = depth();
  if (goingBack) return;
  while (deep < d) window.history.pushState(++deep, "");
  if (deep > d) {
    window.history.go(d - deep);
    deep = d;
  }
}
addEventListener("popstate", e => {
  flush();
  deep = +e.state || 0;
  goingBack = true;
  while (depth() > deep)
    if (hangout) actions.leave("", 0);
    else if (panel)
      actions[
        panel.at === "form" || panel.at === "scan" || panel.at === "answers"
          ? "start"
          : "closepanel"
      ]("", 0);
    else actions.tab("today", 0);
  goingBack = false;
  syncBack();
});

/** Decoding runs in a Web Worker to keep the UI responsive. */
let reader: Worker | null = null,
  jobs = 0;
const jobsDone = new Map<number, (x: { found?: Found; problem?: string }) => void>();
const CANT = "I couldn't open that file. Close the game, then try again.";
function openSave(bytes: ArrayBuffer): Promise<{ found?: Found; problem?: string }> {
  try {
    if (!reader) {
      reader = new Worker("reader.js");
      reader.onmessage = e => {
        jobsDone.get(e.data.id)?.(e.data);
        jobsDone.delete(e.data.id);
      };
      reader.onerror = () => {
        reader = null;
        for (const f of jobsDone.values()) f({ problem: CANT });
        jobsDone.clear();
      };
    }
  } catch {
    return Promise.resolve({ problem: CANT });
  }
  return new Promise(done => {
    const id = ++jobs;
    jobsDone.set(id, done);
    reader!.postMessage({ id, bytes }, [bytes]);
  });
}
async function lookForSaves() {
  const id = G().id;
  if (!pc || !CAN_OPEN() || slots[id]?.busy) return;
  const x = (slots[id] = { busy: true as boolean, rows: [] as Row[] }),
    show = () => {
      if (G().id === id && shown === `${id} start`) drawSoon();
    };
  try {
    const list = ((await tauri.core.invoke("list_saves", { game: id })) as number[])
      .map((saved, slot) => ({ saved, slot }))
      .sort((a, b) => b.saved - a.saved);
    for (const { saved, slot } of list) {
      try {
        x.rows.push({
          saved,
          ...(await openSave(await tauri.core.invoke("read_save", { game: id, slot, saved }))),
        });
      } catch {
        x.rows.push({ saved, problem: CANT });
      }
      show();
    }
  } catch {
    /* no list means nothing was found */
  }
  x.busy = false;
  show();
}
/** Puts new values on the "Does this look right?" screen. Nothing is replaced until the person says so. */
function review(
  game: number,
  values: Pick<Save, "date" | "slot" | "stats" | "ranks">,
  from: "save" | "scan",
  more: { unsure?: boolean; early?: boolean } = {},
) {
  if (game !== st.cur) {
    history = [];
    selected = month = "";
    openRanks.clear();
    st.cur = game;
    store();
  }
  const { date, slot, stats, ranks } = values;
  drafts[game] = fresh(game, { date, slot, stats: { ...stats }, ranks: { ...ranks } });
  notice = "";
  tab = "today";
  panel = { at: "form", from, ...more };
  replan();
  draw();
}
/** New progress keeps the choices someone made about the plan, like favourites and blocked days. */
function fresh(game: number, values: Partial<Save>): Save {
  const o = st.saves[game];
  return {
    ...blank(games[game]),
    ...(o
      ? {
          pace: o.pace,
          statSessions: o.statSessions,
          reserve: o.reserve,
          blocked: o.blocked,
          favs: o.favs,
        }
      : {}),
    ...values,
  };
}
function useFound(f: Found) {
  if (f.outside === "after") {
    notice = "That save is past the last day I can plan for.";
    return draw();
  }
  review(
    games.findIndex(g => g.id === f.game),
    f,
    "save",
    { unsure: f.unsure, early: f.outside === "before" },
  );
}
async function openFile(file: File) {
  if (file.size > 32 * 1024 * 1024) {
    notice = "That file is too big to be a save.";
    return draw();
  }
  const was = shown;
  let r: { found?: Found; problem?: string };
  try {
    r = await openSave(await file.arrayBuffer());
  } catch {
    r = { problem: CANT };
  }
  if (shown !== was) return;
  if (r.found) useFound(r.found);
  else {
    notice = r.problem!;
    draw();
  }
}
let cameraOff: (() => void) | null = null,
  cameraTry = 0;
/** Runs the camera while the Scan screen is open, and at no other time. */
async function camera() {
  cameraTry++;
  cameraOff?.();
  cameraOff = null;
  const video = app.querySelector<HTMLVideoElement>(".cam video"),
    mine = cameraTry;
  if (!video) return;
  const say = (text: string) => {
    notice = text;
    const n = document.getElementById("scannote");
    if (n) n.innerHTML = note();
    notice = "";
  };
  let done = false;
  try {
    const off = await startCamera(
      video,
      () => mine === cameraTry,
      text => {
        if (done || mine !== cameraTry) return;
        try {
          const x = fromCode(text);
          done = true;
          review(x.game, x.save, "scan");
        } catch (e) {
          say((e as Error).message);
        }
      },
    );
    if (mine !== cameraTry || done) off();
    else cameraOff = off;
  } catch (e) {
    if (mine === cameraTry) console.warn("camera", (e as Error).name);
    if (mine === cameraTry)
      say(
        (e as Error).name === "NotAllowedError"
          ? `Your phone isn't letting this ${
              web
                ? "page use the camera. Allow it in your browser's settings"
                : "app use the camera. Allow it in your phone's settings under Apps"
            }, or go back and type it in.`
          : "I couldn't start the camera. Go back and type it in, or open a save file.",
      );
  }
}

let lock: { release(): Promise<void> } | null = null;
async function keepAwake(on: boolean) {
  try {
    if (on && !lock) lock = (await (navigator as any).wakeLock?.request("screen")) ?? null;
    else if (!on && lock) {
      const l = lock;
      lock = null;
      await l.release();
    }
  } catch {
    lock = null; /* the phone said no, which only means the screen may dim */
  }
}
document.addEventListener("visibilitychange", () => {
  if (panel?.at === "scan") {
    if (document.hidden) {
      cameraTry++;
      cameraOff?.();
      cameraOff = null;
    } else void camera();
  }
  if (!document.hidden && hangout) {
    lock = null;
    void keepAwake(true);
  }
});
/** Links open in the person's own browser, never inside the app. */
function openOutside(url: string) {
  if (!/^https:\/\//.test(url)) return;
  if (tauri?.opener) void tauri.opener.openUrl(url);
  else window.open(url, "_blank", "noopener");
}
const bankVisit = (s: Save, id: string) => {
  (s.last ??= {})[id] = s.date;
};

const actions: Record<string, (id: string, n: number) => void> = {
  game: id => {
    if (+id === st.cur) return;
    const reading = panel?.at === "answers";
    st.cur = +id;
    tab = reading ? "answers" : "today";
    hangout = null;
    panel = reading && !st.saves[+id] ? { at: "answers" } : null;
    notice = "";
    history = [];
    selected = month = "";
    openRanks.clear();
    replan();
    store();
    draw();
  },
  finish: () => {
    const s = S();
    history = st.saves[st.cur] ? [...history, JSON.stringify(st)] : [];
    st.saves[st.cur] = s;
    st.cleared[st.cur] = drafts[st.cur] = null;
    panel = null;
    tab = "today";
    month = "";
    replan();
    store();
    draw();
  },
  start: () => {
    panel = { at: "start" };
    notice = "";
    replan();
    draw();
  },
  closepanel: () => {
    panel = null;
    notice = "";
    drafts[st.cur] = null;
    replan();
    draw();
  },
  justanswers: () => {
    panel = { at: "answers" };
    st.answers = true;
    notice = "";
    store();
    draw();
  },
  type: () => {
    const o = st.saves[st.cur];
    drafts[st.cur] = o
      ? fresh(
          st.cur,
          structuredClone({ date: o.date, slot: o.slot, stats: o.stats, ranks: o.ranks }),
        )
      : (drafts[st.cur] ?? blank(whole()));
    panel = { at: "form", from: "type" };
    notice = "";
    replan();
    draw();
  },
  slotpick: id => {
    const f = slots[G().id]?.rows[+id]?.found;
    if (f) useFound(f);
  },
  send: () => {
    if (due) replan();
    panel = { at: "send" };
    draw();
  },
  scan: () => {
    panel = { at: "scan" };
    notice = "";
    draw();
  },
  reset: () => {
    panel = null;
    tab = "today";
    st.cleared[st.cur] = st.saves[st.cur];
    st.saves[st.cur] = drafts[st.cur] = null;
    history = [];
    replan();
    store();
    draw();
  },
  unreset: () => {
    panel = null;
    st.saves[st.cur] = st.cleared[st.cur];
    st.cleared[st.cur] = drafts[st.cur] = null;
    replan();
    store();
    draw();
  },
  tab: id => {
    tab = id as Tab;
    sure = false;
    draw();
  },
  slot: id =>
    change(s => {
      s.slot = id as Save["slot"];
    }),
  stat: (id, n) => {
    motion.bump("stat", id, n);
    change(s => {
      s.stats[id] += n;
      s.sp![id] = 0;
    });
  },
  rank: (id, n) => {
    motion.bump("rank", id, n);
    change(s => {
      s.ranks[id] = Math.max(0, rankOf(s, link(id)) + n);
      s.prog![id] = 0;
    });
  },
  done: () => step(true),
  skip: () => step(false),
  undo: () => {
    const x = history.pop();
    if (x) {
      const { answers, names } = st;
      st = { ...restore(x), answers, names };
      replan();
      store();
      draw();
    }
  },
  select: id => {
    selected = selected === id ? "" : id;
    const x = selected && P?.steps.find(y => y.kind === "link" && y.id === selected);
    if (x) {
      const m = x.date.slice(0, 7);
      if (m !== month) motion.turn(m < month ? -1 : 1);
      month = m;
    }
    if (selected) motion.unfold(id);
    draw();
  },
  days: id => {
    selected = id;
    tab = "plan";
    draw();
  },
  fav: id =>
    change(s => {
      s.favs = s.favs?.includes(id) ? s.favs.filter(x => x !== id) : [...(s.favs ?? []), id];
    }),
  month: id => {
    motion.turn(id < month ? -1 : 1);
    month = id;
    draw();
  },
  answers: () => {
    st.answers = !st.answers;
    if (!st.answers) {
      openRanks.clear();
      for (const k of Object.keys(loaded)) delete loaded[k];
    }
    store();
    draw();
  },
  retry: () => {
    broken.clear();
    draw();
  },
  wipe: () => {
    sure = true;
    draw();
  },
  keep: () => {
    sure = false;
    draw();
  },
  wipeall: () => {
    sure = false;
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* localStorage is disabled, so there is nothing to remove */
    }
    st = empty();
    history = [];
    drafts.fill(null);
    plans.clear();
    openRanks.clear();
    for (const k of Object.keys(loaded)) delete loaded[k];
    next = null;
    panel = null;
    tab = "today";
    selected = month = notice = "";
    replan();
    draw();
  },
  who: id => {
    if (openRanks.has(id)) openRanks.delete(id);
    else {
      openRanks.add(id);
      motion.unfold(id);
    }
    draw();
  },
  open: url => openOutside(url),
  hangout: id => {
    hangout = { id, at: 0 };
    draw();
  },
  leave: () => {
    hangout = null;
    draw();
  },
  prev: () => {
    motion.question(-1);
    hangout!.at--;
    draw();
  },
  nextq: () => {
    motion.question(1);
    hangout!.at++;
    draw();
  },
  ranked: id => met(id, true),
  norank: id => met(id, false),
  block: () =>
    change(s => {
      if (!s.blocked.includes(s.date)) s.blocked = [...s.blocked, s.date].sort();
    }),
  unblock: id =>
    change(s => {
      s.blocked = s.blocked.filter(b => b !== id);
    }),
};
/** During setup there is no plan yet, so changes are just saved. */
function change(f: (s: Save) => void) {
  if (!ready()) {
    f(S());
    draw();
  } else edit(() => f(S()));
}
function step(followed: boolean) {
  if (due) replan();
  if (P!.steps.length < 2) return draw();
  edit(() => {
    const r =
      next?.key === planKey()
        ? next[followed ? "followed" : "other"]
        : advance(whole(), S(), P!, followed);
    st.saves[st.cur] = r.save;
    P = keepPlan(r.plan);
  }, false);
}
/** After a hangout: record what happened, use up the slot, and go back to what's next. */
function met(id: string, up: boolean) {
  if (due) replan();
  hangout = null;
  tab = "today";
  const x = P!.steps[0];
  if (up)
    void motion.cheer(
      G().id as "p5r",
      esc(label(link(id))),
      big(`Rank ${rankOf(S(), link(id)) + 1}`),
    );
  if (x?.kind === "link" && x.id === id && x.up === up && P!.steps.length > 1) return step(true);
  edit(() => {
    const s = S(),
      r = rankOf(s, link(id));
    if (up) {
      s.ranks[id] = r + 1;
      s.prog![id] = 0;
    }
    bankVisit(s, id);
    if (P!.steps.length > 1) st.saves[st.cur] = advance(whole(), s, P!, false).save;
  });
}

/** The step queued behind the exit animation. Another tap flushes it, so quick taps are never lost. */
let waiter: (() => void) | null = null;
const flush = () => {
  const w = waiter;
  waiter = null;
  w?.();
};
document.addEventListener("click", e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-a]");
  if (!b || b.disabled) return;
  flush();
  const a = b.dataset.a!,
    act = () => actions[a]?.(b.dataset.id ?? "", +(b.dataset.n ?? 0));
  // The full-screen change is skipped for keyboard users, who may be stepping through quickly.
  if (a === "game" && +b.dataset.id! !== st.cur && e.detail > 0 && !motion.calm())
    void changeGame(+b.dataset.id!, act);
  else if (a === "done" || a === "skip" || a === "undo") {
    const ms = motion.clearNext();
    if (!ms) return act();
    const mine = (waiter = act);
    setTimeout(() => {
      if (waiter === mine) flush();
    }, ms);
  } else act();
});
/** A torn black sheet, rising water or brush strokes cover the screen while the look changes underneath. */
let covered = false;
async function changeGame(i: number, act: () => void) {
  if (covered) return;
  covered = true;
  const id = games[i].id as "p5r";
  try {
    await motion.cover(id, big(SHORT[i], id), () => {
      act();
      covered = false;
    });
  } finally {
    covered = false;
  }
}
document.addEventListener("change", e => {
  flush();
  const t = e.target as HTMLInputElement,
    g = whole(),
    between = (lo: number, hi: number, old: number) =>
      t.value.trim() === "" || isNaN(+t.value)
        ? old
        : Math.min(hi, Math.max(lo, Math.round(+t.value)));
  switch (t.dataset.c) {
    case "file":
      if (t.files?.[0]) void openFile(t.files[0]);
      t.value = "";
      break;
    case "names":
      st.names = t.checked;
      store();
      draw();
      break;
    case "answers":
      actions.answers("", 0);
      break;
    case "month":
      change(s => {
        s.date = daysOf(g, t.value)[0];
      });
      break;
    case "day":
      change(s => {
        s.date = t.value;
      });
      break;
    case "pace":
      change(s => {
        s.pace = +t.value;
        s.prog = {};
      });
      break;
    case "sessions":
      change(s => {
        s.statSessions = between(1, 20, s.statSessions);
        s.sp = {};
      });
      break;
    case "reserve":
      change(s => {
        s.reserve = between(0, 60, s.reserve);
      });
      break;
  }
});
addEventListener("error", () => {
  if (!app.innerHTML) {
    app.innerHTML = html`<main class="narrow">
      <h1>Something went wrong</h1>
      <p>Close the app and open it again. If it keeps happening, start over.</p>
      <button id="wipe">Start over</button>
    </main>`;
    document.getElementById("wipe")!.onclick = () => {
      st = empty();
      store();
      location.reload();
    };
  }
});
// Drop the static content that index.html carries for search engines and no-JS visitors.
app.innerHTML = "";
replan();
draw();

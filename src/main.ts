import { plan, advance, parseAnswers, targetOf, deadlineOf, weekday, addDays, type Answers, type Link, type Miss, type Plan, type Save, type Step } from "./planner.ts";
import { games, blank, empty, restore, monthsOf, daysOf, daysLeft, rankOf, type State } from "./state.ts";
import * as motion from "./motion.ts";

type Tab = "today" | "people" | "plan" | "answers" | "settings";
const KEY = "still-got-time";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const FULL: Record<string, string> = { Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday" };

let st: State = restore(localStorage.getItem(KEY));
let tab: Tab = "today", selected = "", month = "", hangout: { id: string; at: number } | null = null, confirmReset = false;
/** Answers to the setup questions, until "Show my plan" is pressed. */
const drafts: (Save | null)[] = games.map(() => null);
let P: Plan | null = null, history: string[] = [], openRanks = new Set<string>();
/** Filled in only after "Show answers" is pressed. */
const loaded: Record<string, Answers> = {};

const app = document.getElementById("app")!;
const G = () => games[st.cur], S = () => st.saves[st.cur] ?? (drafts[st.cur] ??= blank(G())), ready = () => !!st.saves[st.cur];
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const nice = (d: string) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`;
const time = (s: string) => s === "day" ? "daytime" : "evening";
const link = (id: string) => G().links.find(l => l.id === id)!;
/** Some people spoil the story just by being listed, so they stay hidden until met or until names are turned on. */
const hidden = (l: Link) => !!l.spoiler && !st.names && !(S().ranks[l.id] > 0);
const label = (l: Link) => hidden(l) ? `Hidden person (${l.arcana})` : l.name;

function store() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* storage is full or off: the app still works until it closes */ } }
let due = 0;
/** Plans already made, so Undo and switching games don't work them out again. */
const plans = new Map<string, Plan>(), planKey = () => G().id + JSON.stringify(S());
const keepPlan = (p: Plan) => { plans.set(planKey(), p); if (plans.size > 120) plans.delete(plans.keys().next().value!); return p; };
const replan = () => { clearTimeout(due); due = 0; P = ready() ? plans.get(planKey()) ?? keepPlan(plan(G(), S())) : null; };
type Next = { save: Save; plan: Plan };
/** The helper works out both answers to "what now?" ahead of time. Without it, or if the tap comes first, the app does it on the spot. */
let helper: Worker | null = null, asked = "", next: { key: string; followed: Next; other: Next } | null = null;
try { helper = new Worker("ahead.js"); helper.onmessage = e => { next = e.data; asked = ""; lookAhead(); }; helper.onerror = () => { helper = null; }; } catch { helper = null; }
function lookAhead() { if (!helper || asked || due || !P || P.steps.length < 2) return; const key = planKey(); if (next?.key === key) return; asked = key; helper.postMessage({ key, game: G(), save: S(), plan: P }); }
/** Planning can take most of a second on a phone, so buttons respond first and quick taps share one new plan. */
const replanSoon = () => { clearTimeout(due); due = window.setTimeout(() => { replan(); draw(); }, 150); };
/** Every change to someone's progress goes through here, so Undo always works. */
function edit(change: () => void, thenPlan = true) { history.push(JSON.stringify(st)); if (history.length > 100) history.shift(); change(); if (thenPlan) replanSoon(); store(); draw(); }

async function loadAnswers() {
  const id = G().id; if (loaded[id] || !st.answers) return;
  try { const r = await fetch(`answers/${id}.txt`); if (!r.ok) throw new Error(); loaded[id] = parseAnswers(await r.text()); draw(); } catch { loaded[id] = {}; draw(); }
}

// ---------- small pieces

const button = (action: string, text: string, cls = "", data: Record<string, string | number> = {}, off = false) =>
  `<button data-a="${action}" class="${cls}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")} ${off ? "disabled" : ""}>${esc(text)}</button>`;
const stepper = (kind: "stat" | "rank", id: string, v: number, min: number, max: number, name: string) => `<div class="step">
  <button data-a="${kind}" data-id="${esc(id)}" data-n="-1" aria-label="Lower ${esc(name)}" ${v <= min ? "disabled" : ""}>−</button><output>${v}<small>/${max}</small></output>
  <button data-a="${kind}" data-id="${esc(id)}" data-n="1" aria-label="Raise ${esc(name)}" ${v >= max ? "disabled" : ""}>+</button></div>`;
const toggle = (action: string, on: boolean, text: string) => `<label class="toggle"><input type="checkbox" data-c="${action}" ${on ? "checked" : ""}> ${esc(text)}</label>`;
const stepTitle = (x: Step) => x.kind === "link" ? label(link(x.id)) : x.kind === "stat" ? `Raise ${x.stat}` : x.kind === "buffer" ? "Dungeon or story" : "Free time";
const stepDetail = (x: Step) => x.kind === "link" ? (x.up ? `Rank ${x.rank}` : "Extra hangout") : x.kind === "stat" && x.up ? `Reaches ${x.level}` : "";

function datePicker(s: Save): string {
  const g = G(), ym = s.date.slice(0, 7);
  return `<div class="pick"><label>Month<select data-c="month">${monthsOf(g).map(m => `<option value="${m}" ${m === ym ? "selected" : ""}>${MONTHS[+m.slice(5) - 1]}</option>`).join("")}</select></label>
    <label>Day<select data-c="day">${daysOf(g, ym).map(d => `<option value="${d}" ${d === s.date ? "selected" : ""}>${+d.slice(8)}</option>`).join("")}</select></label></div>
    <div class="seg" role="group" aria-label="Time of day">${(["day", "night"] as const).map(x => `<button data-a="slot" data-id="${x}" class="${s.slot === x ? "on" : ""}" aria-pressed="${s.slot === x}">${x === "day" ? "Daytime" : "Evening"}</button>`).join("")}</div>`;
}
/** Today's date the way the games write it, month first. */
function calendar(s: Save): string {
  const g = G(), pad = (x: number) => g.id === "metaphor" ? String(x).padStart(2, "0") : String(x), left = daysLeft(g, s.date), wd = g.weekdays ? FULL[weekday(s.date)] : "";
  return `<section class="date" aria-label="${nice(s.date)}, ${wd ? wd + ", " : ""}${time(s.slot)}. ${left} days left.">${wd ? `<span class="ghost" aria-hidden="true">${wd}</span>` : ""}
    <div class="num" aria-hidden="true"><span class="m">${pad(+s.date.slice(5, 7))}</span><span class="cutline"></span><span class="n">${pad(+s.date.slice(8))}</span></div>
    <div class="wd" aria-hidden="true">${wd ? `<b>${wd}</b>` : ""}<span>${s.slot === "day" ? "Daytime" : "Evening"}</span></div><p class="left" aria-hidden="true">${left} ${left === 1 ? "day" : "days"} left</p></section>`;
}
/** Persona 5's look: every letter cut from a different page. Screen readers get the plain words. */
function big(text: string, look = G().id): string {
  if (look !== "p5r") return esc(text);
  let k = text.length;
  return `<span class="sr">${esc(text)}</span><span aria-hidden="true">${text.split(" ").map(w => `<span class="cut">${[...w].map(ch => { k = (k * 7 + ch.charCodeAt(0)) % 997; return `<i class="c${k % 8}">${esc(ch)}</i>`; }).join("")}</span>`).join(" ")}</span>`;
}
const statList = () => `<div class="stats">${G().stats.map(k => `<div class="row"><b>${esc(k)}</b>${stepper("stat", k, S().stats[k], 1, G().statMax, k)}</div>`).join("")}</div>`;

// ---------- screens

const SHORT = ["Persona 5", "Persona 3", "Metaphor"];
const gameTabs = () => `<nav class="games" aria-label="Game">${games.map((g, i) => `<button data-a="game" data-id="${i}" class="g-${g.id}" aria-label="${esc(g.title)}" ${i === st.cur ? `aria-current="true"` : ""}><span>${SHORT[i]}</span></button>`).join("")}</nav>`;
function setupScreen(): string {
  const g = G(), s = S(), around = g.links.filter(l => l.start <= s.date), later = g.links.length - around.length;
  return `<main class="narrow"><h1>${big("Where are you?")}</h1><p class="lead">Copy these from ${esc(g.title)}. I'll tell you if you can still max everyone, and what to do next.</p>
    <section class="card"><h2>Today's date</h2>${datePicker(s)}</section>
    <section class="card"><h2>Your stats</h2>${statList()}</section>
    <section class="card"><h2>Your ranks</h2>${around.length ? around.map(l => `<div class="row"><span><b>${esc(label(l))}</b><small>${esc(l.arcana)}</small></span>${stepper("rank", l.id, rankOf(s, l), 0, targetOf(g, l), label(l))}</div>`).join("") : `<p>Nobody to add yet.</p>`}
    ${later ? `<p class="small">${later} more show up later in the game.</p>` : ""}</section>
    <div class="sticky">${button("finish", "Show my plan", "go big")}</div><p class="small">Unofficial fan project. Not connected to Atlus or Sega.</p></main>`;
}

function today(p: Plan): string {
  const g = G(), s = S(), total = g.links.length, n = p.misses.length, sure = p.misses.filter(m => m.certain).length, x = p.steps[0];
  const spare = p.steps.filter(y => y.kind === "free").length;
  const sub = p.ok ? `Everyone fits by ${nice(g.end)}${spare ? `, with ${spare} free ${spare === 1 ? "slot" : "slots"} to spare` : ", but it's tight"}.`
    : [sure ? `${sure} can't be done any more.` : "", n - sure ? `I couldn't fit ${n - sure} ${sure ? "others " : ""}in.` : ""].filter(Boolean).join(" ");
  const same = x && x.date === s.date && x.slot === s.slot;
  return `<div class="hero">${calendar(s)}<section class="verdict"><h1 aria-live="polite">${big(p.ok ? "Yes, you can still max everyone" : `You can still max ${total - n} of ${total}`)}</h1><p class="lead">${sub}</p>
    <div class="next">${!x ? `<h2>That's the last day</h2><p>Nothing left to plan. Nice run.</p>` : `<p class="when">${same ? "Do this now" : `Your next free time: ${nice(x.date)}, ${time(x.slot)}`}</p>
      <h2 class="${x.kind}">${esc(stepTitle(x))}</h2>${stepDetail(x) ? `<p class="lead">${esc(stepDetail(x))}</p>` : ""}${x.kind === "link" && !hidden(link(x.id)) && link(x.id).note ? `<p class="small">${esc(link(x.id).note)}</p>` : ""}
      ${x.kind === "buffer" ? `<p class="small">Time set aside for dungeons. If you don't need it, see a friend instead.</p>` : ""}
      ${x.kind === "link" ? button("hangout", "I'm meeting them now", "", { id: x.id }) : ""}
      <div class="act">${button("done", "Done, next slot", "go", {}, p.steps.length < 2)}${button("skip", "I did something else", "", {}, p.steps.length < 2)}</div>`}</div>
    ${button("undo", "Undo", "quiet undo", {}, !history.length)}</section></div>`;
}

function waiting(l: Link, r: number, s: Save): string {
  const q = l.gates.find(y => y.rank > r && (y.stat ? s.stats[y.stat] < y.level! : y.from ? s.date < y.from : rankOf(s, link(y.link!)) < y.min!));
  if (s.date < l.start) return `Shows up on ${nice(l.start)}`;
  if (!q) return "";
  return `Rank ${q.rank} needs ${q.stat ? `${q.stat} ${q.level}` : q.from ? `${nice(q.from)} or later` : `${label(link(q.link!))} at rank ${q.min}`}`;
}
function person(l: Link, miss?: Miss, doneBy?: string): string {
  const g = G(), s = S(), r = rankOf(s, l), t = targetOf(g, l), open = selected === l.id, fav = !!s.favs?.includes(l.id), wait = r < t ? waiting(l, r, s) : "";
  const about = !g.weekdays ? "" : `Around: ${(l.when?.find(w => s.date >= w.from && s.date <= w.to)?.days ?? l.days).replaceAll(" ", ", ").replace(/^all$/, "any day")}, ${l.slot === "any" ? "any time" : time(l.slot)}.`;
  return `<div class="person ${open ? "open" : ""}"><button class="name" data-a="select" data-id="${l.id}" aria-expanded="${open}"><b>${esc(label(l))}${fav ? ` <em>Must finish</em>` : ""}</b>
      <small>${[esc(l.arcana), r < t && l.deadline ? `finish by ${nice(deadlineOf(g, l))}` : "", doneBy ? `planned for ${nice(doneBy)}` : "", esc(wait)].filter(Boolean).join(" · ")}</small>
      ${miss ? `<small class="bad">${esc(miss.why)}. Gets to rank ${miss.reached}.</small>` : ""}</button>${stepper("rank", l.id, r, 0, t, label(l))}
    ${open ? `<div class="more">${hidden(l) ? `<p>Turn on names in Settings to see more.</p>` : `<p>${esc(about)}${l.rain === "no" ? " Not when it rains." : ""}</p>${l.note ? `<p>${esc(l.note)}</p>` : ""}${l.check ? `<p><b>Not sure:</b> ${esc(l.check)}</p>` : ""}`}
      ${button("fav", fav ? "Stop putting them first" : "Must finish this person", "", { id: l.id })} ${button("days", "See their days", "narrowonly", { id: l.id })}</div>` : ""}</div>`;
}
function people(p: Plan): string {
  const g = G(), s = S(), last: Record<string, string> = {}, first: Record<string, number> = {};
  p.steps.forEach((x, i) => { if (x.kind === "link") { last[x.id] = x.date; first[x.id] ??= i; } });
  const done = g.links.filter(l => rankOf(s, l) >= targetOf(g, l)), miss = g.links.filter(l => p.misses.some(m => m.id === l.id));
  const rest = g.links.filter(l => !done.includes(l) && !miss.includes(l)).sort((a, b) => (first[a.id] ?? 1e9) - (first[b.id] ?? 1e9));
  // "First" means the plan sees them within the next two weeks or so
  const soon = rest.filter(l => (first[l.id] ?? 1e9) < 28), later = rest.filter(l => !soon.includes(l));
  const group = (title: string, ls: Link[], note = "") => ls.length ? `<h3>${title} <span>${ls.length}</span></h3>${note ? `<p class="small">${note}</p>` : ""}${ls.map(l => person(l, p.misses.find(m => m.id === l.id), last[l.id])).join("")}` : "";
  return `<h2>Who's left</h2>${group("Do these first", soon)}${group("Can wait", later)}${group("Can't finish in time", miss, "Is one of these your favourite? Tap them and choose \"Must finish this person\".")}${group("Done", done)}
    <p class="small">Ranks up by itself: ${st.names ? esc(g.auto.join(", ")) : `${g.auto.length} story bonds`}.</p>`;
}
function planView(p: Plan): string {
  const g = G(), months = [...new Set(p.steps.map(x => x.date.slice(0, 7)))]; if (!months.length) return `<h2>The plan</h2><p>No days left to plan.</p>`;
  if (!months.includes(month)) month = months[0]; const at = months.indexOf(month), by = new Map<string, Record<string, Step>>();
  for (const x of p.steps) if (x.date.startsWith(month)) by.set(x.date, { ...by.get(x.date), [x.slot]: x });
  const cell = (x?: Step) => !x ? `<div class="none">Busy</div>` : `<div class="${x.kind}${x.kind === "link" && x.id === selected ? " hit" : ""}">${esc(stepTitle(x))}${stepDetail(x) ? `<small>${esc(stepDetail(x))}</small>` : ""}</div>`;
  return `<div class="planhead"><h2>${MONTHS[+month.slice(5) - 1]}</h2><div>${button("month", "Earlier", "", { id: months[at - 1] ?? "" }, at === 0)}${button("month", "Later", "", { id: months[at + 1] ?? "" }, at === months.length - 1)}</div></div>
    ${selected ? `<p class="small">Showing ${esc(label(link(selected)))}'s days, highlighted. ${button("select", "Clear", "quiet", { id: selected })}</p>` : ""}
    <div class="d head"><b>Day</b><div>Daytime</div><div>Evening</div></div>${[...by].map(([d, z]) => `<div class="d"><b>${+d.slice(8)}${g.weekdays ? `<small>${weekday(d)}</small>` : ""}</b>${cell(z.day)}${cell(z.night)}</div>`).join("")}`;
}

const POINTS = { p5r: "Points assume you carry a Persona that matches the person.", p3r: "Points, where listed, assume you carry a matching Persona.",
  metaphor: "In this game answers never change your bond rank. Good ones only give bonus MAG." } as Record<string, string>;
function option(text: string): string { // "+3 ? say this" -> points, "not confirmed" flag and text
  const m = /^(\+\d+)? ?(\?)? ?(.*)$/.exec(text)!, t = m[3] === "any" ? "Any answer works" : m[3];
  return `${esc(t[0].toUpperCase() + t.slice(1))}${m[1] ? ` <b class="pts">${m[1]}${G().id === "metaphor" ? " MAG" : ""}</b>` : ""}${m[2] ? " <small>not confirmed</small>" : ""}`;
}
const missing = () => `<p>Not added yet. ${button("open", "See the full guide", "quiet", { id: G().guide })}</p>`;
function answersView(): string {
  const g = G();
  if (!st.answers) return `<div class="narrow"><h1>${big("Answers are hidden")}</h1><p class="lead">Some people like to choose for themselves. The plan works either way.</p><p>If you want to know the best thing to say at each rank, turn them on here.</p>${button("answers", "Show answers", "go big")}</div>`;
  const all = loaded[g.id];
  return `<div class="narrow"><div class="planhead"><h1>${big("Answers")}</h1>${button("answers", "Hide answers")}</div><p class="small">${POINTS[g.id]} Tap a rank to open it.</p>
    ${!all ? "<p>Loading.</p>" : g.links.map(l => { const a = all[l.id], r = rankOf(S(), l), open = openRanks.has(l.id);
      return `<div class="person"><button class="name" data-a="who" data-id="${l.id}" aria-expanded="${open}"><b>${esc(label(l))}</b><small>${a && !hidden(l) ? `You're at rank ${r}` : hidden(l) ? esc(l.arcana) : "Not added yet"}</small></button>
        ${!open ? "" : `<div class="more">${hidden(l) ? "<p>Turn on names in Settings to see this person.</p>" : !a ? missing() : `${Array.from({ length: g.maxRank }, (_, i) => i + 1).map(k => { const key = `${l.id}:${k}`, on = openRanks.has(key);
          return `<div class="rank"><button data-a="who" data-id="${key}" aria-expanded="${on}">Rank ${k}</button>${!on ? "" : !a.ranks[k] ? missing() : `<ol>${a.ranks[k].map(x => `<li>${option(x)}</li>`).join("")}</ol>`}</div>`; }).join("")}
          ${a.source ? button("open", "Where this came from", "quiet", { id: a.source }) : ""}`}</div>`}</div>`; }).join("")}</div>`;
}
function hangoutView(): string {
  const l = link(hangout!.id), r = rankOf(S(), l), to = r + 1, list = st.answers ? loaded[G().id]?.[l.id]?.ranks[to] : undefined, at = Math.min(hangout!.at, (list?.length ?? 1) - 1), hide = hidden(l);
  const need = l.gates.filter(q => q.rank === to).map(q => q.stat ? `${q.stat} ${q.level}` : q.from ? `${nice(q.from)} or later` : `${label(link(q.link!))} at rank ${q.min}`);
  return `<main class="hang"><div class="planhead"><div><h2>${esc(label(l))}</h2><p>Rank ${r} to ${to}</p></div>${button("leave", "Close")}</div>
    <div class="say">${!st.answers ? `${need.length ? `<p class="lead">You need ${esc(need.join(" and "))}.</p>` : `<p class="lead">Nothing special needed for this rank.</p>`}<p>Answers are hidden.</p>${button("answers", "Show answers", "big")}`
      : hide || !list ? (hide ? "<p>Turn on names in Settings to see this person.</p>" : missing())
      : `<p class="when">Question ${at + 1} of ${list.length}</p><p class="line">${option(list[at])}</p><div class="act">${button("prev", "Back", "", {}, at === 0)}${button("nextq", "Next question", "go big", {}, at >= list.length - 1)}</div>`}</div>
    <div class="act">${button("ranked", "We ranked up", "go big", { id: l.id }, r >= targetOf(G(), l))}${button("norank", "No rank up this time", "", { id: l.id })}</div></main>`;
}
function settings(): string {
  const s = S(), g = G();
  const pace = [[0, "Every hangout ranks up"], [6, "Best answers, matching Persona"], [3, "Good answers"], [2, "Mixed answers"], [1, "Every rank takes two hangouts"]] as [number, string][];
  return `<div class="narrow"><h1>${big("Settings")}</h1><section class="card"><h2>Today's date</h2>${datePicker(s)}</section><section class="card"><h2>Your stats</h2>${statList()}</section>
    <section class="card"><h2>Spoilers</h2>${toggle("names", st.names, "Show everyone's name, even people I haven't met")}${toggle("answers", st.answers, "Show answers")}</section>
    <section class="card"><h2>What the plan assumes</h2><p class="small">These are estimates. Change them to match how you play.</p>
      <label>How hangouts go<select data-c="pace">${pace.map(([v, t]) => `<option value="${v}" ${v === s.pace ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>Study sessions to raise a stat once<input data-c="sessions" type="number" inputmode="numeric" min="1" max="20" value="${s.statSessions}"></label>
      <label>Free time lost to dungeons, in percent<input data-c="reserve" type="number" inputmode="numeric" min="0" max="60" value="${s.reserve}"></label>
      <h3>Days I can't use</h3>${s.blocked.map(b => `<div class="row"><span>${b.split("..").map(nice).join(" to ")}</span>${button("unblock", "Remove", "", { id: b })}</div>`).join("") || `<p class="small">None. Story days and exams are already left out.</p>`}
      ${button("block", `Block ${nice(s.date)}`)}</section>
    <section class="card"><h2>This game</h2><div class="act">${confirmReset ? `${button("reset", "Yes, clear my progress", "danger")}${button("keep", "Keep it")}` : button("askreset", `Start ${g.title} again`)}</div></section>
    <section class="card about"><h2>About</h2><p>Still Got Time is a free fan project. It is not connected to Atlus or Sega. It works offline, and nothing you enter leaves this device.</p>
      <p>Dates and free time come from the Megami Tensei Wiki. Requirements and answers are checked against RPG Site, with Inverse and ClutchPoints. A plan is an estimate, not the game's own maths.</p><p>The looks are my own tribute to each game's menus, drawn from scratch. Fonts: Anton, Bowlby One, Barlow, Montserrat, Playfair Display SC and Spectral, under the SIL Open Font License.</p></section></div>`;
}

const ORDER = ["setup", "today", "people", "plan", "answers", "settings", "hangout"];
const TABS: [Tab, string][] = [["today", "Today"], ["people", "People"], ["plan", "Plan"], ["answers", "Answers"], ["settings", "Settings"]];
let shown = "";
function draw() {
  const was = motion.before();
  const f = document.activeElement as HTMLElement | null, d = f?.dataset, back = d?.a ? `[data-a="${d.a}"]${d.id ? `[data-id="${CSS.escape(d.id)}"]` : ""}${d.n ? `[data-n="${d.n}"]` : ""}` : d?.c ? `[data-c="${d.c}"]` : "";
  const g = G(), root = document.documentElement, all = daysLeft(g, g.start), where = `${g.id} ${hangout ? "hangout" : ready() ? tab : "setup"}`, y = scrollY;
  root.dataset.game = g.id; root.style.setProperty("--gone", (1 - daysLeft(g, S().date) / all).toFixed(3));
  if (hangout && P) app.innerHTML = hangoutView();
  else if (P) {
    const nav = `<nav class="main" aria-label="Main">${TABS.map(([t, n]) => `<button data-a="tab" data-id="${t}" class="${t} ${t === tab ? "on" : ""}" ${t === tab ? `aria-current="page"` : ""}>${t === tab ? `<i class="pill"></i>` : ""}${n}</button>`).join("")}</nav>`;
    const main = tab === "answers" ? answersView() : tab === "settings" ? settings()
      : `<div class="board show-${tab}"><section class="p-today">${today(P)}</section><section class="p-people">${people(P)}</section><section class="p-plan">${planView(P)}</section></div>`;
    app.innerHTML = `${gameTabs()}${nav}<main>${main}</main>`;
  } else app.innerHTML = gameTabs() + setupScreen();
  if (shown === where) { scrollTo(0, y); if (back) (document.querySelector(back) as HTMLElement | null)?.focus({ preventScroll: true }); } else scrollTo(0, 0);
  const place = (w: string) => ORDER.indexOf(w.split(" ")[1]);
  motion.after(was, shown !== where, place(where) < place(shown) ? -1 : 1, covered);
  shown = where; lookAhead(); void keepAwake(!!hangout); if (st.answers && ready()) void loadAnswers();
}
let lock: { release(): Promise<void> } | null = null;
async function keepAwake(on: boolean) {
  try { if (on && !lock) lock = await (navigator as any).wakeLock?.request("screen") ?? null; else if (!on && lock) { const l = lock; lock = null; await l.release(); } } catch { lock = null; /* the phone said no, which only means the screen may dim */ }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && hangout) { lock = null; void keepAwake(true); } });
/** Links open in the person's own browser, never inside the app. */
function openOutside(url: string) { if (!/^https:\/\//.test(url)) return; const t = (window as any).__TAURI__; if (t?.opener) void t.opener.openUrl(url); else window.open(url, "_blank", "noopener"); }
const bankVisit = (s: Save, id: string) => { (s.last ??= {})[id] = s.date; };

const actions: Record<string, (id: string, n: number) => void> = {
  game: id => { if (+id === st.cur) return; st.cur = +id; tab = "today"; hangout = null; confirmReset = false; history = []; selected = month = ""; openRanks.clear(); replan(); store(); draw(); },
  finish: () => { st.saves[st.cur] = S(); drafts[st.cur] = null; tab = "today"; history = []; replan(); store(); draw(); },
  askreset: () => { confirmReset = true; draw(); }, keep: () => { confirmReset = false; draw(); },
  reset: () => { st.saves[st.cur] = null; drafts[st.cur] = null; confirmReset = false; history = []; replan(); store(); draw(); },
  tab: id => { tab = id as Tab; confirmReset = false; draw(); },
  slot: id => change(s => { s.slot = id as Save["slot"]; }),
  stat: (id, n) => { motion.bump("stat", id, n); change(s => { s.stats[id] += n; s.sp![id] = 0; }); },
  rank: (id, n) => { motion.bump("rank", id, n); change(s => { s.ranks[id] = Math.max(0, rankOf(s, link(id)) + n); s.prog![id] = 0; }); },
  done: () => step(true), skip: () => step(false),
  undo: () => { const x = history.pop(); if (x) { const { answers, names } = st; st = { ...restore(x), answers, names }; replan(); store(); draw(); } },
  select: id => { selected = selected === id ? "" : id; const x = selected && P?.steps.find(y => y.kind === "link" && y.id === selected); if (x) { const m = x.date.slice(0, 7); if (m !== month) motion.turn(m < month ? -1 : 1); month = m; } if (selected) motion.unfold(id); draw(); },
  days: id => { selected = id; tab = "plan"; draw(); },
  fav: id => change(s => { s.favs = s.favs?.includes(id) ? s.favs.filter(x => x !== id) : [...(s.favs ?? []), id]; }),
  month: id => { motion.turn(id < month ? -1 : 1); month = id; draw(); },
  answers: () => { st.answers = !st.answers; if (!st.answers) { openRanks.clear(); for (const k of Object.keys(loaded)) delete loaded[k]; } store(); draw(); },
  who: id => { if (openRanks.has(id)) openRanks.delete(id); else { openRanks.add(id); motion.unfold(id); } draw(); },
  open: url => openOutside(url),
  hangout: id => { hangout = { id, at: 0 }; draw(); }, leave: () => { hangout = null; draw(); },
  prev: () => { motion.question(-1); hangout!.at--; draw(); }, nextq: () => { motion.question(1); hangout!.at++; draw(); },
  ranked: id => met(id, true), norank: id => met(id, false),
  block: () => change(s => { if (!s.blocked.includes(s.date)) s.blocked = [...s.blocked, s.date].sort(); }),
  unblock: id => change(s => { s.blocked = s.blocked.filter(b => b !== id); }),
};
/** During setup there is no plan yet, so changes are just saved. */
function change(f: (s: Save) => void) { if (!ready()) { f(S()); draw(); } else edit(() => f(S())); }
function step(followed: boolean) { if (due) replan(); if (P!.steps.length < 2) return draw(); edit(() => { const r = next?.key === planKey() ? next[followed ? "followed" : "other"] : advance(G(), S(), P!, followed); st.saves[st.cur] = r.save; P = keepPlan(r.plan); }, false); }
/** After a hangout: record what happened, use up the slot, and go back to what's next. */
function met(id: string, up: boolean) {
  if (due) replan(); hangout = null; tab = "today"; const x = P!.steps[0];
  if (up) void motion.cheer(G().id as "p5r", esc(label(link(id))), big(`Rank ${rankOf(S(), link(id)) + 1}`));
  if (x?.kind === "link" && x.id === id && x.up === up && P!.steps.length > 1) return step(true);
  edit(() => { const s = S(), r = rankOf(s, link(id)); if (up) { s.ranks[id] = r + 1; s.prog![id] = 0; } bankVisit(s, id); if (P!.steps.length > 1) st.saves[st.cur] = advance(G(), s, P!, false).save; });
}

/** While the finished job slides away, the step it leads to waits here. Another tap runs it at once, so quick taps are never lost. */
let waiter: (() => void) | null = null;
const flush = () => { const w = waiter; waiter = null; w?.(); };
document.addEventListener("click", e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-a]"); if (!b || b.disabled) return; flush();
  const a = b.dataset.a!, act = () => actions[a]?.(b.dataset.id ?? "", +(b.dataset.n ?? 0));
  // The full-screen change is skipped for keyboard users, who may be stepping through quickly.
  if (a === "game" && +b.dataset.id! !== st.cur && e.detail > 0 && !motion.calm()) void changeGame(+b.dataset.id!, act);
  else if (a === "done" || a === "skip" || a === "undo") { const ms = motion.clearNext(); if (!ms) return act(); const mine = waiter = act; setTimeout(() => { if (waiter === mine) flush(); }, ms); }
  else act();
});
/** A torn black sheet, rising water or brush strokes cover the screen while the look changes underneath. */
let covered = false;
async function changeGame(i: number, act: () => void) {
  if (covered) return; covered = true; const id = games[i].id as "p5r";
  try { await motion.cover(id, big(SHORT[i], id), () => { act(); covered = false; }); } finally { covered = false; }
}
document.addEventListener("change", e => {
  flush(); const t = e.target as HTMLInputElement, g = G(), whole = (lo: number, hi: number, old: number) => t.value.trim() === "" || isNaN(+t.value) ? old : Math.min(hi, Math.max(lo, Math.round(+t.value)));
  switch (t.dataset.c) {
    case "names": st.names = t.checked; store(); draw(); break;
    case "answers": actions.answers("", 0); break;
    case "month": change(s => { s.date = daysOf(g, t.value)[0]; }); break;
    case "day": change(s => { s.date = t.value; }); break;
    case "pace": change(s => { s.pace = +t.value; s.prog = {}; }); break;
    case "sessions": change(s => { s.statSessions = whole(1, 20, s.statSessions); s.sp = {}; }); break;
    case "reserve": change(s => { s.reserve = whole(0, 60, s.reserve); }); break;
  }
});
addEventListener("error", () => { if (!app.innerHTML) { app.innerHTML = `<main class="narrow"><h1>Something went wrong</h1><p>Close the app and open it again. If it keeps happening, start over.</p><button id="wipe">Start over</button></main>`; document.getElementById("wipe")!.onclick = () => { st = empty(); store(); location.reload(); }; } });
replan(); draw();

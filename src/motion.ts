/**
 * How each game's screens move. Persona 5 slams and overshoots, Persona 3 flows like water, Metaphor is painted on,
 * Persona 4 switches on like an old TV.
 *
 * Every change redraws the page, which would cut an animation off halfway. So each one is remembered with its start
 * time, and picked up from the same moment after a redraw.
 */
type Look = "p5r" | "p3r" | "metaphor" | "p4g";
type Move = { from: Keyframe; ms: number; ease: string };
const LOOKS: Record<
  Look,
  {
    page: (dir: number) => Move;
    out: (dir: number) => Move;
    next: Move;
    nextOut: Move;
    digit: Move;
    digitOut: Move;
    gap: number;
  }
> = {
  p5r: {
    page: dir => ({
      from: { opacity: 0, translate: `${dir * 90}px 0`, rotate: `${dir * 4}deg` },
      ms: 380,
      ease: "cubic-bezier(.2,1.4,.4,1)",
    }),
    out: dir => ({
      from: { opacity: 0, translate: `${dir * -120}px 0`, rotate: `${dir * -3}deg` },
      ms: 170,
      ease: "cubic-bezier(.6,0,.9,.4)",
    }),
    next: {
      from: { opacity: 0, translate: "110px 0", rotate: "5deg" },
      ms: 380,
      ease: "cubic-bezier(.2,1.4,.4,1)",
    },
    nextOut: {
      from: { opacity: 0, translate: "-130px 24px", rotate: "-7deg" },
      ms: 170,
      ease: "cubic-bezier(.6,0,.9,.4)",
    },
    digit: {
      from: { opacity: 0, scale: "2.1", rotate: "16deg" },
      ms: 300,
      ease: "cubic-bezier(.2,1.5,.4,1)",
    },
    digitOut: {
      from: { opacity: 0, translate: "-30px 120px", rotate: "-24deg" },
      ms: 300,
      ease: "cubic-bezier(.5,0,.9,.5)",
    },
    gap: 45,
  },
  p3r: {
    page: dir => ({
      from: { opacity: 0, translate: `${dir * 48}px 56px` },
      ms: 620,
      ease: "cubic-bezier(.16,1,.3,1)",
    }),
    out: dir => ({
      from: { opacity: 0, translate: `${dir * -40}px -50px` },
      ms: 220,
      ease: "cubic-bezier(.4,0,.7,.4)",
    }),
    next: {
      from: { opacity: 0, translate: "-30px 90px" },
      ms: 620,
      ease: "cubic-bezier(.16,1,.3,1)",
    },
    nextOut: {
      from: { opacity: 0, translate: "30px -70px" },
      ms: 200,
      ease: "cubic-bezier(.4,0,.7,.4)",
    },
    digit: {
      from: { opacity: 0, translate: "150px 0" },
      ms: 620,
      ease: "cubic-bezier(.16,1,.3,1)",
    },
    digitOut: {
      from: { opacity: 0, translate: "-220px 0" },
      ms: 420,
      ease: "cubic-bezier(.5,0,.2,1)",
    },
    gap: 60,
  },
  metaphor: {
    page: () => ({
      from: { opacity: 0, translate: "0 30px" },
      ms: 560,
      ease: "cubic-bezier(.22,1,.36,1)",
    }),
    out: () => ({ from: { opacity: 0, translate: "0 -14px" }, ms: 180, ease: "ease-in" }),
    next: {
      from: { opacity: 0, translate: "0 34px", rotate: "1.2deg" },
      ms: 560,
      ease: "cubic-bezier(.22,1,.36,1)",
    },
    nextOut: {
      from: { opacity: 0, translate: "0 -20px", rotate: "-1deg" },
      ms: 170,
      ease: "ease-in",
    },
    digit: { from: { opacity: 0, scale: "1.3" }, ms: 560, ease: "cubic-bezier(.22,1,.36,1)" },
    digitOut: { from: { opacity: 0, scale: ".8" }, ms: 240, ease: "ease-in" },
    gap: 70,
  },
  p4g: {
    page: () => ({
      from: { opacity: 0, scale: "1.04 .02" },
      ms: 340,
      ease: "cubic-bezier(.2,1.2,.4,1)",
    }),
    out: () => ({
      from: { opacity: 0, scale: "1 .01" },
      ms: 160,
      ease: "cubic-bezier(.6,0,.9,.4)",
    }),
    next: { from: { opacity: 0, scale: "1.04 .02" }, ms: 340, ease: "cubic-bezier(.2,1.2,.4,1)" },
    nextOut: { from: { opacity: 0, scale: "1 .01" }, ms: 160, ease: "cubic-bezier(.6,0,.9,.4)" },
    digit: {
      from: { opacity: 0, translate: "0 90px" },
      ms: 360,
      ease: "cubic-bezier(.2,1.3,.4,1)",
    },
    digitOut: {
      from: { opacity: 0, translate: "0 -90px" },
      ms: 220,
      ease: "cubic-bezier(.5,0,.9,.5)",
    },
    gap: 50,
  },
};

const app = () => document.getElementById("app")!;
const all = (q: string, max = 99) => [...app().querySelectorAll<HTMLElement>(q)].slice(0, max);
const look = () => LOOKS[document.documentElement.dataset.game as Look];
const is = (x: Look) => document.documentElement.dataset.game === x;
export const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
/** True when the person asked their device for less motion. */
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Moves something from a starting pose to where it belongs. */
function arrive(el: Element, m: Move, delay = 0, at = 0, pseudoElement?: string) {
  if (at >= delay + m.ms) return;
  el.animate([{ ...m.from, offset: 0 }], {
    duration: m.ms,
    easing: m.ease,
    delay,
    fill: "backwards",
    pseudoElement,
  }).currentTime = at;
}
/** Moves something from where it is to an end pose. */
const depart = (el: Element, m: Move) =>
  el.animate([{ ...m.from, offset: 1 }], { duration: m.ms, easing: m.ease, fill: "forwards" });

const plays = new Map<string, { since: number; ms: number; run: (at: number) => void }>();
/** Queues an animation for the next redraw, and for any redraw that lands in the middle of it. */
export function play(key: string, ms: number, run: (at: number) => void) {
  if (!calm()) plays.set(key, { since: -1, ms, run });
}
function runPlays() {
  const now = performance.now();
  for (const [k, p] of plays) {
    if (p.since < 0) p.since = now;
    const at = now - p.since;
    if (at > p.ms) plays.delete(k);
    else p.run(at);
  }
}

/** Persona 5's letters are stamped on one at a time. */
function headline(at: number, delay: number) {
  if (is("p5r"))
    all(".cut i", 44).forEach((el, i) =>
      arrive(
        el,
        {
          from: {
            opacity: 0,
            scale: "2.4",
            rotate: `${(i % 2 ? 1 : -1) * (14 + ((i * 7) % 22))}deg`,
          },
          ms: 220,
          ease: "cubic-bezier(.2,1.4,.4,1)",
        },
        delay + i * 17,
        at,
      ),
    );
  else
    all("main h1").forEach(el =>
      arrive(
        el,
        is("p3r")
          ? {
              from: { opacity: 0, translate: "-110px 0" },
              ms: 640,
              ease: "cubic-bezier(.16,1,.3,1)",
            }
          : {
              from: { opacity: 0, clipPath: "inset(-10% 100% -10% 0)" },
              ms: 640,
              ease: "cubic-bezier(.5,0,.2,1)",
            },
        delay,
        at,
      ),
    );
}
function dateIn(at: number, delay: number) {
  const L = look();
  all(".date > .num > :not(.cutline)").forEach((el, i) => arrive(el, L.digit, delay + i * 70, at));
  all(".date > .num > .cutline").forEach(el =>
    arrive(
      el,
      { from: { opacity: 0, scale: "1 0" }, ms: 260, ease: "cubic-bezier(.2,1,.3,1)" },
      delay + 110,
      at,
    ),
  );
  if (is("p3r"))
    all(".ghost").forEach(el =>
      arrive(
        el,
        { from: { opacity: 0, translate: "70% 0" }, ms: 900, ease: "cubic-bezier(.16,1,.3,1)" },
        delay,
        at,
      ),
    );
  if (is("metaphor"))
    all(".date").forEach(el =>
      arrive(
        el,
        {
          from: { scale: ".25", rotate: "-35deg", opacity: 0 },
          ms: 460,
          ease: "cubic-bezier(.16,1.2,.3,1)",
        },
        delay,
        at,
        "::before",
      ),
    );
}
const labelIn = (at: number, delay: number) =>
  all(".date > .wd, .date > .left").forEach((el, i) =>
    arrive(
      el,
      {
        from: { opacity: 0, translate: is("metaphor") ? "0 12px" : "50px 0" },
        ms: 340,
        ease: look().next.ease,
      },
      delay + i * 60,
      at,
    ),
  );
function nextIn(at: number, delay: number) {
  all(".next, .say").forEach(el => arrive(el, look().next, delay, at));
  all(".step-now > *, .soon li, .say > *").forEach((el, i) =>
    arrive(
      el,
      {
        from: { opacity: 0, translate: is("metaphor") ? "0 10px" : "26px 0" },
        ms: 320,
        ease: "cubic-bezier(.2,1,.3,1)",
      },
      delay + 70 + i * 40,
      at,
    ),
  );
  // The heading is white on pale paper, so it appears as the brush passes over it.
  if (is("metaphor"))
    all(".next h2").forEach(el =>
      arrive(
        el,
        { from: { clipPath: "inset(0 100% 0 0)" }, ms: 520, ease: "cubic-bezier(.6,0,.2,1)" },
        delay + 160,
        at,
        "::before",
      ),
    );
}
function pageIn(dir: number, wait: number) {
  play("page", 1500 + wait, at => {
    const L = look(),
      move = L.page(dir);
    headline(at, wait + 40);
    dateIn(at, wait + 60);
    labelIn(at, wait + 200);
    nextIn(at, wait + 140);
    all(".date").forEach(el => arrive(el, move, wait, at));
    all(
      "main .lead, .undo, .card, .p-people, .p-plan, .narrow > .person, .hang > .planhead, .hang > .act, .sticky",
      14,
    )
      .filter(el => el.offsetParent && !el.closest(".next, .say"))
      .forEach((el, i) => arrive(el, move, wait + 70 + i * L.gap, at));
    all(".p-people > *, .p-plan > .d", 60)
      .filter(el => el.offsetParent)
      .slice(0, 16)
      .forEach((el, i) =>
        arrive(
          el,
          {
            from: { opacity: 0, translate: `${(dir || 1) * 26}px 0` },
            ms: 340,
            ease: "cubic-bezier(.2,1,.3,1)",
          },
          wait + 130 + i * 24,
          at,
        ),
      );
  });
}

type Before = {
  main: HTMLElement | null;
  box?: DOMRect;
  pill?: DOMRect;
  num?: HTMLElement | null;
  date: string;
  title: string;
  spots: Map<string, DOMRect>;
};
const SPOTS = ".person, .p-people h3, .p-people > .small";
const spotKey = (el: HTMLElement) =>
  el.querySelector<HTMLElement>(".name")?.dataset.id ?? el.textContent!.slice(0, 14);
const pill = () => app().querySelector(".pill");
/** Notes where things are before the page is redrawn. */
export function before(): Before {
  const main = app().querySelector("main");
  return {
    main,
    box: main?.getBoundingClientRect(),
    pill: pill()?.getBoundingClientRect(),
    num: app().querySelector<HTMLElement>(".date > .num"),
    date: app().querySelector(".date")?.getAttribute("aria-label") ?? "",
    title: app().querySelector("main h1")?.textContent ?? "",
    spots: new Map(calm() ? [] : all(SPOTS).map(el => [spotKey(el), el.getBoundingClientRect()])),
  };
}
/** Then moves everything from there to its new place. `dir` is which way the person is heading: 1 forward, -1 back. */
export function after(b: Before, newPage: boolean, dir: number, covered: boolean) {
  if (calm()) return;
  const L = look(),
    p = pill(),
    r = p?.getBoundingClientRect();
  if (p && r && b.pill && !covered && Math.abs(b.pill.left - r.left) > 1)
    p.animate(
      [
        {
          translate: `${b.pill.left - r.left}px 0`,
          scale: `${b.pill.width / r.width} 1`,
          transformOrigin: "0 0",
          offset: 0,
        },
        { transformOrigin: "0 0", offset: 1 },
      ],
      { duration: is("p5r") ? 300 : 420, easing: L.next.ease },
    );
  if (newPage) {
    plays.clear();
    pageIn(dir, covered ? 170 : b.main ? 60 : 0);
    if (b.main && b.box && !covered) {
      const old = document.createElement("div");
      old.className = "leaving";
      old.inert = true;
      old.setAttribute("aria-hidden", "true");
      Object.assign(b.main.style, {
        position: "absolute",
        margin: "0",
        left: `${b.box.left}px`,
        top: `${b.box.top}px`,
        width: `${b.box.width}px`,
      });
      old.append(b.main);
      document.body.append(old);
      const m = L.out(dir);
      depart(b.main, m);
      setTimeout(() => old.remove(), m.ms);
    }
  } else if (!plays.has("page")) {
    for (const el of all(SPOTS)) {
      const o = b.spots.get(spotKey(el)),
        n = el.getBoundingClientRect();
      if (!o || (!o.height && !n.height)) continue;
      const dy = o.top - n.top;
      if (
        Math.abs(dy) > 1 &&
        ((n.top < innerHeight && n.bottom > 0) || (o.top < innerHeight && o.bottom > 0))
      )
        arrive(el, {
          from: { translate: `0 ${Math.max(-innerHeight, Math.min(innerHeight, dy))}px` },
          ms: 320,
          ease: "cubic-bezier(.2,1,.3,1)",
        });
    }
    const date = app().querySelector<HTMLElement>(".date"),
      num = date?.querySelector<HTMLElement>(".num");
    if (date && num && b.date && b.date !== date.getAttribute("aria-label")) {
      if (b.num && b.num.textContent !== num.textContent) {
        const { offsetLeft: x, offsetTop: y, offsetWidth: w } = num,
          m = L.digitOut;
        b.num.className = "num was";
        Object.assign(b.num.style, {
          position: "absolute",
          left: `${x}px`,
          top: `${y}px`,
          width: `${w}px`,
          margin: "0",
        });
        date.append(b.num);
        depart(b.num, m);
        setTimeout(() => b.num!.remove(), m.ms);
        play("date", 1100, at => {
          dateIn(at, 90);
          labelIn(at, 200);
        });
      } else play("date", 500, at => labelIn(at, 0));
      play("next", 1100, at => nextIn(at, 0));
    }
    if (
      b.title &&
      b.title !== app().querySelector("main h1")?.textContent &&
      app().querySelector(".verdict")
    )
      play("title", 1300, at => headline(at, 60));
  }
  runPlays();
}

/** The number beside a plus or minus rolls the way it was changed. */
export const bump = (kind: string, id: string, n: number) =>
  play("bump", 260, at =>
    all(`.step button[data-a="${kind}"][data-id="${CSS.escape(id)}"][data-n="1"]`).forEach(b =>
      arrive(
        b.parentElement!.querySelector("output")!,
        { from: { opacity: 0, translate: `0 ${n * 18}px` }, ms: 260, ease: look().next.ease },
        0,
        at,
      ),
    ),
  );
/** What was just opened unfolds under its name. */
export const unfold = (id: string) =>
  play("unfold", 420, at =>
    all(`[data-id="${CSS.escape(id)}"][aria-expanded=true]`).forEach(b => {
      const box = b.nextElementSibling?.matches(".step")
        ? b.nextElementSibling.nextElementSibling
        : b.nextElementSibling;
      [...(box?.children ?? [])].slice(0, 14).forEach((el, i) =>
        arrive(
          el,
          {
            from: { opacity: 0, translate: is("p5r") ? "-30px 0" : "0 -12px" },
            ms: 280,
            ease: "cubic-bezier(.2,1,.3,1)",
          },
          40 + i * 22,
          at,
        ),
      );
    }),
  );
/** The plan turns to an earlier or later month. */
export const turn = (dir: number) =>
  play("month", 800, at =>
    all(".p-plan .planhead h2, .p-plan .d:not(.head)", 18).forEach((el, i) =>
      arrive(
        el,
        { from: { opacity: 0, translate: `${dir * 60}px 0` }, ms: 380, ease: look().next.ease },
        i * 18,
        at,
      ),
    ),
  );
/** The next question in a hangout. */
export const question = (dir: number) =>
  play("question", 420, at =>
    all(".say > .when, .say > .line").forEach((el, i) =>
      arrive(
        el,
        { from: { opacity: 0, translate: `${dir * 70}px 0` }, ms: 380, ease: look().next.ease },
        i * 40,
        at,
      ),
    ),
  );
/** Clears the finished job away. It keeps moving while the new plan is worked out. */
export function clearNext(): number {
  const el = app().querySelector(".next");
  if (!el || calm()) return 0;
  const m = look().nextOut;
  depart(el, m);
  return m.ms;
}

/** Hides the theme swap behind a full-screen cover. `name` is trusted HTML, not escaped here. */
export async function cover(id: Look, name: string, swap: () => void) {
  const w = document.createElement("div"),
    n = { metaphor: 7, p4g: 6, p5r: 3, p3r: 2 }[id];
  w.className = `wipe w-${id}`;
  w.setAttribute("aria-hidden", "true");
  w.innerHTML = `${"<i></i>".repeat(n)}<b><span>${name}</span></b>`;
  document.body.append(w);
  const layers = [...w.querySelectorAll(":scope > i")],
    text = w.querySelector("b")!,
    side = (i: number) => ((id === "metaphor" || id === "p4g") && i % 2 ? -1 : 1);
  const gone = (i: number, end: number) =>
    id === "p3r"
      ? `0 ${end * 125}%`
      : id === "p4g"
        ? `0 ${end * side(i) * 102}%`
        : `${end * side(i) * 102}% 0`;
  const inMs = id === "p5r" ? 300 : 440,
    gap = id === "metaphor" ? 34 : 60,
    last = inMs + gap * (n - 1),
    ease = id === "p5r" ? "cubic-bezier(.3,0,.1,1)" : "cubic-bezier(.45,0,.15,1)";
  try {
    layers.forEach((el, i) =>
      el.animate([{ translate: gone(i, id === "metaphor" ? -1 : 1) }, { translate: "0 0" }], {
        duration: inMs,
        delay: i * gap,
        easing: ease,
        fill: "both",
      }),
    );
    // The name keeps drifting the whole time, so working out the plan never looks like a freeze.
    text.animate(
      [
        { opacity: 0, translate: id === "p3r" ? "0 90px" : "140px 0", offset: 0 },
        {
          opacity: 1,
          translate: id === "p3r" ? "0 14px" : "18px 0",
          offset: 0.22,
          easing: "linear",
        },
        { opacity: 1, translate: id === "p3r" ? "0 -30px" : "-40px 0", offset: 1 },
      ],
      { duration: 1500, delay: inMs * 0.45, easing: "cubic-bezier(.16,1,.3,1)", fill: "both" },
    );
    await sleep(last + 20);
    swap();
    await sleep(130);
    const outMs = id === "p5r" ? 340 : 520;
    text.firstElementChild!.animate(
      [{ opacity: 0, translate: id === "p3r" ? "0 -160px" : "-260px 0", offset: 1 }],
      { duration: 240, easing: "cubic-bezier(.5,0,.9,.5)", fill: "forwards" },
    );
    layers.forEach((el, i) =>
      el.animate([{ translate: "0 0" }, { translate: gone(i, id === "metaphor" ? 1 : -1) }], {
        duration: outMs,
        delay: (id === "metaphor" ? i : n - 1 - i) * gap,
        easing: "cubic-bezier(.5,0,.2,1)",
        fill: "both",
      }),
    );
    await sleep(outMs + gap * n);
  } finally {
    w.remove();
  }
}
/** A short strip across the screen when someone ranks up. Taps go straight through it. */
export async function cheer(id: Look, name: string, rank: string) {
  if (calm()) return;
  const w = document.createElement("div");
  w.className = `cheer c-${id}`;
  w.setAttribute("aria-hidden", "true");
  w.innerHTML = `<div><b>${rank}</b><span>${name}</span></div>`;
  document.body.append(w);
  const strip = w.firstElementChild!,
    [b, s] = strip.children,
    soft = id === "p5r" ? "cubic-bezier(.2,1.2,.4,1)" : "cubic-bezier(.16,1,.3,1)";
  strip.animate(
    id === "metaphor"
      ? [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }]
      : [{ translate: "-110% 0" }, { translate: "0 0" }],
    { duration: 380, easing: soft, fill: "both" },
  );
  b.animate(
    [
      {
        opacity: 0,
        scale: id === "p3r" ? "1" : "1.9",
        translate: id === "p3r" ? "140px 0" : "0 0",
      },
      { opacity: 1, scale: "1", translate: "0 0" },
    ],
    { duration: 340, delay: 170, easing: soft, fill: "both" },
  );
  s.animate(
    [
      { opacity: 0, translate: "60px 0" },
      { opacity: 1, translate: "0 0" },
    ],
    { duration: 340, delay: 250, easing: soft, fill: "both" },
  );
  await sleep(1150);
  strip.animate([{ translate: "110% 0", offset: 1 }], {
    duration: 300,
    easing: "cubic-bezier(.6,0,.9,.4)",
    fill: "forwards",
  });
  await sleep(310);
  w.remove();
}

// End-to-end test of the APK on an Android emulator, driven over adb. CI runs it after each build.
// Usage: node test/android.mjs <screenshot folder>
import { execFileSync, execSync, spawn } from "node:child_process";
import { mkdirSync, openSync, writeFileSync } from "node:fs";
import { p3r } from "./save-fixtures.ts";

const out = process.argv[2],
  APP = "io.github.probat1.stillgottime";
mkdirSync(out, { recursive: true });
const adb = (...a) => execFileSync("adb", a, { maxBuffer: 1e8, timeout: 60000 }),
  sleep = ms => new Promise(r => setTimeout(r, ms));
let n = 0;
const picture = name => {
  console.log(new Date().toISOString().slice(11, 19), name);
  writeFileSync(`${out}/${++n}-${name}.png`, adb("exec-out", "screencap", "-p"));
};
const tidy = s =>
  s
    .replaceAll("&apos;", "'")
    .replaceAll("&#39;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
function screen() {
  // uiautomator fails during screen transitions, so treat that as an empty screen.
  let ui = "";
  try {
    adb("shell", "rm", "-f", "/sdcard/ui.xml");
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml");
    ui = adb("shell", "cat", "/sdcard/ui.xml").toString();
  } catch {
    return [];
  }
  return [...ui.matchAll(/<node [^>]*>/g)]
    .map(([t]) => {
      const at = k => tidy(new RegExp(` ${k}="([^"]*)"`).exec(t)?.[1] ?? ""),
        b = at("bounds").match(/\d+/g)?.map(Number) ?? [];
      return { text: at("text") || at("content-desc"), x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 };
    })
    .filter(x => x.text);
}
async function find(what, seconds = 25) {
  for (let i = 0; i < seconds; i++) {
    const hit = screen().find(x => what.test(x.text));
    if (hit) return hit;
    await sleep(1000);
  }
  picture("stuck");
  throw new Error(
    `Never saw ${what}. On screen: ${screen()
      .map(x => x.text)
      .join(" | ")}`,
  );
}
/** The rest of the dumpsys report is history, so only the active client list counts. */
const filming = () => {
  const all = adb("shell", "dumpsys", "media.camera").toString(),
    now = /Active Camera Clients:\s*\[([\s\S]*?)\n?\]/.exec(all);
  if (!now) throw new Error("Can't tell whether the camera is on: " + all.slice(0, 600));
  return now[1].includes(APP);
};
const tap = async (what, seconds) => {
  const { x, y } = await find(what, seconds);
  adb("shell", "input", "tap", String(Math.round(x)), String(Math.round(y)));
  await sleep(1500);
};

try {
  // A freshly booted emulator is under load, and its ANR dialogs would cover the app.
  adb("shell", "settings", "put", "global", "hide_error_dialogs", "1");
  for (let i = 0; i < 24; i++) {
    const busy = parseFloat(adb("shell", "cat", "/proc/loadavg").toString());
    if (i % 4 === 0) console.log("emulator load average:", busy);
    if (busy < 3) break;
    await sleep(5000);
  }
  // Three-button navigation needs the most space, so it is the default. SWIPE switches to gestures.
  if (process.env.SWIPE)
    adb(
      "shell",
      "cmd",
      "overlay",
      "enable-exclusive",
      "--category",
      "com.android.internal.systemui.navbar.gestural",
    );
  adb("shell", "svc", "wifi", "disable");
  adb("shell", "svc", "data", "disable");
  writeFileSync(
    `${out}/synthetic.sav`,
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
  );
  adb("push", `${out}/synthetic.sav`, "/sdcard/Download/synthetic.sav");
  adb(
    "shell",
    "content",
    "call",
    "--uri",
    "content://media",
    "--method",
    "scan_volume",
    "--arg",
    "external_primary",
  ); // the file picker lists nothing until MediaStore is rescanned
  // Stream logcat to disk, because a crashed emulator takes its log buffer with it.
  adb("logcat", "-c");
  spawn("adb", ["logcat"], {
    stdio: ["ignore", openSync(`${out}/log.txt`, "w"), "ignore"],
  }).unref();
  adb("shell", "am", "start", "-W", "-n", `${APP}/.MainActivity`);
  await find(/Scan from my PC/, 60);
  picture("start");
  const asked = () =>
    /CAMERA: granted=true/.test(adb("shell", "dumpsys", "package", APP).toString());
  if (asked()) throw new Error("The camera was allowed before anyone tapped Scan");
  await tap(/Scan from my PC/);
  await find(/take pictures/i);
  picture("camera-question");
  await tap(/While using the app/i);
  await sleep(5000);
  picture("camera");
  if (screen().some(x => /couldn't start the camera|isn't letting/.test(x.text)))
    throw new Error("The camera didn't start");
  if (!filming()) throw new Error("The camera isn't running on the Scan screen");
  await tap(/Go back/);
  await sleep(1500);
  if (filming()) throw new Error("The camera stayed on after leaving Scan");
  await tap(/Open a save file/);
  await sleep(3000);
  picture("picker");
  await tap(/synthetic\.sav/);
  await find(/Does this look right/);
  picture("save-opened");
  await tap(/Show my plan/);
  picture("after-show-my-plan");
  await find(/You can still max|Yes, you can/);
  await sleep(2500);
  picture("plan");
  await tap(/^People$/);
  if (screen().some(x => /You can still max|Yes, you can/.test(x.text)))
    throw new Error("People didn't open");
  adb("shell", "input", "keyevent", "BACK");
  await find(/You can still max|Yes, you can/, 5);
  picture("back");
  adb("shell", "am", "force-stop", APP);
  adb("shell", "am", "start", "-W", "-n", `${APP}/.MainActivity`);
  await find(/You can still max|Yes, you can/, 40);
  await sleep(2000);
  picture("reopened");
  await sleep(10000);
  picture("reopened-later");
  const log = adb("logcat", "-d").toString();
  if (/FATAL EXCEPTION|Fatal signal/.test(log) && log.includes(APP)) {
    const l = log.split("\n").filter(x => /FATAL|Fatal signal|AndroidRuntime/.test(x));
    if (l.some(x => x.includes(APP))) throw new Error(l.join("\n"));
  }
  console.log(
    "Android: opened offline, asked for the camera only on Scan, opened a synthetic save, went back with the Back button, and kept the plan after a restart.",
  );
} catch (e) {
  try {
    picture("failed");
  } catch {
    /* the emulator is gone */
  }
  console.error(e.message);
  try {
    writeFileSync(
      `${out}/computer.txt`,
      execSync(
        "adb devices; free -m; ps aux --sort=-rss | head -8 | cut -c1-200; sudo dmesg | tail -60; ls -la /tmp/android-*/ 2>/dev/null",
      ).toString(),
    );
  } catch (x) {
    console.error(x.message);
  }
  process.exit(1);
}
process.exit(0);

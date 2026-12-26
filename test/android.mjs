// Opens the real app on a pretend phone and taps through it. GitHub runs this after each Android build.
// Usage: node test/android.mjs <folder for pictures>
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { p3r } from "./madeup.ts";

const out = process.argv[2], APP = "io.github.probat1.stillgottime"; mkdirSync(out, { recursive: true });
// A phone that has frozen never answers, so every question to it has a time limit.
const adb = (...a) => execFileSync("adb", a, { maxBuffer: 1e8, timeout: 40000, killSignal: "SIGKILL" }), sleep = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const picture = name => { writeFileSync(`${out}/${++n}-${name}.png`, adb("exec-out", "screencap", "-p")); console.log(new Date().toISOString().slice(11, 19), name); };
const tidy = s => s.replaceAll("&apos;", "'").replaceAll("&#39;", "'").replaceAll("&quot;", '"').replaceAll("&amp;", "&");
function screen() {
  // While a screen is still opening there is nothing to read yet, so that counts as an empty screen.
  let ui = ""; try { adb("shell", "rm", "-f", "/sdcard/ui.xml"); adb("shell", "uiautomator", "dump", "/sdcard/ui.xml"); ui = adb("shell", "cat", "/sdcard/ui.xml").toString(); } catch (e) { if (e.code === "ETIMEDOUT") console.log("The phone didn't answer in time"); return []; }
  return [...ui.matchAll(/<node [^>]*>/g)].map(([t]) => { const at = k => tidy(new RegExp(` ${k}="([^"]*)"`).exec(t)?.[1] ?? ""), b = at("bounds").match(/\d+/g)?.map(Number) ?? []; return { text: at("text") || at("content-desc"), x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }; }).filter(x => x.text);
}
async function find(what, seconds = 25) {
  for (let i = 0; i < seconds; i++) { const now = screen(), hit = now.find(x => what.test(x.text)); if (hit) return hit;
    // A slow pretend phone sometimes covers our app with "Pixel Launcher isn't responding". Ours freezing is still a failure.
    const stuck = now.find(x => /isn't responding/.test(x.text)), close = now.find(x => x.text === "Close app");
    if (stuck && /Still Got Time/i.test(stuck.text)) { picture("frozen"); throw new Error(stuck.text); }
    if (stuck && close) { console.log("Not our app: " + stuck.text); adb("shell", "input", "tap", String(Math.round(close.x)), String(Math.round(close.y))); }
    await sleep(1000);
  }
  picture("stuck"); throw new Error(`Never saw ${what}. On screen: ${screen().map(x => x.text).join(" | ")}`);
}
/** Is our app using the camera right now? The rest of that report is history, so only the active list counts. */
const filming = () => { const all = adb("shell", "dumpsys", "media.camera").toString(), now = /Active Camera Clients:\s*\[([\s\S]*?)\n?\]/.exec(all); if (!now) throw new Error("Can't tell whether the camera is on: " + all.slice(0, 600)); return now[1].includes(APP); };
const tap = async (what, seconds) => { const { x, y } = await find(what, seconds); adb("shell", "input", "tap", String(Math.round(x)), String(Math.round(y))); await sleep(1500); };

try {
  adb("shell", "svc", "wifi", "disable"); adb("shell", "svc", "data", "disable");
  writeFileSync(`${out}/made-up.sav`, p3r({ month: 9, day: 11, week: "Friday", time: "Night", level: 38, hours: 41, stats: [100, 46, 60], people: { Magician: 10, Chariot: 8 }, updated: true }));
  adb("push", `${out}/made-up.sav`, "/sdcard/Download/made-up.sav");
  adb("logcat", "-c"); adb("shell", "am", "start", "-W", "-n", `${APP}/.MainActivity`);
  await find(/Scan from my PC/, 60); picture("start");
  const asked = () => /CAMERA: granted=true/.test(adb("shell", "dumpsys", "package", APP).toString()); if (asked()) throw new Error("The camera was allowed before anyone tapped Scan");
  await tap(/Scan from my PC/); await find(/take pictures/i); picture("camera-question");
  await tap(/While using the app/i); await sleep(5000); picture("camera"); if (screen().some(x => /couldn't start the camera|isn't letting/.test(x.text))) throw new Error("The camera didn't start");
  if (!filming()) throw new Error("The camera isn't running on the Scan screen");
  await tap(/Go back/); await sleep(1500); if (filming()) throw new Error("The camera stayed on after leaving Scan");
  await tap(/Open a save file/); await sleep(3000); picture("picker");
  await tap(/made-up\.sav/); await find(/Does this look right/); picture("save-opened");
  await tap(/Show my plan/); await find(/You can still max|Yes, you can/); await sleep(2500); picture("plan");
  await tap(/^People$/); if (screen().some(x => /You can still max|Yes, you can/.test(x.text))) throw new Error("People didn't open"); adb("shell", "input", "keyevent", "BACK"); await find(/You can still max|Yes, you can/, 5); picture("back");
  adb("shell", "am", "force-stop", APP); adb("shell", "am", "start", "-W", "-n", `${APP}/.MainActivity`); await find(/You can still max|Yes, you can/, 40); await sleep(2000); picture("reopened");
  const log = adb("logcat", "-d").toString(); if (/FATAL EXCEPTION|Fatal signal/.test(log) && log.includes(APP)) { const l = log.split("\n").filter(x => /FATAL|Fatal signal|AndroidRuntime/.test(x)); if (l.some(x => x.includes(APP))) throw new Error(l.join("\n")); }
  console.log("Android: opened offline, asked for the camera only on Scan, opened a made-up save, went back with the Back button, and kept the plan after a restart.");
} catch (e) { try { picture("failed"); } catch { /* the phone is gone */ } console.error(e.message); try { writeFileSync(`${out}/log.txt`, adb("logcat", "-d")); } catch { /* the phone is gone */ } process.exit(1); }

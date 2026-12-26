// Puts the finished screens in dist/. Both apps show exactly these files.
import { build } from "esbuild";
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
rmSync("dist", { recursive: true, force: true }); mkdirSync("dist/answers", { recursive: true });
await build({ entryPoints: { app: "src/main.ts", ahead: "src/ahead.ts", reader: "src/reader.ts" }, bundle: true, outdir: "dist", format: "iife", target: ["chrome90"], charset: "utf8", minify: true });
await build({ entryPoints: ["src/style.css"], outfile: "dist/style.css", bundle: true, target: ["chrome90"], minify: true, external: ["*.woff2", "*.svg"] });
cpSync("src/index.html", "dist/index.html"); cpSync("src-tauri/icons/64x64.png", "dist/icon.png"); cpSync("assets/fonts", "dist/fonts", { recursive: true }); cpSync("assets/art", "dist/art", { recursive: true }); cpSync("assets/logos", "dist/logos", { recursive: true });
// Answers stay in files of their own. The app only opens them after someone presses "Show answers".
for (const f of readdirSync("data")) if (f.endsWith(".answers.txt")) cpSync(`data/${f}`, `dist/answers/${f.split(".")[0]}.txt`);
console.log("Built dist/");

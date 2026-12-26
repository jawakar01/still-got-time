// Puts the finished screens in dist/. Both apps show exactly these files.
// "node build.mjs web" adds what only the website needs: the pages for search engines, the picture for links, and the rule below.
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
rmSync("dist", { recursive: true, force: true }); mkdirSync("dist/answers", { recursive: true });
await build({ entryPoints: { app: "src/main.ts", ahead: "src/ahead.ts", reader: "src/reader.ts" }, bundle: true, outdir: "dist", format: "iife", target: ["chrome90"], charset: "utf8", minify: true });
await build({ entryPoints: ["src/style.css"], outfile: "dist/style.css", bundle: true, target: ["chrome90"], minify: true, external: ["*.woff2", "*.svg"] });
cpSync("src/index.html", "dist/index.html"); cpSync("src-tauri/icons/64x64.png", "dist/icon.png"); cpSync("src-tauri/icons/128x128@2x.png", "dist/icon-256.png"); cpSync("assets/fonts", "dist/fonts", { recursive: true }); cpSync("assets/art", "dist/art", { recursive: true }); cpSync("assets/logos", "dist/logos", { recursive: true });
// Answers stay in files of their own. The app only opens them after someone presses "Show answers".
for (const f of readdirSync("data")) if (f.endsWith(".answers.txt")) cpSync(`data/${f}`, `dist/answers/${f.split(".")[0]}.txt`);
if (process.argv[2] === "web") {
  cpSync("src/web", "dist", { recursive: true }); cpSync("docs/images/share.jpg", "dist/share.jpg");
  // The pages may only load their own files, and can't send anything to other sites.
  const rules = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'self' blob: mediastream:; base-uri 'none'; form-action 'none'", spot = '<meta charset="utf-8">';
  for (const f of readdirSync("dist").filter(x => x.endsWith(".html"))) {
    const page = readFileSync("dist/" + f, "utf8"); if (!page.includes(spot)) throw new Error(f + " has nowhere to put the rules");
    writeFileSync("dist/" + f, page.replace(spot, `${spot}<meta http-equiv="Content-Security-Policy" content="${rules}"><meta name="referrer" content="no-referrer">`));
  }
}
console.log("Built dist/");

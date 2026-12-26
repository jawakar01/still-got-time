// Bundles the front end into dist/, which both Tauri apps load as is.
// "node build.mjs web" adds the website-only files: static pages, the link preview image and the CSP.
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist/answers", { recursive: true });
await build({
  entryPoints: { app: "src/main.ts", ahead: "src/ahead.ts", reader: "src/reader.ts" },
  bundle: true,
  outdir: "dist",
  format: "iife",
  target: ["chrome90"],
  charset: "utf8",
  minify: true,
});
await build({
  entryPoints: ["src/style.css"],
  outfile: "dist/style.css",
  bundle: true,
  target: ["chrome90"],
  minify: true,
  external: ["*.woff2", "*.svg"],
});
cpSync("src/index.html", "dist/index.html");
cpSync("src-tauri/icons/64x64.png", "dist/icon.png");
cpSync("src-tauri/icons/128x128@2x.png", "dist/icon-256.png");
cpSync("assets/fonts", "dist/fonts", { recursive: true });
cpSync("assets/art", "dist/art", { recursive: true });
cpSync("assets/logos", "dist/logos", { recursive: true });
// Answers stay out of the bundle to avoid spoilers. The app fetches them after "Show answers".
for (const f of readdirSync("data"))
  if (f.endsWith(".answers.txt")) cpSync(`data/${f}`, `dist/answers/${f.split(".")[0]}.txt`);
if (process.argv[2] === "web") {
  cpSync("src/web", "dist", { recursive: true });
  cpSync("docs/images/share.jpg", "dist/share.jpg");
  // Content Security Policy: same-origin only, so no page can load from or send to another site.
  const csp =
      "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'self' blob: mediastream:; base-uri 'none'; form-action 'none'",
    spot = '<meta charset="utf-8">';
  for (const f of readdirSync("dist").filter(x => x.endsWith(".html"))) {
    const page = readFileSync("dist/" + f, "utf8");
    if (!page.includes(spot)) throw new Error(f + " has no charset tag to insert the CSP after");
    writeFileSync(
      "dist/" + f,
      page.replace(
        spot,
        `${spot}<meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer">`,
      ),
    );
  }
}
console.log("Built dist/");

import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
cpSync("static", "dist", { recursive: true });
await build({
  entryPoints: ["src/content.ts", "src/popup.ts", "src/app.ts", "src/background.ts"],
  outdir: "dist",
  bundle: true,
  format: "iife",
  target: "chrome116",
  loader: { ".css": "text" },
  charset: "utf8",
});
await build({ entryPoints: { card: "src/site.ts" }, outdir: "site", bundle: true, minify: true, format: "iife", target: "es2022", charset: "utf8" });
for (const font of ["bricolage.woff2", "bricolage-ext.woff2", "LICENSE.txt"]) cpSync(`static/fonts/${font}`, `site/fonts/${font}`);
cpSync("design/icon.svg", "site/icon.svg");

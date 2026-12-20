import { build } from "esbuild";
import { transformAsync } from "@babel/core";
import linker from "@angular/compiler-cli/linker/babel";
import { compile } from "sass";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
await build({
  entryPoints: [".compiled/main.js"],
  bundle: true,
  format: "esm",
  splitting: true,
  minify: true,
  define: { ngDevMode: "false", ngJitMode: "false" },
  target: "es2022",
  outdir: "dist",
  plugins: [
    {
      name: "angular-linker",
      setup(b) {
        b.onLoad({ filter: /[\\/]@angular[\\/].*\.mjs$/ }, async ({ path }) => {
          const source = readFileSync(path, "utf8");
          if (!source.includes("ɵɵngDeclare")) return;
          const result = await transformAsync(source, {
            filename: path,
            plugins: [linker],
            compact: true,
            configFile: false,
            babelrc: false,
          });
          return { contents: result.code, loader: "js" };
        });
      },
    },
  ],
});
writeFileSync(
  "dist/app.css",
  readFileSync(
    "node_modules/@angular/material/prebuilt-themes/azure-blue.css",
    "utf8",
  ) + compile("ui/app.scss", { style: "compressed" }).css,
);

import { mkdir } from "node:fs/promises";
import { version } from "../src/lib/releases";

await mkdir("dist", { recursive: true });
const outfile =
  process.platform === "win32" ? "dist/hwg-ml.exe" : "dist/hwg-ml";
await Bun.build({
  entrypoints: ["src/index.ts"],
  compile: { outfile, autoloadDotenv: false, autoloadBunfig: false },
  minify: true,
  define: { HWG_STANDALONE: "true" },
  plugins: [
    {
      name: "production-ink",
      setup(build) {
        build.onLoad(
          { filter: /[/\\]ink[/\\]build[/\\]devtools\.js$/ },
          () => ({ contents: "export {}", loader: "js" }),
        );
      },
    },
  ],
});
if (process.platform === "darwin")
  await Bun.$`codesign --force --sign - ${outfile}`;
const smoke = Bun.spawnSync([outfile, "--version"]);
if (!smoke.success || smoke.stdout.toString().trim() !== version)
  throw Error("Standalone smoke test failed.");

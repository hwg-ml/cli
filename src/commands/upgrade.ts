import { Command } from "commander";
import { realpath } from "node:fs/promises";
import { dirname, join } from "node:path";
import { standalone } from "../lib/releases";

export function upgradeCommand(exe: string) {
  if (exe.includes("/Cellar/hwg-ml/")) return ["brew", "upgrade", "hwg-ml"];
  return [join(dirname(exe), process.platform === "win32" ? "hwg-ml-update.exe" : "hwg-ml-update")];
}

export async function upgrade(restart = false) {
  if (!standalone) throw Error("Update this development checkout with git pull and bun install.");
  const command = upgradeCommand(await realpath(process.execPath));
  if (command.length === 1 && !await Bun.file(command[0]).exists())
    throw Error("Updater missing. Reinstall HWG ML using the GitHub release installer.");
  const io = { stdin: "inherit", stdout: "inherit", stderr: "inherit" } as const;
  if (process.platform === "win32") {
    // Windows locks the running CLI until it exits.
    const script = `Wait-Process -Id ${process.pid} -ErrorAction SilentlyContinue; & $env:HWG_UPDATER`;
    Bun.spawn(["powershell.exe", "-NoProfile", "-Command", script], {
      ...io, env: { ...process.env, HWG_UPDATER: command[0] },
    }).unref();
    return;
  }
  if (!Bun.spawnSync(command, io).success) throw Error("Upgrade failed.");
  if (restart) Bun.spawnSync([command.length === 1 ? process.execPath : "hwg-ml"], io);
}

export default new Command("upgrade")
  .description("Upgrade the HWG ML CLI")
  .action(() => upgrade());

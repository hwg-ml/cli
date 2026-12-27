import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import manifest from "../../dist.toml";

declare const HWG_STANDALONE: boolean;
export const standalone = typeof HWG_STANDALONE !== "undefined" && HWG_STANDALONE;
export const version: string = manifest.package.version;
const repo = "hwg-ml/cli";
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function newer(candidate: string) {
  return stable.test(candidate) && Bun.semver.order(candidate, version) > 0;
}

async function get(url: string, timeout: number) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw Error(`GitHub release request failed (${response.status}).`);
  return response;
}

async function latest() {
  const response = await get(`https://api.github.com/repos/${repo}/releases/latest`, 4000);
  const { tag_name } = await response.json() as { tag_name: string };
  if (!tag_name?.startsWith("v") || !stable.test(tag_name.slice(1))) throw Error("Invalid release tag.");
  return tag_name.slice(1);
}

export async function checkForUpdate() {
  if (!standalone || process.env.HWG_ML_NO_UPDATE_CHECK === "1" || process.env.CI) return;
  const file = join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "hwg-ml", "release.json");
  try {
    const cached = JSON.parse(await readFile(file, "utf8"));
    const age = Date.now() - cached.checked;
    if (age >= 0 && age < 86400000) return newer(cached.version) ? cached.version as string : undefined;
  } catch {}
  const candidate = await latest().catch(() => "");
  try {
    await mkdir(dirname(file), { recursive: true });
    const temp = file + "." + crypto.randomUUID();
    await writeFile(temp, JSON.stringify({ checked: Date.now(), version: candidate }), { flag: "wx" });
    await rename(temp, file);
  } catch {}
  return newer(candidate) ? candidate : undefined;
}

import { expect, test } from "bun:test";
import { upgradeCommand } from "../src/commands/upgrade";
import { newer, version } from "../src/lib/releases";

test("only newer stable releases qualify", () => {
  expect(newer(version)).toBeFalse();
  expect(newer("0.0.1")).toBeFalse();
  expect(newer("99.0.0-beta.1")).toBeFalse();
  expect(newer("99.0.0/other")).toBeFalse();
  expect(newer("99.0.0")).toBeTrue();
});

test("upgrades use Homebrew or the installed sibling updater", () => {
  expect(upgradeCommand("/opt/homebrew/Cellar/hwg-ml/1.0/bin/hwg-ml")).toEqual(["brew", "upgrade", "hwg-ml"]);
  expect(upgradeCommand("/opt/bin/hwg-ml")[0].replaceAll("\\", "/")).toMatch(/^\/opt\/bin\/hwg-ml-update(\.exe)?$/);
});

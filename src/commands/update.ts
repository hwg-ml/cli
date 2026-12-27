import { Command } from "commander";
import { withProgress } from "../components/Progress";
import { findProject, manifest } from "../lib/settings";

export default new Command("update")
  .description("Update Dependencies")
  .action(async () => {
    const project = await findProject(".");
    if (!project)
      throw Error(`Run hwg-ml update inside a project containing ${manifest}.`);
    const sync = Bun.$`uv sync --upgrade-package hwg-ml-dependencies`.cwd(
      project.root,
    );
    if (!process.stdout.isTTY) {
      await sync;
      return;
    }
    const result = await withProgress("Updating dependencies…", () =>
      sync.quiet().nothrow(),
    );
    if (result.exitCode)
      throw Error(
        result.stderr.toString().trim() || "Dependency update failed.",
      );
    console.log("Dependencies updated.");
  });

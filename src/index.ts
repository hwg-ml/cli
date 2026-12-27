#!/usr/bin/env bun
import { Command } from "commander";
import upgradeCommand, { upgrade } from "./commands/upgrade";
import { checkForUpdate, version } from "./lib/releases";
import settings, { configuration } from "./commands/settings";
import exercises from "./commands/exercises";
import initCommand, { chooseProject, init } from "./commands/init";
import lectures from "./commands/lectures";
import submit from "./commands/submit";
import update from "./commands/update";
import { ask, Cancelled } from "./components/Prompt";
import { chooseCourse, findProject, load, titles } from "./lib/settings";

const cli = new Command("hwg-ml")
  .description("HWG course tools")
  .version(version);
for (const command of [
  exercises,
  lectures,
  submit,
  update,
  initCommand,
  settings,
  upgradeCommand,
])
  cli.addCommand(command);

async function home() {
  const updates = checkForUpdate();
  const project = await findProject(".");
  const options = Object.fromEntries(
    cli.commands
      .filter((cmd) => cmd !== upgradeCommand && (project || cmd !== update))
      .map((cmd) => [cmd.name(), cmd.description()]),
  );
  let initial: string | undefined;
  while (true) {
    const course = await chooseCourse(".");
    const action = await ask("What would you like to do?", {
      options,
      initial,
      updates,
      right: "settings",
      context: titles[course],
      token: !!(await load(course))?.token,
      note:
        project && project.course !== course
          ? "Python dependencies for " + titles[project.course]
          : undefined,
    });
    if (action === "upgrade") return upgrade(true);
    if (action === "settings") {
      await configuration();
      continue;
    }
    initial = action;
    if (action === "init") {
      const selection = await chooseProject(course, true);
      if (selection) return init(selection.dir, selection);
      continue;
    }
    try {
      return await cli.parseAsync([action], { from: "user" });
    } catch (error) {
      if (!(error instanceof Cancelled)) throw error;
    }
  }
}

try {
  const args = process.argv.slice(2);
  if (args.length) await cli.parseAsync(args, { from: "user" });
  else if (process.stdin.isTTY) await home();
  else cli.outputHelp();
} catch (error) {
  if (error instanceof Cancelled) console.log("Cancelled.");
  else {
    console.error(error instanceof Error ? error.message : "Command failed.");
    process.exitCode = 1;
  }
}

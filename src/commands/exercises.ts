import { Command } from "commander";
import { update } from "../lib/materials";

export default new Command("exercises")
  .description("Update Exercises")
  .option("-c, --course <id>", "Course ID (ml or atit)")
  .option("-o, --output <directory>", "Download directory")
  .action((opts) => update("exercises", opts.output, opts.course));

import { Command } from "commander";
import { update } from "../lib/materials";

export default new Command("lectures")
  .description("Update Lectures")
  .option("-c, --course <id>", "Course ID (ml or atit)")
  .option("-o, --output <directory>", "Download directory")
  .action((opts) => update("lectures", opts.output, opts.course));

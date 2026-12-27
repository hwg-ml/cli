import { Command } from "commander";
import { existsSync, statSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { Eta } from "eta";
import { z } from "zod";
import {
  type Course,
  chooseCourse,
  courseId,
  currentCourse,
  manifest,
} from "../lib/settings";
import { withProgress } from "../components/Progress";
import { projectCreated, projectWizard } from "../components/ProjectWizard";

const eta = new Eta({ autoEscape: false });
const registry = z.object({
  version: z.literal(1),
  courses: z.record(courseId, z.string()),
});
const repo = "https://github.com/hwg-ml/project-template.git";

type Options = {
  local?: string;
  ref?: string;
  course?: string;
  sync?: boolean;
  git?: boolean;
};

function projectName(name: string) {
  if (!/^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/i.test(name))
    throw Error("Use a project name such as my-project.");
  return name;
}

function validateProject(name: string, dir: string) {
  projectName(name);
  if (!statSync(dirname(dir), { throwIfNoEntry: false })?.isDirectory())
    throw Error("Choose an existing parent directory.");
  if (existsSync(dir))
    throw Error("Directory already exists. Choose a different name.");
}

export function chooseProject(initial: Course, fromMenu = false) {
  return projectWizard({ initial, fromMenu, validate: validateProject });
}

export async function init(destination: string | undefined, opts: Options) {
  if (opts.local && opts.ref) throw Error("Choose --ref or --local.");
  if (opts.course && !courseId.safeParse(opts.course).success)
    throw Error(`Unknown course: ${opts.course}`);
  if (!destination) {
    const result = await chooseProject(
      courseId.parse(opts.course ?? (await currentCourse(".")) ?? "ml"),
    );
    if (!result) return;
    destination = result.dir;
    opts = { ...opts, ...result };
  }
  const course = opts.course
    ? courseId.parse(opts.course)
    : await chooseCourse(".");
  const dir = resolve(destination);
  const name = projectName(basename(dir));

  const temp = await mkdtemp(join(tmpdir(), "hwg-ml-"));
  const root = opts.local ? resolve(opts.local) : join(temp, "registry");
  const ref = opts.ref ?? "main";
  try {
    if (!opts.local)
      await Bun.$`git -c advice.detachedHead=false clone --quiet --depth=1 --branch=${ref} -- ${repo} ${root}`;
    const { courses } = registry.parse(
      await Bun.file(join(root, "registry.json")).json(),
    );
    const data = {
      name,
      course,
      title: courses[course],
      ref,
      local: opts.local && relative(dir, root),
    };
    const output = join(temp, "output");
    for (const layer of ["base", "courses/" + course]) {
      const source = join(root, "templates", layer);
      for (const entry of await readdir(source, {
        recursive: true,
        withFileTypes: true,
      })) {
        if (entry.isDirectory()) continue;
        if (!entry.isFile())
          throw Error(`Unsupported template entry: ${entry.name}`);
        const from = join(entry.parentPath, entry.name);
        const to = join(output, relative(source, from));
        if (from.endsWith(".eta"))
          await Bun.write(
            to.slice(0, -4),
            eta.renderString(await Bun.file(from).text(), data),
          );
        else await cp(from, to);
      }
    }
    await Bun.write(join(output, manifest), `course: ${course}\n`);
    await mkdir(dir);
    await cp(output, dir, {
      recursive: true,
      force: false,
      errorOnExist: true,
    });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
  if (opts.git) await Bun.$`git init --quiet`.cwd(dir);
  if (opts.sync) {
    const result = await withProgress("Installing dependencies…", () =>
      Bun.$`uv sync`.cwd(dir).quiet().nothrow(),
    );
    if (result.exitCode)
      throw Error(result.stderr.toString().trim() || "Dependency installation failed.");
  }
  projectCreated(dir, opts.sync);
}

export default new Command("init")
  .description("Create Project")
  .argument("[directory]")
  .option("-c, --course <id>", "Course ID (ml or atit)")
  .option("--ref <ref>", "Template branch or tag")
  .option("--local <directory>", "Local template checkout")
  .option("--sync", "Install dependencies with uv")
  .option("--git", "Initialize a Git repository")
  .action(init);

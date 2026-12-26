import { Command } from "commander";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { ask } from "../components/Prompt";
import { confirmSubmission } from "../components/Submission";
import { megabytes, withProgress } from "../components/Progress";
import { scanDirectory, zipDirectory } from "../lib/archive";
import {
  chooseCourse,
  configure,
  load,
  serverURL,
  titles,
} from "../lib/settings";
import { upload } from "../lib/upload";

type Options = { course?: string; yes?: boolean; gitignore?: boolean };

async function submit(input: string | undefined, opts: Options) {
  const path = resolve(
    input ??
      (opts.yes
        ? "."
        : await ask("File or project directory", {
            context: "Submit Project",
            fallback: ".",
            placeholder: ". (current workdir)",
          })),
  );
  const info = await stat(path);
  const directory = info.isDirectory();
  if (!directory && !info.isFile())
    throw Error("Choose a regular file or directory.");
  const course = await chooseCourse(
    directory ? path : dirname(path),
    opts.course,
  );
  const saved = await load(course);
  const server = serverURL(saved?.server);
  const token =
    saved?.token ??
    (await ask("Submission token", {
      context: titles[course],
      note: server,
      secret: true,
    }));
  if (!saved?.token) await configure(course, { server, token });

  const folder = directory
    ? await withProgress("Scanning files…", () =>
        scanDirectory(path, opts.gitignore),
      )
    : undefined;
  const files = folder?.files ?? [basename(path)];
  if (!opts.yes) {
    await confirmSubmission({
      course: titles[course],
      server,
      path,
      directory,
      files,
      bytes: folder?.bytes ?? info.size,
    });
  }

  const temp = folder
    ? await mkdtemp(join(tmpdir(), "hwg-upload-"))
    : undefined;
  try {
    const file =
      folder && temp
        ? await withProgress("Zipping…", (report) =>
            zipDirectory(folder, temp, (done, total) =>
              report("Zipping", done, total),
            ),
          )
        : Bun.file(path);
    const size = megabytes(file.size) + " MB";
    if (opts.yes) {
      console.log(
        `${titles[course]}  ${server}\n${path}\n${files.length} ${files.length === 1 ? "file" : "files"}  ${size}`,
      );
    }
    const result = await withProgress(`Uploading ${size}…`, (report) =>
      upload(file, { server, token }, (done, total) =>
        report("Uploading", done, total),
      ),
    );
    console.log(
      `Submitted ${result.submission_id}  version ${result.version}  ${result.is_late ? "late" : "on time"}`,
    );
  } finally {
    if (temp) await rm(temp, { recursive: true, force: true });
  }
}

export default new Command("submit")
  .description("Submit Project")
  .argument("[path]")
  .option("-c, --course <id>", "Course ID (ml or atit)")
  .option("-y, --yes", "Skip review and confirmation")
  .option("--no-gitignore", "Include ignored files")
  .action(submit);

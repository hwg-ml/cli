import { createReadStream, createWriteStream } from "node:fs";
import { lstat, readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import { pipeline } from "node:stream/promises";
import ignore from "ignore";
import { ZipFile } from "yazl";

export async function scanDirectory(path: string, useIgnore = true) {
  const files: string[] = [];
  async function visit(
    dir: string,
    prefix: string,
    excluded: (name: string) => boolean,
  ) {
    const rules = ignore();
    const gitignore = Bun.file(join(dir, ".gitignore"));
    if (useIgnore && (await gitignore.exists()))
      rules.add(await gitignore.text());
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const name = entry.name;
      if (
        name === ".git" ||
        /^\.env($|\.)/.test(name) ||
        entry.isSymbolicLink()
      )
        continue;
      const relative = name + (entry.isDirectory() ? "/" : "");
      if (excluded(relative) || rules.ignores(relative)) continue;
      if (entry.isDirectory()) {
        await visit(
          join(dir, name),
          prefix + relative,
          (child) =>
            excluded(relative + child) || rules.ignores(relative + child),
        );
      } else if (entry.isFile()) files.push(prefix + name);
    }
  }
  await visit(path, "", () => false);
  if (!files.length) throw Error("No files to submit.");
  files.sort();
  const entries = await Promise.all(
    files.map((name) => lstat(join(path, name))),
  );
  const bytes = entries.reduce((sum, entry) => sum + entry.size, 0);
  return { path, files, entries, bytes };
}

export async function zipDirectory(
  {
    path,
    files,
    entries,
    bytes: total,
  }: Awaited<ReturnType<typeof scanDirectory>>,
  temp: string,
  progress?: (done: number, total: number) => void,
) {
  await Promise.all(
    files.map(async (name, i) => {
      const current = await lstat(join(path, name));
      const { dev, ino, size, mtimeMs } = entries[i];
      if (
        !current.isFile() ||
        current.dev !== dev ||
        current.ino !== ino ||
        current.size !== size ||
        current.mtimeMs !== mtimeMs
      )
        throw Error(
          `${name} changed after scanning. Review the project again.`,
        );
    }),
  );
  let done = 0;
  progress?.(done, total);
  const output = join(temp, basename(path) + ".zip");
  const zip = new ZipFile();
  const written = pipeline(
    zip.outputStream,
    createWriteStream(output, { mode: 0o600 }),
  );
  zip.on("error", (error) => zip.outputStream.emit("error", error));
  files.forEach((name, i) => {
    const { size, mode, mtime } = entries[i];
    zip.addReadStreamLazy(
      basename(path) + "/" + name,
      { size, mode, mtime },
      (open) => {
        const input = createReadStream(join(path, name));
        input.on("error", (error) => zip.emit("error", error));
        input.on("data", (chunk) => {
          done += chunk.length;
          progress?.(done, total);
        });
        open(null, input);
      },
    );
  });
  zip.end();
  await written;
  return Bun.file(output);
}

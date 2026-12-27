import { mkdir, readFile, realpath, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { z } from "zod";
import { ask } from "../components/Prompt";

export const titles = {
  ml: "Machine Learning",
  atit: "Ausgwählte Themen der IT",
};
export const courseId = z.enum(["ml", "atit"]);
export type Course = z.infer<typeof courseId>;
export const defaultServer = "https://submissions.h4hn.de";
const settings = z.object({
  server: z.string(),
  token: z.string().min(1).optional(),
});
export type Settings = Required<z.infer<typeof settings>>;
export const manifest = ".hwg-ml.yaml";
export const settingsDirectory = () => join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "hwg-ml");

export async function findProject(dir: string) {
  let root = await realpath(dir);
  while (true) {
    const file = Bun.file(join(root, manifest));
    if (await file.exists()) {
      const data = z
        .object({ course: courseId })
        .parse(Bun.YAML.parse(await file.text()));
      return { root, course: data.course };
    }
    if (dirname(root) === root) return;
    root = dirname(root);
  }
}

function fileFor(id: string) {
  return join(settingsDirectory(), id + ".json");
}

async function read<T>(id: string, schema: z.ZodType<T>) {
  try {
    return schema.parse(JSON.parse(await readFile(fileFor(id), "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw Error(`Cannot read ${fileFor(id)}. Check the configuration file.`);
  }
}

async function save(id: string, data: unknown) {
  const file = fileFor(id);
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const temp = file + "." + crypto.randomUUID();
  await writeFile(temp, JSON.stringify(data), { mode: 0o600, flag: "wx" });
  await rename(temp, file);
}

export const load = (course: Course) => read(course, settings);
const workdirs = () => read("workdirs", z.record(z.string(), courseId));

export async function changeCourse(dir: string, selected?: Course) {
  const root = (await findProject(dir))?.root ?? (await realpath(dir));
  const course =
    selected ??
    courseId.parse(
      await ask("Choose a course for this workdir", {
        options: titles,
        note: root,
      }),
    );
  await save("workdirs", { ...(await workdirs()), [root]: course });
  return course;
}

export async function currentCourse(dir: string) {
  const project = await findProject(dir);
  const root = project?.root ?? (await realpath(dir));
  return (await workdirs())?.[root] ?? project?.course;
}

export async function chooseCourse(dir: string, requested?: string) {
  const course = await currentCourse(dir);
  if (course && requested && requested !== course)
    throw Error("Course does not match this workdir.");
  if (requested) return courseId.parse(requested);
  return course ?? changeCourse(dir);
}

export function serverURL(value = defaultServer) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    )
  )
    throw Error("Use HTTPS or a local test server.");
  if (url.username || url.password || url.search || url.hash)
    throw Error("Invalid submission server URL.");
  return url.href.replace(/\/$/, "");
}

export async function configure(course: Course, opts: Partial<Settings>) {
  const saved = await load(course);
  const server = serverURL(opts.server ?? saved?.server);
  const token = opts.token?.trim() || saved?.token;
  await save(course, settings.parse({ server, token }));
  console.log(`Saved settings for ${titles[course]}.`);
}

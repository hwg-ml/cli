import { lstat, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { withProgress } from "../components/Progress";
import { chooseCourse, titles } from "./settings";

const cms = "https://cms.h4hn.de";
type Item = {
  type: string;
  documentId: string;
  start: string;
  files?: { name: string; url: string }[];
};
type Course = { name: string; slug: string; lectures: Item[] };

async function get(path: string) {
  const url = new URL(path, cms);
  if (url.origin !== cms) throw Error("Unexpected material URL.");
  const response = await fetch(url);
  if (!response.ok) throw Error(`CMS returned ${response.status} for ${path}`);
  return response;
}

export async function saveMaterial(
  root: string,
  name: string,
  data: Uint8Array,
) {
  const segments = name.split("/");
  if (segments.some((s) => !s || s === "." || s === ".." || /[\\:]/.test(s)))
    throw Error("Invalid material path.");
  const file = segments.pop()!;
  for (const folder of segments) {
    root = join(root, folder);
    try {
      await mkdir(root);
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code !== "EEXIST" ||
        !(await lstat(root)).isDirectory()
      )
        throw error;
    }
  }
  try {
    await writeFile(join(root, file), data, { flag: "wx" });
    console.log("Downloaded", name);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
}

export async function update(
  kind: "lectures" | "exercises",
  output: string = kind,
  requested?: string,
) {
  const course = requested ?? (await chooseCourse("."));
  const label = Object.hasOwn(titles, course)
    ? titles[course as keyof typeof titles]
    : course;
  return withProgress(`Updating ${kind} for ${label}…`, () =>
    download(kind, output, label),
  );
}

async function download(
  kind: "lectures" | "exercises",
  output: string,
  label: string,
) {
  const { data } = (await (
    await get("/api/courses?populate=lectures")
  ).json()) as { data: Course[] };
  const selected = data.find((c) => c.name === label || c.slug === label);
  if (!selected) throw Error(`Course not found: ${label}`);
  const type = kind.slice(0, -1);
  const items = selected.lectures.filter((item) => item.type === type);
  if (!items.length) return console.log(`No ${kind} yet.`);
  const query = new URLSearchParams({
    "filters[type][$eq]": type,
    populate: "*",
  });
  for (const item of items)
    query.append("filters[documentId][$in]", item.documentId);
  const result = (await (await get("/api/lectures?" + query)).json()) as {
    data: Item[];
  };
  await mkdir(output, { recursive: true });
  for (const item of result.data.sort((a, b) =>
    a.start.localeCompare(b.start),
  )) {
    for (const { name, url } of item.files ?? []) {
      if (kind === "lectures") {
        if (
          /\.pdf$/i.test(name) &&
          !(await Bun.file(join(output, name)).exists())
        )
          await saveMaterial(output, name, await (await get(url)).bytes());
        continue;
      }
      const id = name.match(/^e\d+/)?.[0];
      if (!id) continue;
      const bytes = await (await get(url)).bytes();
      if (!/\.zip$/i.test(name))
        await saveMaterial(output, id + "/" + name, bytes);
      else
        for (const [path, content] of Object.entries(unzipSync(bytes))) {
          if (path.endsWith("/") || /__MACOSX|\._/.test(path)) continue;
          await saveMaterial(
            output,
            path.startsWith(id + "/") ? path : id + "/" + path,
            content,
          );
        }
    }
  }
  console.log(`Updated ${output}. Existing files were kept.`);
}

import { afterAll, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readdir,
  rm,
  stat,
  symlink,
  truncate,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { unzipSync } from "fflate";
import { scanDirectory, zipDirectory } from "../src/lib/archive";
import {
  chooseCourse,
  configure,
  load,
  changeCourse,
} from "../src/lib/settings";
import { init } from "../src/commands/init";
import { upload } from "../src/lib/upload";
import { saveMaterial } from "../src/lib/materials";

const root = await mkdtemp(join(tmpdir(), "hwg-test-"));
const original = process.env.XDG_CONFIG_HOME;
process.env.XDG_CONFIG_HOME = root;
afterAll(async () => {
  if (original) process.env.XDG_CONFIG_HOME = original;
  else delete process.env.XDG_CONFIG_HOME;
  await rm(root, { recursive: true, force: true });
});

test("layers share one registry and cannot overwrite a project", async () => {
  const local = join(root, "registry");
  await Bun.write(
    join(local, "registry.json"),
    JSON.stringify({ version: 1, courses: { ml: "ML", atit: "IT" } }),
  );
  await Bun.write(join(local, "templates/base/.gitignore"), ".venv");
  for (const course of ["ml", "atit"] as const) {
    await Bun.write(
      join(local, "templates/courses", course, "src/main.py.eta"),
      "<%= it.name %>",
    );
    const dir = join(root, course);
    await init(dir, { local, course });
    expect(await Bun.file(join(dir, ".gitignore")).text()).toBe(".venv");
    expect(await Bun.file(join(dir, "src/main.py")).text()).toBe(course);
    expect(
      Bun.YAML.parse(await Bun.file(join(dir, ".hwg-ml.yaml")).text()),
    ).toEqual({ course });
    expect(await chooseCourse(join(dir, "src"))).toBe(course);
    await changeCourse(dir, "atit");
    expect(await chooseCourse(join(dir, "src"))).toBe("atit");
    await expect(chooseCourse(dir, "wrong")).rejects.toThrow("does not match");
    await expect(init(dir, { local, course })).rejects.toThrow("EEXIST");
  }
  await expect(
    init(join(root, "other"), { local, course: "../" }),
  ).rejects.toThrow("Unknown course");
});

function interactive(cwd: string, ...args: string[]) {
  let screen = "";
  const cli = Bun.spawn(
    [process.execPath, join(import.meta.dir, "../src/index.ts"), ...args],
    {
      cwd,
      env: {
        XDG_CONFIG_HOME: root,
        TMPDIR: root,
        NO_COLOR: "1",
        TERM: "xterm",
      },
      terminal: {
        data: (_, chunk) => {
          screen += Buffer.from(chunk).toString();
        },
      },
    },
  );
  async function press(keys: string, expected: string) {
    screen = "";
    if (keys) cli.terminal!.write(keys);
    for (let i = 0; i < 100 && !screen.includes(expected); i++)
      await Bun.sleep(10);
    expect(screen).toContain(expected);
    await Bun.sleep(35); // Let Ink attach input handlers when switching screens.
    return screen;
  }
  return {
    press,
    async cancel() {
      cli.terminal!.write("\x1b");
      expect(await cli.exited).toBe(0);
    },
    [Symbol.dispose]() {
      if (cli.exitCode === null) cli.kill();
      cli.terminal!.close();
    },
  };
}

test.skipIf(process.platform === "win32")(
  "wizard preserves edits and waits for confirmation",
  async () => {
    const cwd = join(root, "wizard");
    await mkdir(cwd);
    await changeCourse(cwd, "atit");
    using session = interactive(cwd, "init", "--local", root);
    const { press } = session;
    await press("", "❯ Ausgwählte Themen der IT");
    await press("\r", "Project name");
    await press("demo", "./demo");
    await press("\r", "[✓] Install dependencies");
    await press(" ", "[ ] Install dependencies");
    await press("\r", "Go back");
    await press("\x1b[Z", "[ ] Install dependencies");
    await press("\x1b[Z", "./demo");
    await press("\r", "[ ] Install dependencies");
    const screen = await press("\r", "Go back");
    expect(screen).toContain("Ausgwählte Themen der IT");
    expect(screen).toContain("Esc back");
    await press("\x1b", "[ ] Install dependencies");
    await press("\x1b", "./demo");
    await press("\x1b", "Esc cancel");
    await press("\r", "./demo");
    await press("\x1b", "❯ Ausgwählte Themen der IT");
    await session.cancel();
    expect(existsSync(join(cwd, "demo"))).toBeFalse();
  },
);

test.skipIf(process.platform === "win32")(
  "Esc returns from Create Project to the main menu",
  async () => {
    const cwd = join(root, "home");
    await mkdir(cwd);
    await changeCourse(cwd, "ml");
    using session = interactive(cwd);
    await session.press("", "What would you like to do?");
    await session.press("\x1b[A", "❯ Create Project");
    await session.press("\r", "Which course are you attending?");
    const home = await session.press("\x1b", "What would you like to do?");
    expect(home).toContain("❯ Create Project");
    await session.cancel();
  },
);

test.skipIf(process.platform === "win32")(
  "canceling Submit Project restores the main menu selection",
  async () => {
    const cwd = join(root, "submit-menu");
    await Bun.write(join(cwd, "task.py"), "pass");
    await changeCourse(cwd, "atit");
    using session = interactive(cwd);
    const { press } = session;
    const home = "❯ Submit Project";
    await press("", "What would you like to do?");
    await press("\x1b[A", "❯ Create Project");
    await press("\x1b[A", home);
    await press("\r", "File or project directory");
    await press("\x1b", home);
    await press("\r", "File or project directory");
    await press("\r", "Submission token");
    await press("\x1b", home);

    await configure("atit", { server: "http://127.0.0.1:1", token: "test" });
    for (const cancel of ["\x1b", "\r"]) {
      await press("\r", "File or project directory");
      await press("\r", "❯ Cancel");
      await press(cancel, home);
    }
    await session.cancel();
  },
);

test.skipIf(process.platform === "win32")(
  "submission review stays in the panel and returns without uploading",
  async () => {
    const cwd = join(root, "review");
    await Bun.write(join(cwd, "task.py"), "pass");
    await Bun.write(join(cwd, "notes.md"), "notes");
    await truncate(join(cwd, "notes.md"), 1_000_000);
    await changeCourse(cwd, "ml");
    await configure("ml", {
      server: "http://127.0.0.1:1",
      token: "test-secret",
    });
    using session = interactive(cwd, "submit", ".");
    const screen = await session.press("", "❯ Cancel");
    expect(screen).toContain("Submit Project");
    expect(screen).toContain("2 files");
    expect(screen).toContain("1.00 MB");
    expect(
      (await readdir(root)).some((name) => name.startsWith("hwg-upload-")),
    ).toBeFalse();
    expect(screen).toContain("Machine Learning");
    expect(screen).not.toContain("test-secret");
    await session.press("\x1b[C", "❯ Review files");
    await session.press("\r", "❯ notes.md");
    await session.press("\x1b[B", "❯ task.py");
    await session.press("\x1b", "❯ Review files");
    await session.press("\x1b[C", "❯ Submit now");
    await session.cancel();
  },
);

test("server changes work with or without a saved token", async () => {
  const configHome = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = join(root, "server-test");
  try {
    await configure("ml", { server: "https://first.example" });
    expect(await load("ml")).toEqual({ server: "https://first.example" });
    await configure("ml", { token: "original" });
    await configure("ml", { server: "https://second.example", token: "" });
    expect(await load("ml")).toEqual({
      server: "https://second.example",
      token: "original",
    });
    await configure("ml", { token: "replacement" });
    expect(await load("ml")).toEqual({
      server: "https://second.example",
      token: "replacement",
    });
  } finally {
    process.env.XDG_CONFIG_HOME = configHome;
  }
});

test("workdirs choose independently and share the course token", async () => {
  const a = join(root, "first");
  const b = join(root, "second");
  await mkdir(a);
  await mkdir(b);
  await changeCourse(a, "ml");
  expect(await Bun.file(join(b, ".hwg-ml.yaml")).exists()).toBeFalse();
  await changeCourse(b, "ml");
  await configure("ml", { token: "shared" });
  expect((await load(await chooseCourse(b)))?.token).toBe("shared");
  await changeCourse(b, "atit");
  expect(await chooseCourse(a)).toBe("ml");
  expect(await chooseCourse(b)).toBe("atit");
  expect((await load(await chooseCourse(a)))?.token).toBe("shared");
});

test("credentials stay separate and private", async () => {
  for (const course of ["ml", "atit"] as const) {
    await configure(course, { token: "test-" + course });
    expect(
      (await stat(join(root, "hwg-ml", course + ".json"))).mode & 0o777,
    ).toBe(0o600);
  }
  expect((await load("ml"))?.token).toBe("test-ml");
  expect((await load("atit"))?.token).toBe("test-atit");
});

test("archive honors ignores, excludes secrets and skips symlinks", async () => {
  const path = join(root, "archive");
  for (const name of [
    "keep.py",
    ".git/config",
    ".env",
    ".venv/lib.py",
    "data/a.csv",
  ]) {
    await Bun.write(join(path, name), "content");
  }
  await symlink(join(path, ".env"), join(path, "secret"));
  await Bun.write(join(path, ".gitignore"), ".venv/\n");
  await Bun.write(join(path, "data/.gitignore"), "*.csv");
  const selection = await scanDirectory(path);
  await Bun.write(join(path, "late.py"), "not reviewed");
  const file = await zipDirectory(selection, root);
  expect(Object.keys(unzipSync(await file.bytes())).sort()).toEqual([
    "archive/.gitignore",
    "archive/data/.gitignore",
    "archive/keep.py",
  ]);
  expect((await scanDirectory(path, false)).files).toContain(".venv/lib.py");
  await Bun.write(join(path, "keep.py"), "changed contents");
  await expect(zipDirectory(selection, root)).rejects.toThrow(
    "changed after scanning",
  );
});

test("zipping reports input bytes within a large file and skips ignored data", async () => {
  const path = join(root, "large");
  await Bun.write(join(path, "data.bin"), new Uint8Array(2_000_000));
  await Bun.write(join(path, ".env"), "ignored");
  const counts: number[] = [];
  const file = await zipDirectory(
    await scanDirectory(path),
    root,
    (done, total) => counts.push(total - done),
  );
  expect(counts[0]).toBe(2_000_000);
  expect(counts.some((n) => n > 0 && n < 2_000_000)).toBeTrue();
  expect(counts.at(-1)).toBe(0);
  expect(unzipSync(await file.bytes())["large/data.bin"].length).toBe(
    2_000_000,
  );
});

test("material downloads keep edits and reject traversal", async () => {
  const data = new Uint8Array([1]);
  await saveMaterial(root, "e01/Task/main.py", data);
  await saveMaterial(root, "e01/Task/main.py", new Uint8Array([2]));
  expect(await Bun.file(join(root, "e01/Task/main.py")).bytes()).toEqual(data);
  await expect(saveMaterial(root, "../escape", data)).rejects.toThrow();
});

test("standard and multipart uploads, including abort", async () => {
  const events: string[] = [];
  let fail = false;
  const second = Promise.withResolvers<void>();
  const finished: string[] = [];
  const receipt = { submission_id: "id", version: 2, is_late: false };
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    maxRequestBodySize: 64 * 1024 ** 2,
    async fetch(req) {
      const url = new URL(req.url);
      const route = url.pathname;
      events.push(route);
      if (route === "/storage") {
        const length = String((await req.arrayBuffer()).byteLength);
        if (req.headers.get("content-length") !== length)
          return new Response(null, { status: 411 });
        events.push(length);
        if (req.headers.has("authorization") || fail)
          return new Response(null, { status: 403 });
        const part = url.searchParams.get("part");
        if (part === "1") await Promise.race([second.promise, Bun.sleep(2000)]);
        if (part === "2") second.resolve();
        if (part) finished.push(part);
        return new Response(null, { headers: { etag: `"tag-${part}"` } });
      }
      if (req.headers.get("authorization") !== "test")
        return new Response(null, { status: 401 });
      const storage = url.origin + "/storage";
      if (route === "/submit")
        return Response.json({ ...receipt, upload_url: storage });
      if (route.endsWith("/initiate"))
        return Response.json({
          ...receipt,
          upload_id: "u",
          bucket_name: "b",
          object_name: "o",
        });
      if (route.endsWith("/part")) {
        const part = new URLSearchParams(await req.text()).get("part_number");
        return Response.json({ presigned_url: storage + "?part=" + part });
      }
      if (route.endsWith("/complete")) {
        const { parts } = (await req.json()) as {
          parts: { etag: string; part_number: number }[];
        };
        if (
          parts.length !== 2 ||
          parts.some(
            (p, i) => p.part_number !== i + 1 || p.etag !== `tag-${i + 1}`,
          )
        )
          return new Response(null, { status: 400 });
      }
      return Response.json({});
    },
  });
  try {
    const target = join(root, "test.zip");
    const settings = { server: server.url.origin, token: "test" };
    await Bun.write(target, "1234");
    expect(await upload(Bun.file(target), settings)).toEqual(receipt);
    expect(events).toEqual(["/submit", "/storage", "4"]);
    const partSize = 50 * 1024 ** 2;
    const size = partSize + 2_000_000;
    await truncate(target, size);
    const progress: number[] = [];
    expect(
      await upload(Bun.file(target), settings, (done, total) =>
        progress.push(total - done),
      ),
    ).toEqual(receipt);
    expect(progress[0]).toBe(size);
    expect(
      progress.some((left) => left > size - partSize && left < size),
    ).toBeTrue();
    expect(
      progress.some((left) => left > 0 && left < size - partSize),
    ).toBeTrue();
    expect(
      progress.every((left, i) => !i || left < progress[i - 1]),
    ).toBeTrue();
    expect(progress.at(-1)).toBe(0);
    expect(events).toContain("52428800");
    expect(events).toContain("2000000");
    expect(finished).toEqual(["2", "1"]);
    expect(events.at(-1)).toBe("/submit/multipart/complete");
    fail = true;
    await expect(upload(Bun.file(target), settings)).rejects.toThrow();
    expect(events.at(-1)).toBe("/submit/multipart/abort");
    expect(events.filter((e) => e.endsWith("/abort"))).toHaveLength(1);
  } finally {
    server.stop(true);
  }
}, 20000);

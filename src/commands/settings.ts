import { Command } from "commander";
import { showForm } from "../components/Form";
import {
  changeCourse,
  configure,
  courseId,
  currentCourse,
  defaultServer,
  load,
  serverURL,
  titles,
} from "../lib/settings";

export async function configuration(requested?: string) {
  const initial = courseId.parse(
    requested ?? (await currentCourse(".")) ?? "ml",
  );
  const saved: Record<string, { server: string; hasToken: boolean }> = {};
  for (const id of courseId.options) {
    const data = await load(id);
    saved[id] = {
      server: data?.server ?? defaultServer,
      hasToken: !!data?.token,
    };
  }

  const result = await showForm({
    title: "Settings",
    submit: "Save changes",
    initial,
    courses: titles,
    fields: (course) => [
      { type: "course", label: "Course" },
      {
        type: "password",
        name: "token",
        label: "Submission token",
        perCourse: true,
        placeholder: saved[course].hasToken ? "••••••••  (saved)" : "Not set",
      },
      {
        type: "text",
        name: "server",
        label: "Server",
        perCourse: true,
        placeholder: saved[course].server,
      },
    ],
    validate({ course, text }) {
      const current = saved[course].server;
      const server = serverURL(text.server || current);
      return { course: courseId.parse(course), server, token: text.token };
    },
  });
  if (!result) return;
  if (result.token || result.server !== saved[result.course].server) {
    await configure(result.course, result);
  }
  await changeCourse(".", result.course);
}

export default new Command("config")
  .description("Settings")
  .option("-c, --course <id>", "Course ID (ml or atit)")
  .action((opts) => configuration(opts.course));

import { useRef, useState } from "react";
import { Box, render, Text, useApp, useInput, useWindowSize } from "ink";
import { PasswordInput, TextInput } from "@inkjs/ui";
import { blue, cream, Header } from "./Header";

type Field =
  | { type: "course"; label: string }
  | {
      type: "text" | "password";
      name: string;
      label: string;
      placeholder?: string;
      perCourse?: boolean;
    };

type Values = { course: string; text: Record<string, string> };
type Form<T> = {
  title: string;
  submit: string;
  courses: Record<string, string>;
  initial: string;
  fields: (course: string) => Field[];
  validate: (values: Values) => T;
};

function FormView<T>({ form, clear }: { form: Form<T>; clear: () => void }) {
  const { columns, rows } = useWindowSize();
  const { exit } = useApp();
  const [focus, select] = useState(0);
  const [course, setCourse] = useState(form.initial);
  const [error, setError] = useState("");
  const fields = form.fields(course);
  const text = useRef<Record<string, string>>({});
  const wide = columns >= 56;
  const field = fields[focus];
  const finish = (result?: T) => {
    clear();
    exit(result);
  };

  useInput((input, key) => {
    if (key.escape) return finish();
    setError("");
    if (key.tab || key.upArrow || key.downArrow || (key.return && field)) {
      const count = fields.length + 2;
      const back = key.upArrow || (key.tab && key.shift);
      return select((i) => (i + (back ? -1 : 1) + count) % count);
    }
    const arrow = key.leftArrow || key.rightArrow;
    if (field?.type === "course" && (arrow || input === " ")) {
      const ids = Object.keys(form.courses);
      setCourse(
        ids[
          (ids.indexOf(course) + (key.leftArrow ? -1 : 1) + ids.length) %
            ids.length
        ],
      );
      for (const f of fields)
        if ("perCourse" in f && f.perCourse) delete text.current[f.name];
    } else if (!field && arrow) {
      select(fields.length + Number(key.rightArrow));
    } else if (!field && key.return) {
      if (focus > fields.length) return finish();
      try {
        finish(form.validate({ course, text: text.current }));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Check the form values.");
      }
    }
  });

  function control(f: Field, active: boolean) {
    if (f.type === "course")
      return <Text color={cream}>❮ {form.courses[course]} ❯</Text>;
    const Input = f.type === "password" ? PasswordInput : TextInput;
    return (
      <Input
        key={f.perCourse ? course : f.name}
        isDisabled={!active}
        placeholder={f.placeholder}
        onChange={(value) => {
          text.current[f.name] = value.trim();
        }}
      />
    );
  }

  const hint =
    field?.type === "course"
      ? "↔ change"
      : field
        ? "Enter next"
        : "Enter confirm";

  return (
    <Box
      width={Math.min(columns, 76)}
      flexDirection="column"
      borderStyle="round"
      borderColor={blue}
      paddingX={1}
    >
      <Header context={form.title} wide={rows >= 18} />
      {fields.map((f, i) => (
        <Box
          key={f.label}
          flexDirection={wide ? "row" : "column"}
          marginBottom={rows >= 22 && wide && i < fields.length - 1 ? 1 : 0}
        >
          <Box width={wide ? 25 : undefined}>
            <Text bold={focus === i} color={focus === i ? blue : cream}>
              {focus === i ? "❯ " : "  "}
              {f.label}
            </Text>
          </Box>
          <Box flexGrow={1} flexShrink={1} paddingLeft={wide ? 0 : 2}>
            {control(f, focus === i)}
          </Box>
        </Box>
      ))}
      {error && (
        <Text color={cream} bold>
          {error}
        </Text>
      )}
      <Box marginY={rows >= 18 ? 1 : 0} gap={1} justifyContent="flex-end">
        {[form.submit, "Cancel"].map((label, i) => (
          <Text key={label} color={blue} inverse={focus === fields.length + i}>
            {focus === fields.length + i ? "❯ " : "  "}[ {label} ]
          </Text>
        ))}
      </Box>
      <Text color={blue}>
        {wide ? "Tab / Shift+Tab move" : "Tab move"} {hint} Esc cancel
      </Text>
    </Box>
  );
}

export async function showForm<T>(form: Form<T>) {
  if (!process.stdin.isTTY)
    throw Error(`Interactive input required: ${form.title}`);
  const app = render(<FormView form={form} clear={() => app.clear()} />);
  try {
    return (await app.waitUntilExit()) as T | undefined;
  } finally {
    app.cleanup();
  }
}

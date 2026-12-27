import { useState } from "react";
import { basename, join, relative } from "node:path";
import { Box, render, renderToString, Text, useApp, useInput, useWindowSize } from "ink";
import { TextInput } from "@inkjs/ui";
import { type Course, titles } from "../lib/settings";
import { blue, cream, Header } from "./Header";
import { Menu } from "./Menu";

const steps = ["Course", "Project", "Setup", "Review"];
const setup = [
  [
    "sync",
    "Install dependencies",
    "Use uv to create a virtual environment and install Python packages.",
  ],
  [
    "git",
    "Initialize Git repository",
    "Start tracking changes with Git in the new project directory.",
  ],
] as const;

type Project = { course: Course; dir: string; sync: boolean; git: boolean };
type Props = {
  initial: Course;
  fromMenu: boolean;
  validate: (name: string, dir: string) => void;
};

function Wizard({
  initial,
  fromMenu,
  validate,
  clear,
}: Props & { clear: () => void }) {
  const { columns, rows } = useWindowSize();
  const { exit } = useApp();
  const [step, go] = useState(0);
  const [course, setCourse] = useState(initial);
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [editingParent, focusParent] = useState(false);
  const [option, select] = useState(0);
  const [choices, setChoices] = useState({ sync: true, git: true });
  const [error, setError] = useState("");
  const project = name.trim() || "my-project";
  const folder = parent.trim() || ".";
  const dir = join(folder, project);
  const location = folder === "." ? "./" + dir : dir;
  const wide = columns >= 54;
  const space = rows >= 18 ? 1 : 0;
  const finish = (result?: Project) => {
    clear();
    exit(result);
  };

  useInput((input, key) => {
    setError("");
    if (key.escape && step === 0) return finish();
    if (key.escape || (key.tab && key.shift)) return go(Math.max(0, step - 1));
    const move = key.tab || key.upArrow || key.downArrow;
    if (step === 1) {
      if (move) return focusParent(!editingParent);
      if (key.return) {
        try {
          validate(project, dir);
          go(2);
        } catch (e) {
          setError((e as Error).message);
        }
      }
    }
    if (step === 2) {
      if (move) return select(1 - option);
      const [keyName] = setup[option];
      if (input === " ")
        setChoices({ ...choices, [keyName]: !choices[keyName] });
      if (key.return) go(3);
    }
  });

  const hints = [
    "↑↓ Move",
    "Tab switch field",
    "↑↓ Move   Space toggle",
    "↑↓ Move",
  ];
  return (
    <Box
      width={Math.min(columns, 76)}
      flexDirection="column"
      borderStyle="round"
      borderColor={blue}
      paddingX={1}
    >
      <Header
        wide={!!space}
        context="Create Project"
        status={`${step + 1} / ${steps.length}`}
      />
      <Box marginBottom={space}>
        {steps.map((label, i) => (
          <Text
            key={label}
            bold={step === i}
            color={i <= step ? blue : cream}
            dimColor={i > step}
          >
            {i > 0 && (wide ? " ─── " : " ")}
            {i < step ? "✓" : step === i ? "●" : "○"} {label}
          </Text>
        ))}
      </Box>
      {step === 0 && (
        <>
          <Text color={cream} bold>
            Which course are you attending?
          </Text>
          <Menu
            options={titles}
            initial={course}
            onSelect={(id) => {
              setCourse(id as Course);
              go(1);
            }}
          />
        </>
      )}
      {step === 1 && (
        <>
          <Text color={cream} bold>
            What would you like to name your project?
          </Text>
          <Box>
            <Text color={blue}>{editingParent ? "  " : "❯ "}Project name </Text>
            <TextInput
              defaultValue={name}
              placeholder="my-project"
              isDisabled={editingParent}
              onChange={setName}
            />
          </Box>
          <Box>
            <Text color={blue}>
              {editingParent ? "❯ " : "  "}Parent folder{" "}
            </Text>
            <TextInput
              defaultValue={parent}
              placeholder=". (current workdir)"
              isDisabled={!editingParent}
              onChange={setParent}
            />
          </Box>
          <Text color={cream} dimColor>
            Location {location}
          </Text>
          {error && (
            <Text color={cream} bold>
              {error}
            </Text>
          )}
        </>
      )}
      {step === 2 && (
        <>
          {setup.map(([id, label], i) => (
            <Text
              key={id}
              color={i === option ? blue : cream}
              bold={i === option}
            >
              {i === option ? "❯ " : "  "}
              {choices[id] ? "[✓]" : "[ ]"} {label}
            </Text>
          ))}
          <Text color={cream} dimColor>
            {setup[option][2]}
          </Text>
        </>
      )}
      {step === 3 && (
        <>
          {Object.entries({
            Course: titles[course],
            Project: project,
            Directory: location,
            Dependencies: choices.sync ? "Yes" : "No",
            Git: choices.git ? "Yes" : "No",
          }).map(([label, value]) => (
            <Text key={label} color={cream}>
              <Text dimColor>{label.padEnd(16)}</Text>
              {value}
            </Text>
          ))}
          <Box marginTop={space}>
            <Menu
              options={{ create: "Create project", back: "Go back" }}
              onSelect={(id) =>
                id === "back" ? go(2) : finish({ course, dir, ...choices })
              }
            />
          </Box>
        </>
      )}
      <Box marginTop={space} flexWrap="wrap" columnGap={3}>
        <Text color={blue}>{hints[step]}</Text>
        <Text color={blue}>Enter {step === 3 ? "select" : "continue"}</Text>
        <Text color={blue}>
          {step === 0 && !fromMenu ? "Esc cancel" : "Esc back"}
        </Text>
      </Box>
    </Box>
  );
}

export async function projectWizard(props: Props) {
  if (!process.stdin.isTTY)
    throw Error("Interactive input required: Create Project");
  const app = render(<Wizard {...props} clear={() => app.clear()} />);
  try {
    return (await app.waitUntilExit()) as Project | undefined;
  } finally {
    app.cleanup();
  }
}

export function projectCreated(dir: string, synced = false) {
  const path = relative(process.cwd(), dir);
  const target = /^[\w./-]+$/.test(path) && !path.startsWith("-")
    ? path
    : process.platform === "win32"
      ? "'" + path.replaceAll("'", "''") + "'"
      : Bun.$.escape(path.startsWith("-") ? "./" + path : path);
  const steps = [["Open project", "cd " + target]];
  if (!synced) steps.push(["Install dependencies", "uv sync"]);
  steps.push(["Set submission token", "hwg-ml settings"]);

  const columns = process.stdout.columns || 80;
  console.log(renderToString(
    <Box flexDirection="column" marginY={1}>
      <Text bold color={blue}>✓ Created {basename(dir)}</Text>
      <Box flexDirection="column" marginTop={1} paddingLeft={2}>
        {steps.map(([label, command]) => (
          <Box key={label} flexDirection={columns < 42 ? "column" : "row"}>
            <Box width={22}><Text color={cream}>{label}</Text></Box>
            <Text color={blue}><Text dimColor>$ </Text><Text bold>{command}</Text></Text>
          </Box>
        ))}
      </Box>
    </Box>,
    { columns },
  ));
}

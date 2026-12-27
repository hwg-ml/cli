import { homedir } from "node:os";
import { sep } from "node:path";
import { useState } from "react";
import { Box, render, Text, useApp, useInput, useWindowSize } from "ink";
import { blue, cream, Header } from "./Header";
import { megabytes } from "./Progress";
import { Cancelled } from "./Prompt";

type Selection = {
  course: string;
  server: string;
  path: string;
  directory: boolean;
  files: string[];
  bytes: number;
};
const actions = ["Cancel", "Review files", "Submit now"];

function Submission({
  selection,
  clear,
}: {
  selection: Selection;
  clear: () => void;
}) {
  const { course, server, path, directory, files, bytes } = selection;
  const { columns, rows } = useWindowSize();
  const { exit } = useApp();
  const [action, select] = useState(0);
  const [index, browse] = useState(-1);
  const reviewing = index >= 0;
  const wide = columns >= 56;
  const gap = rows >= 14 ? 1 : 0;
  const count = Math.max(1, Math.min(12, rows - 9));
  const start = Math.floor(index / count) * count;
  const status = reviewing
    ? `${index + 1} / ${files.length}`
    : `${files.length} ${files.length === 1 ? "file" : "files"}   ${megabytes(bytes)} MB`;
  const inHeader = columns >= status.length + 36;
  const source = path.startsWith(homedir() + sep)
    ? "~" + path.slice(homedir().length)
    : path;

  useInput((_, key) => {
    const back = key.leftArrow || key.upArrow || (key.tab && key.shift);
    const next = key.rightArrow || key.downArrow || key.tab;
    if (reviewing) {
      if (key.escape || key.return) return browse(-1);
      const delta = key.pageUp
        ? -count
        : key.pageDown
          ? count
          : back
            ? -1
            : next
              ? 1
              : 0;
      return browse(Math.max(0, Math.min(files.length - 1, index + delta)));
    }
    if (back || next)
      return select(
        (action + (back ? -1 : 1) + actions.length) % actions.length,
      );
    if (key.return && actions[action] === "Review files") return browse(0);
    if (key.escape || key.return) {
      clear();
      exit(key.return && actions[action] === "Submit now");
    }
  });

  return (
    <Box
      width={Math.min(columns, 76)}
      flexDirection="column"
      borderStyle="round"
      borderColor={blue}
      paddingX={1}
    >
      <Header
        wide={!!gap}
        context={reviewing ? "Review Files" : "Submit Project"}
        status={inHeader ? status : undefined}
      />
      {!inHeader && (
        <Box marginBottom={gap}>
          <Text color={blue}>{status}</Text>
        </Box>
      )}
      {reviewing ? (
        <>
          {files.slice(start, start + count).map((name, i) => {
            const active = start + i === index;
            return (
              <Text
                key={name}
                wrap={active ? "hard" : "truncate-middle"}
                color={active ? blue : cream}
              >
                {active ? "❯ " : "  "}
                {name}
              </Text>
            );
          })}
          <Box marginTop={gap}>
            <Text color={blue}>
              ↑↓ Browse {wide && "PgUp/PgDn Page   "}Esc back
            </Text>
          </Box>
        </>
      ) : (
        <>
          {Object.entries({
            Course: course,
            Server: server,
            [directory ? "Folder" : "File"]: source,
          }).map(([label, value]) => (
            <Box key={label}>
              <Box width={10} flexShrink={0}>
                <Text color={cream} dimColor>
                  {label}
                </Text>
              </Box>
              <Text color={cream} bold={label === "Course"} wrap="hard">
                {value}
              </Text>
            </Box>
          ))}
          <Box
            marginY={gap}
            flexDirection={wide ? "row" : "column"}
            gap={wide ? 2 : 0}
            justifyContent="flex-end"
          >
            {actions.map((label, i) => (
              <Text
                key={label}
                bold={action === i}
                inverse={action === i}
                color={action === i ? blue : cream}
              >
                {action === i ? " ❯ " : "   "}
                {label}
                {"  "}
              </Text>
            ))}
          </Box>
          <Text color={blue}>
            {wide ? "↔" : "↑↓"} Move Enter select Esc cancel
          </Text>
        </>
      )}
    </Box>
  );
}

export async function confirmSubmission(selection: Selection) {
  if (!process.stdin.isTTY)
    throw Error("Interactive input required: Submit Project");
  const app = render(
    <Submission selection={selection} clear={() => app.clear()} />,
  );
  try {
    if ((await app.waitUntilExit()) !== true) throw new Cancelled();
  } finally {
    app.cleanup();
  }
}

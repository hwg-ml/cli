import { render, Text, useWindowSize } from "ink";
import { useSpinner } from "@inkjs/ui";
import { blue, cream } from "./Header";

export function megabytes(bytes: number) {
  return bytes > 0 && bytes < 10_000 ? "<0.01" : (bytes / 1_000_000).toFixed(2);
}

type Status = { label: string; done?: number; total?: number };

function Progress({ read }: { read: () => Status }) {
  const { frame } = useSpinner({});
  const { columns } = useWindowSize();
  const { label, done = 0, total } = read();
  const ratio = total ? Math.min(1, done / total) : 1;
  const filled = Math.floor(ratio * 16);
  return (
    <Text color={cream}>
      <Text color={blue}>{frame}</Text> {label}
      {total !== undefined && (
        <>
          {columns >= 62 && (
            <Text color={blue}>
              {" "}
              {"━".repeat(filled)}
              <Text dimColor>{"─".repeat(16 - filled)}</Text>
            </Text>
          )}
          {columns >= 44 && `  ${Math.floor(ratio * 100)}%`}
          {"  "}
          {megabytes(done)} / {megabytes(total)} MB
        </>
      )}
    </Text>
  );
}

type Report = (label: string, done: number, total: number) => void;

export async function withProgress<T>(
  label: string,
  run: (report: Report) => Promise<T>,
) {
  if (!process.stdout.isTTY) return run(() => {});
  // The spinner samples the latest counts on each frame, independent of chunk size.
  let status: Status = { label };
  const app = render(<Progress read={() => status} />);
  try {
    return await run((label, done, total) => {
      status = { label, done, total };
    });
  } finally {
    app.clear();
    app.unmount();
    app.cleanup();
  }
}

import { Box, render, Text, useApp, useInput, useWindowSize } from "ink";
import { PasswordInput, TextInput } from "@inkjs/ui";
import { blue, cream, Header } from "./Header";
import { Menu } from "./Menu";

type Prompt = {
  title: string;
  options?: Record<string, string>;
  initial?: string;
  right?: string;
  secret?: boolean;
  fallback?: string;
  placeholder?: string;
  context?: string;
  token?: boolean;
  note?: string;
  back?: string;
};

function Question({ prompt, clear }: { prompt: Prompt; clear: () => void }) {
  const {
    title,
    options,
    right,
    secret,
    fallback,
    placeholder,
    context,
    token,
    note,
    back,
  } = prompt;
  const { exit } = useApp();
  const { columns, rows } = useWindowSize();
  const width = Math.min(columns, right ? 76 : 64);
  const wide = columns >= 60 && rows >= 16;
  const side = columns >= 48 ? right : undefined;
  const finish = (answer?: string) => {
    clear();
    exit(answer);
  };
  useInput((_, key) => {
    if (key.escape) finish(back);
  });
  const submit = (value: string) => {
    const answer = value.trim() || fallback;
    if (answer) finish(answer);
  };

  return (
    <Box
      width={width}
      flexDirection="column"
      borderStyle="round"
      borderColor={blue}
      paddingX={1}
    >
      <Header wide={wide} context={context} token={token} />
      <Text color={cream} bold>
        {title}
      </Text>
      {note && (
        <Text color={cream} dimColor>
          {note}
        </Text>
      )}
      <Box marginY={wide ? 1 : 0} justifyContent="space-between">
        {options ? (
          <Menu
            options={options}
            initial={prompt.initial}
            right={side}
            onSelect={finish}
          />
        ) : (
          <Box>
            <Text color={blue}>❯ </Text>
            {secret ? (
              <PasswordInput onSubmit={submit} />
            ) : (
              <TextInput
                placeholder={placeholder ?? fallback}
                onSubmit={submit}
              />
            )}
          </Box>
        )}
      </Box>
      <Text color={blue}>
        {side ? "↑↓ Move   Tab switch   " : options && "↑↓ Move   "}Enter{" "}
        {options ? "select" : "continue"} Esc {back ? "back" : "cancel"}
      </Text>
    </Box>
  );
}

export class Cancelled extends Error {}

export async function ask(title: string, props: Omit<Prompt, "title"> = {}) {
  if (!process.stdin.isTTY) throw Error(`Interactive input required: ${title}`);
  const app = render(
    <Question prompt={{ title, ...props }} clear={() => app.clear()} />,
  );
  const result = await app.waitUntilExit();
  app.cleanup();
  if (typeof result !== "string") throw new Cancelled();
  return result;
}

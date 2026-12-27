import { useState } from "react";
import { Box, Text, useInput } from "ink";
import { blue, cream } from "./Header";

type Props = {
  options: Record<string, string>;
  right?: string;
  initial?: string;
  onSelect: (id: string) => void;
};

export function Menu({ options, right, initial, onSelect }: Props) {
  const entries = Object.entries(options).filter(([id]) => id !== right);
  const [index, select] = useState(() =>
    Math.max(
      0,
      entries.findIndex(([id]) => id === initial),
    ),
  );
  const [onRight, focusRight] = useState(false);
  const active = right && onRight ? right : entries[index % entries.length][0];

  useInput((_, key) => {
    if (key.return) return onSelect(active);
    if (right && (key.tab || key.leftArrow || key.rightArrow))
      return focusRight(key.tab ? !onRight : key.rightArrow);
    if (key.upArrow || key.downArrow) {
      focusRight(false);
      select(
        (i) => (i + (key.upArrow ? -1 : 1) + entries.length) % entries.length,
      );
    }
  });

  const item = ([id, label]: [string, string]) => (
    <Text
      key={id}
      color={active === id ? blue : cream}
      inverse={active === id}
      bold={active === id}
    >
      {active === id ? " ❯ " : "   "}
      {label}
      {"  "}
    </Text>
  );

  return (
    <>
      <Box flexDirection="column">{entries.map(item)}</Box>
      {right && item([right, options[right]])}
    </>
  );
}

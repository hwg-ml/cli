import { useEffect, useState } from "react";
import { Text, useInput } from "ink";
import { version } from "../lib/releases";
import { blue } from "./Header";

export function UpdateNotice({ check, upgrade }: { check: Promise<string | undefined>; upgrade: () => void }) {
  const [next, setNext] = useState<string>();
  useEffect(() => { void check.then(setNext); }, [check]);
  useInput(input => {
    if (next && input.toLowerCase() === "u") upgrade();
  });
  return next ? <Text color={blue} bold>↑ Update available   {version} → {next}   Press U to upgrade</Text> : null;
}

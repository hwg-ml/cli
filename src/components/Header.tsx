import { Box, Text } from "ink";

export const blue = "#92c8f5";
export const cream = "#fdf9f1";

type Props = {
  wide: boolean;
  context?: string;
  token?: boolean;
  status?: string;
};

export function Header({ wide, context, token, status }: Props) {
  return (
    <Box gap={4} marginBottom={wide ? 1 : 0}>
      <Text bold color={blue}>
        <Text color="#C30D20">■ ■</Text> HWG ML
      </Text>
      {context && (
        <Box flexGrow={1} justifyContent="space-between">
          <Text bold color={cream}>
            {context}
          </Text>
          {status && <Text color={blue}>{status}</Text>}
          {token !== undefined && (
            <Text color={token ? blue : "#E9D502"}>
              {token ? "✓ Token saved" : "No token saved"}
            </Text>
          )}
        </Box>
      )}
    </Box>
  );
}

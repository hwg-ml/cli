import { basename } from "node:path";
import { Readable } from "node:stream";
// Bun's built-in HTTP client switches streamed PUTs to chunked transfer.
import { request } from "undici/index.js";
import { z } from "zod";
import type { Settings } from "./settings";

const chunk = 50 * 1024 ** 2;
const concurrency = 3;
const receipt = z.object({
  submission_id: z.string(),
  version: z.number(),
  is_late: z.boolean(),
});
const multipart = z.object({
  upload_id: z.string(),
  bucket_name: z.string(),
  object_name: z.string(),
});

export async function upload(
  file: Bun.BunFile,
  { server, token }: Settings,
  progress?: (done: number, total: number) => void,
) {
  const controller = new AbortController();
  const signal = (ms: number) =>
    AbortSignal.any([controller.signal, AbortSignal.timeout(ms)]);

  async function post(
    route: string,
    data: Record<string, string>,
    parts?: unknown[],
  ) {
    const headers = new Headers({ Authorization: token });
    if (parts) headers.set("Content-Type", "application/json");
    const response = await fetch(server + "/submit" + route, {
      method: "POST",
      headers,
      redirect: "error",
      signal:
        route === "/multipart/abort"
          ? AbortSignal.timeout(60000)
          : signal(60000),
      body: parts
        ? JSON.stringify({ ...data, parts })
        : new URLSearchParams(data),
    }).catch(() => {
      throw Error("Cannot reach the submission server.");
    });
    if (!response.ok) {
      const message = (
        (await response.json().catch(() => ({}))) as { error?: string }
      ).error;
      throw Error(
        `Submission failed (${response.status}): ${message || response.statusText}`,
      );
    }
    return response.json();
  }

  let sent = 0;
  async function* stream(body: Blob) {
    for await (const bytes of body.stream()) {
      yield bytes;
      sent += bytes.byteLength;
      if (sent < file.size) progress?.(sent, file.size);
    }
  }

  async function put(url: string, body: Blob) {
    // The presigned URL authorizes this request without the submission token.
    const response = await request(url, {
      method: "PUT",
      body: body.size ? Readable.from(stream(body)) : null,
      signal: signal(300000),
      headers: {
        "content-type": "application/octet-stream",
        "content-length": String(body.size),
      },
    }).catch(() => {
      throw Error("Upload interrupted.");
    });
    await response.body.dump();
    if (response.statusCode < 200 || response.statusCode >= 300)
      throw Error(`Upload failed (${response.statusCode}).`);
    const { etag } = response.headers;
    if (typeof etag === "string") return etag.replaceAll('"', "");
  }

  progress?.(0, file.size);
  const filename = basename(file.name!);
  if (file.size <= chunk) {
    const result = receipt
      .extend({ upload_url: z.string() })
      .parse(await post("", { filename }));
    await put(result.upload_url, file);
    progress?.(file.size, file.size);
    return receipt.parse(result);
  }

  const result = await post("/multipart/initiate", { filename });
  const session = multipart.parse(result);
  const count = Math.ceil(file.size / chunk);
  const parts: { part_number: number; etag: string }[] = [];
  let next = 0;
  async function worker() {
    while (next < count && !controller.signal.aborted) {
      const i = next++;
      if (!process.stdout.isTTY)
        console.log(`Uploading part ${i + 1} of ${count}`);
      const part = await post("/multipart/part", {
        ...session,
        part_number: String(i + 1),
      });
      const { presigned_url } = z
        .object({ presigned_url: z.string() })
        .parse(part);
      const end = Math.min(file.size, (i + 1) * chunk);
      const etag = await put(presigned_url, file.slice(i * chunk, end));
      if (!etag) throw Error("Missing upload ETag.");
      parts[i] = { part_number: i + 1, etag };
    }
  }

  const workers = Array.from({ length: Math.min(count, concurrency) }, worker);
  try {
    await Promise.all(workers);
    await post("/multipart/complete", session, parts);
  } catch (error) {
    controller.abort();
    await Promise.allSettled(workers);
    await post("/multipart/abort", session).catch(() =>
      console.warn("Could not abort the upload."),
    );
    throw error;
  }
  progress?.(file.size, file.size);
  return receipt.parse(result);
}

import { MoonvyError, toErrorMessage } from "../errors";
import { redactSecrets } from "../utils/redact";

/** 可注入的 `fetch`，测试时不访问网络。 */
export type Fetch = typeof fetch;

export interface RequestInitEx {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  timeoutMs: number;
  /** 响应体字节上限。 */
  maxBytes?: number;
  /** 用于错误消息的请求名称。 */
  label: string;
}

export interface BytesResponse {
  status: number;
  contentType: string;
  bytes: Uint8Array;
}

/** 错误消息中保留的响应体长度上限。 */
const ERROR_SNIPPET_LENGTH = 400;

const isAbortError = (error: unknown): boolean =>
  error instanceof Error && error.name === "AbortError";

const exceedsLimit = (label: string, maxBytes: number): MoonvyError =>
  new MoonvyError("LIMIT_EXCEEDED", `${label} exceeds the configured limit of ${maxBytes} bytes.`);

/** 读取响应体，超过字节上限时中止。 */
const readBody = async (
  response: Response,
  maxBytes: number | undefined,
  label: string,
): Promise<Uint8Array> => {
  if (!response.body) return new Uint8Array(await response.arrayBuffer());

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (maxBytes !== undefined && total > maxBytes) {
      await reader.cancel();
      throw exceedsLimit(label, maxBytes);
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
};

/** 发起请求并返回原始响应体。抛出 `HTTP_ERROR`、`LIMIT_EXCEEDED`。 */
export const requestBytes = async (
  url: string,
  init: RequestInitEx,
  fetchImpl: Fetch = globalThis.fetch,
): Promise<BytesResponse> => {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: init.method ?? "GET",
      headers: init.headers,
      body: init.body,
      signal: AbortSignal.timeout(init.timeoutMs),
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw new MoonvyError("HTTP_ERROR", `${init.label} timed out after ${init.timeoutMs} ms.`, {
        cause: error,
      });
    }
    const reason = redactSecrets(toErrorMessage(error));
    throw new MoonvyError("HTTP_ERROR", `${init.label} failed: ${reason}.`, { cause: error });
  }

  if (!response.ok) {
    // 附带脱敏后的响应片段，便于定位问题。
    const raw =
      (await readBody(response, ERROR_SNIPPET_LENGTH, init.label).catch(() => null)) ??
      new Uint8Array();
    const snippet = redactSecrets(new TextDecoder().decode(raw))
      .trim()
      .slice(0, ERROR_SNIPPET_LENGTH);
    throw new MoonvyError(
      "HTTP_ERROR",
      `${init.label} returned HTTP ${response.status}${snippet ? `: ${snippet}` : ""}.`,
      { status: response.status },
    );
  }

  const declared = Number(response.headers.get("content-length") ?? 0);
  if (init.maxBytes !== undefined && declared > init.maxBytes) {
    // 超出上限时提前终止读取。
    await response.body?.cancel();
    throw exceedsLimit(init.label, init.maxBytes);
  }

  return {
    status: response.status,
    contentType: response.headers.get("content-type") ?? "",
    bytes: await readBody(response, init.maxBytes, init.label),
  };
};

/** 携带令牌发起 JSON 请求。抛出 `API_ERROR`、`DECODE_ERROR`。 */
export const postJson = async (
  url: string,
  init: Omit<RequestInitEx, "method" | "body" | "label"> & {
    token: string;
    body: unknown;
    /** API 路径，用于错误消息。 */
    path: string;
  },
  fetchImpl: Fetch = globalThis.fetch,
): Promise<unknown> => {
  let bytes: Uint8Array;
  try {
    const response = await requestBytes(
      url,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${init.token}`,
        },
        body: JSON.stringify(init.body),
        timeoutMs: init.timeoutMs,
        maxBytes: init.maxBytes,
        label: `Moonvy API ${init.path}`,
      },
      fetchImpl,
    );
    bytes = response.bytes;
  } catch (error) {
    if (error instanceof MoonvyError && error.code === "HTTP_ERROR" && error.status !== undefined) {
      throw new MoonvyError("API_ERROR", error.message, { status: error.status, cause: error });
    }
    throw error;
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (cause) {
    throw new MoonvyError("DECODE_ERROR", `Moonvy API ${init.path} returned non-JSON data.`, {
      cause,
    });
  }
};

import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { describe, expect, it } from "vitest";

import pkg from "../../package.json";
import { sampleGenome } from "../fixtures/genome";

/** 构建产物中的 CLI 入口。 */
const BIN = join(process.cwd(), "dist", "index.js");

const run = (args: string[], cwd = process.cwd()) =>
  new Promise<{ code: number; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, [BIN, ...args], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? -1, stdout, stderr }));
  });

describe("CLI (dist/index.js)", () => {
  it("prints the version and help without starting a server", async () => {
    const version = await run(["--version"]);
    expect(version.stdout.trim()).toBe(pkg.version);

    const help = await run(["--help"]);
    expect(help.stdout).toContain("mcp-server-moonvy");
    expect(help.stdout).toContain("MOONVY_TOKEN");
    expect(help.stderr).toBe("");
  });

  it("serves the stdio protocol and reads configuration from .env", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mcp-server-moonvy-e2e-"));
    let server: Server | undefined;

    try {
      // 本地模拟月维服务，仅通过 .env 配置。
      let genomeAddress = "";
      server = createServer((request, response) => {
        if (request.url === "/v2/anynode/get") {
          response.setHeader("content-type", "application/json");
          response.end(
            JSON.stringify({
              data: {
                node: { id: "f", name: "登录页", files: { genome: { url: genomeAddress } } },
              },
            }),
          );
          return;
        }
        if (request.url === "/genome.json") {
          response.setHeader("content-type", "application/json");
          response.end(JSON.stringify(sampleGenome));
          return;
        }
        response.statusCode = 404;
        response.end();
      });
      await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("no address");
      genomeAddress = `http://127.0.0.1:${address.port}/genome.json`;

      await writeFile(
        join(dir, ".env"),
        `MOONVY_TOKEN=env-file-token\nMOONVY_API_BASE=http://127.0.0.1:${address.port}/v2\n`,
      );

      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [BIN],
        cwd: dir,
      });
      const client = new Client({ name: "e2e", version: "0.0.0" });
      await client.connect(transport);

      const { tools } = await client.listTools();
      expect(tools).toHaveLength(12);

      const design = await client.callTool({
        name: "moonvy_get_design",
        arguments: { url: "https://moonvy.com/project/p/d/f" },
      });
      expect(design.isError).toBeUndefined();
      const payload = JSON.parse(String((design.content as { text: string }[])[0]?.text)) as {
        title: string;
        frames: { id: string; width: number }[];
      };
      expect(payload.title).toBe("登录页");
      expect(payload.frames[0]).toMatchObject({ id: "1:1", width: 375 });
      await client.close();
    } finally {
      server?.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("warns on stderr when the token is missing and stays usable", async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [BIN],
      cwd: tmpdir(),
      env: { PATH: process.env.PATH ?? "" },
      stderr: "pipe",
    });
    const client = new Client({ name: "e2e", version: "0.0.0" });
    const stderr: string[] = [];
    transport.stderr?.on("data", (chunk: Buffer) => stderr.push(chunk.toString()));
    await client.connect(transport);

    const parsed = await client.callTool({
      name: "moonvy_parse_url",
      arguments: { url: "https://moonvy.com/project/p/d/f" },
    });
    expect(parsed.isError).toBeUndefined();
    const denied = await client.callTool({
      name: "moonvy_get_design",
      arguments: { url: "https://moonvy.com/project/p/d/f" },
    });
    expect(denied.isError).toBe(true);
    await client.close();
    expect(stderr.join("")).toContain("MOONVY_TOKEN is not set");
  });
});

<h1 align="center">
  <img src="assets/logo.svg" width="32" alt="" align="absmiddle"> Mcp Server Moonvy
</h1>

<p align="center">An MCP server for Moonvy designs. It lets AI read layers, styles and design tokens, and export slices.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/mcp-server-moonvy"><img src="https://img.shields.io/npm/v/mcp-server-moonvy" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/mcp-server-moonvy"><img src="https://img.shields.io/node/v/mcp-server-moonvy" alt="node version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="License: MIT"></a>
</p>

<p align="center"><a href="README.md">中文</a> · <img src="https://gw.alipayobjects.com/zos/antfincdn/R8sN%24GNdh6/language.svg" width="18" alt=""> English</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#environment-variables">Environment Variables</a> ·
  <a href="#examples">Examples</a> ·
  <a href="#development">Development</a>
</p>

## Features

<p align="center"><img src="assets/overview.en.svg" alt="What mcp-server-moonvy can do"></p>

Send a Moonvy design link to your AI client and get layer styles, CSS, design tokens and slice files.

## Quick Start

Requires Node.js 20.19 or later.

```bash
npm install -g mcp-server-moonvy
```

To use with desktop apps such as Claude Desktop, VS Code, Cursor, Cherry Studio and Codex, add the MCP server config below. See [Environment Variables](#environment-variables) for how to get `MOONVY_TOKEN`.

macOS:

```json
{
  "mcpServers": {
    "moonvy": {
      "command": "npx",
      "args": ["-y", "mcp-server-moonvy"],
      "env": {
        "MOONVY_TOKEN": "<your-token>"
      }
    }
  }
}
```

Windows:

```json
{
  "mcpServers": {
    "moonvy": {
      "command": "cmd",
      "args": ["/c", "npx", "-y", "mcp-server-moonvy"],
      "env": {
        "MOONVY_TOKEN": "<your-token>"
      }
    }
  }
}
```

Restart the client. The connection works as soon as the `moonvy_*` tools appear in the tool list.

## Environment Variables

| Variable                  | Required | Description                                                            |
| ------------------------- | -------- | ---------------------------------------------------------------------- |
| `MOONVY_TOKEN`            | Yes      | Moonvy access token, see below                                         |
| `MOONVY_API_BASE`         | No       | Moonvy API base URL, `https://global-api.moonvy.com/v2` by default     |
| `MOONVY_CSS_UNIT`         | No       | CSS unit: `auto` (default), `px` or `rpx`                              |
| `MOONVY_RPX_BASE_WIDTH`   | No       | Width in rpx a mobile artboard is mapped onto, `750` by default        |
| `MOONVY_RPX_SCALE`        | No       | Fixed `1px = N rpx` factor, derived from the artboard width by default |
| `MOONVY_CACHE_TTL_MS`     | No       | Design cache lifetime in milliseconds, `300000` by default             |
| `MOONVY_MAX_GENOME_BYTES` | No       | Maximum design data size in bytes, `52428800` by default               |
| `MOONVY_DEBUG`            | No       | Set to `1` to write debug logs, off by default                         |

Log in to Moonvy with your own account, open any design file and run the command below in the browser console. The copied value is your `MOONVY_TOKEN`. It works like a password, so keep it on your machine only.

```js
copy(window.app?.api?.$options?.token);
```

## Examples

<table>
  <tr>
    <td align="center" width="50%"><img src="assets/example-read.en.svg" alt="Read a design"></td>
    <td align="center" width="50%"><img src="assets/example-export.en.svg" alt="Export slices"></td>
  </tr>
  <tr>
    <td align="center"><b>Read a design</b><br>"Read this design and give me the width, height, radius and shadow CSS of the login button."</td>
    <td align="center"><b>Export slices</b><br>"Export all slices of this design to the assets folder as 1x and 2x PNG and WebP."</td>
  </tr>
</table>

## Development

```bash
pnpm install
pnpm build     # Build
pnpm start     # Start
pnpm inspector # Debug
pnpm test      # Test
pnpm test:e2e  # E2E test
pnpm lint      # Lint
pnpm check     # Type check
pnpm format    # Format
```

## License

MIT

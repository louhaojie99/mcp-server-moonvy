<h1 align="center">
  <img src="assets/logo.svg" width="32" alt="" align="absmiddle"> Mcp Server Moonvy
</h1>

<p align="center">月维设计稿的 MCP Server，让 AI 读取设计稿的图层、样式和设计 Token，并导出切图。</p>

<p align="center">
  <a href="https://www.npmjs.com/package/mcp-server-moonvy"><img src="https://img.shields.io/npm/v/mcp-server-moonvy" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/mcp-server-moonvy"><img src="https://img.shields.io/node/v/mcp-server-moonvy" alt="node version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="License: MIT"></a>
</p>

<p align="center"><img src="https://gw.alipayobjects.com/zos/antfincdn/R8sN%24GNdh6/language.svg" width="18" alt=""> 中文 · <a href="README.en.md">English</a></p>

<p align="center">
  <a href="#能力说明">能力说明</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#环境变量">环境变量</a> ·
  <a href="#使用示例">使用示例</a> ·
  <a href="#本地开发">本地开发</a>
</p>

## 能力说明

<p align="center"><img src="assets/overview.svg" alt="mcp-server-moonvy 能力说明"></p>

把月维设计稿的链接发给 AI，即可获得图层样式、CSS、设计 Token 和切图文件。

## 快速开始

需要 Node.js 20.19 或更高版本。

```bash
npm install -g mcp-server-moonvy
```

在 Claude Desktop、VS Code、Cursor、Cherry Studio、Codex 等桌面客户端中添加以下配置。`MOONVY_TOKEN` 的获取方式见[环境变量](#环境变量)。

macOS：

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

Windows：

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

重启客户端后，工具列表中出现 `moonvy_*` 工具即表示连接成功。

## 环境变量

| 变量                      | 必选 | 说明                                                   |
| ------------------------- | ---- | ------------------------------------------------------ |
| `MOONVY_TOKEN`            | 是   | 月维访问令牌，获取方式见下                             |
| `MOONVY_API_BASE`         | 否   | 月维 API 地址，默认 `https://global-api.moonvy.com/v2` |
| `MOONVY_CSS_UNIT`         | 否   | CSS 单位：`auto`（默认）、`px` 或 `rpx`                |
| `MOONVY_RPX_BASE_WIDTH`   | 否   | 移动端画板映射到的 rpx 宽度，默认 `750`                |
| `MOONVY_RPX_SCALE`        | 否   | 固定的 `1px = N rpx` 系数，默认按画板宽度推算          |
| `MOONVY_CACHE_TTL_MS`     | 否   | 设计稿缓存有效期（毫秒），默认 `300000`                |
| `MOONVY_MAX_GENOME_BYTES` | 否   | 设计稿数据大小上限（字节），默认 `52428800`            |
| `MOONVY_DEBUG`            | 否   | 设为 `1` 时输出调试日志，默认关闭                      |

用自己的账号登录月维，打开任意设计稿，在浏览器控制台执行下面的命令，复制到的值就是 `MOONVY_TOKEN`。令牌等同于账号凭据，请只保存在本机。

```js
copy(window.app?.api?.$options?.token);
```

## 使用示例

<table>
  <tr>
    <td align="center" width="50%"><img src="assets/example-read.svg" alt="读取设计稿示例"></td>
    <td align="center" width="50%"><img src="assets/example-export.svg" alt="导出切图示例"></td>
  </tr>
  <tr>
    <td align="center"><b>读取设计稿</b><br>“读取这张设计稿，给我登录按钮的宽高、圆角和阴影 CSS。”</td>
    <td align="center"><b>导出切图</b><br>“把这张设计稿的全部切图导出到 assets 目录，生成 1x、2x 的 PNG 和 WebP。”</td>
  </tr>
</table>

## 本地开发

```bash
pnpm install
pnpm build     # 构建
pnpm start     # 启动
pnpm inspector # 调试
pnpm test      # 测试
pnpm test:e2e  # 端到端测试
pnpm lint      # 代码检查
pnpm check     # 类型检查
pnpm format    # 格式化
```

## 开源协议

MIT

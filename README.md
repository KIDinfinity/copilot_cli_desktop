# Copilot CLI Desktop

一个 Electron 桌面应用，让你可以在不同项目目录间快速切换并与 **GitHub Copilot CLI** 对话，就像 VS Code 的 Chat 面板一样。

## 功能

- **左侧目录列表**：管理常用项目目录，点击即可切换 Copilot 的工作上下文
- **右侧终端视图**：使用 XTerm.js 渲染 Copilot CLI 的完整终端输出（保留颜色、格式）
- **底部输入框**：发送消息与 Copilot 交互，支持 <kbd>Enter</kbd> 发送、<kbd>Shift+Enter</kbd> 换行
- **模型切换**：支持两种模型提供者模式，可在顶部工具栏快速切换
  - **自定义 Provider (BYOK)**：使用你自己的 API Endpoint，如 Kimi、OpenAI、Azure、Anthropic 等
  - **GitHub Copilot**：使用 GitHub Copilot 官方服务，可切换 GPT、Claude、Gemini 等模型
- **目录记忆**：配置保存在 `~/.copilot-desktop-config.json`，重启后目录列表不丢失

## 运行要求

- macOS / Linux / Windows
- Node.js >= 18
- `copilot` CLI 已安装并配置好

## 安装与运行

```bash
cd /Users/226838/Documents/company/copilot_cli_desktop
npm install
npm start
```

开发模式（开启开发者工具）：

```bash
npm run dev
```

## 打包

```bash
npm run build
```

打包后的应用会出现在 `dist/` 目录下。

## 使用说明

1. 启动应用后，点击左上角的 **+** 按钮添加你的项目目录。
2. 点击左侧目录列表中的任意项目，应用会在该目录下启动 `copilot` 命令。
3. 在右下角的输入框中输入问题，按 <kbd>Enter</kbd> 发送。
4. Copilot 的回复会实时显示在右上方的终端区域中。

### 模型切换

在顶部工具栏可以切换模型提供者：

- **自定义 Provider**：点击顶部 ⚙️ 设置按钮，配置 Base URL、API Key、Model 等信息。首次启动时会自动读取系统的 `COPILOT_PROVIDER_BASE_URL` 等环境变量作为默认值。
- **GitHub Copilot**：切换到该模式后，应用会使用 GitHub Copilot 的官方模型路由。可通过右侧下拉菜单直接切换模型（如 Claude Sonnet 5、GPT 5.4 等），Copilot CLI 会自动执行 `/model` 命令并保存配置供下次启动使用。

## 数据存储

- 目录列表保存在 `~/.copilot-desktop-config.json`

## 技术栈

- **Electron** - 桌面应用框架
- **React 18** - UI（无构建工具，UMD 直接引入）
- **node-pty** - 在本机伪终端中运行 `copilot`
- **xterm.js** - 终端渲染引擎

# 自定义 Agent 配置示例

## 说明
Copilot CLI 的 Agent 是**手动切换**的，没有自动触发条件。
你需要在终端中执行 `/agent [name]` 来切换当前会话使用的 Agent。

## 内置 Agent 列表
- `explore`      — 代码库探索和研究
- `task`         — 执行命令（测试、构建、安装）
- `general-purpose` — 通用多步骤任务
- `code-review`  — 代码审查
- `security-review` — 安全审查
- `research`     — 深度研究调查

## 切换方式
```bash
/agent explore
```

## 自定义 Agent（高级）
如果你想让 Copilot CLI 识别自定义 Agent，可以在项目根目录创建：

```
.agents/
  my-custom-agent/
    system.md      # Agent 的系统提示词
    tools/         # 可选的工具脚本
```

## 在桌面 UI 中使用
你可以在 UI 左侧目录列表旁增加一个 Agent 选择器，
选中后发送 IPC 消息给主进程执行 `/agent [name]`。

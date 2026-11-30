# Install Dimensify v3.1 · 安装 Dimensify v3.1

[English](#english) · [中文](#中文)

---

## English

Dimensify is an agent skill and a zero-build ESM kit for offline 4D experiments (3D plus time). Use one installation method per agent.

These instructions use the current local checkout. The public GitHub version currently installs as **Simulify**. [Public installation guide](https://github.com/yizhang-dream/simulify/blob/main/INSTALL.md)

### Antigravity (plugin)

1. Copy the current checkout to `~/.gemini/config/plugins/dimensify`.
2. Open **Customizations → Plugins** and confirm **Dimensify** is enabled.

The manifest is [`plugin.json`](plugin.json); the skill is exposed through [`skills/dimensify/SKILL.md`](skills/dimensify/SKILL.md), which points to the root [`SKILL.md`](SKILL.md).

### Claude Code (plugin)

Run from the checkout root.

```bash
claude plugin marketplace add ./
claude plugin install dimensify@dimensify
```

The plugin loads in the next session, or after `/reload-plugins`.

### Codex, Cursor, OpenCode and other agents (full-repo skill)

Copy the entire checkout into your agent's skills directory, for example `~/.agents/skills/dimensify`, so the kit, scripts, and vendor files stay available. The skill entry is the root [`SKILL.md`](SKILL.md).

The authoring CLI uses Python 3.10+, and browser verification uses uv and Playwright. The repository tests use Node.js 20+. [Build and preview an experiment](README.md#build-an-experiment)

---

## 中文

Dimensify 是一个 Agent Skill 和零构建 ESM 套件，用于制作可离线使用的 4D 实验（3D 加时间）。每个 Agent 选一种方式安装。

以下说明使用当前本地检出版本。GitHub 公开版目前以 **Simulify** 为名安装。[公开版安装说明](https://github.com/yizhang-dream/simulify/blob/main/INSTALL.md#中文)

### Antigravity（插件）

1. 把当前检出版本复制到 `~/.gemini/config/plugins/dimensify`。
2. 打开 **Customizations → Plugins**，确认 **Dimensify** 已启用。

清单文件是 [`plugin.json`](plugin.json)；技能经由 [`skills/dimensify/SKILL.md`](skills/dimensify/SKILL.md) 暴露，它指向根目录的 [`SKILL.md`](SKILL.md)。

### Claude Code（插件）

在当前检出的仓库根目录运行。

```bash
claude plugin marketplace add ./
claude plugin install dimensify@dimensify
```

下个会话生效，或执行 `/reload-plugins`。

### Codex、Cursor、OpenCode 等其他 Agent（整仓 Skill）

把当前检出版本整仓复制到 Agent 的 skills 目录，例如 `~/.agents/skills/dimensify`，保留套件、脚本及随仓依赖。技能入口为根目录 [`SKILL.md`](SKILL.md)。

制作脚本使用 Python 3.10+，浏览器校验还需要 uv 和 Playwright。仓库测试使用 Node.js 20+。[制作并预览实验](README.zh-CN.md#做一个实验)

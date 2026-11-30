# Dimensify

[English](README.md)

把 Archify 的思路带到 4D（3D 加时间）。给 Agent 一个机制或一个「如果……会怎样」的问题，就能动手改条件、拖回时间轴，比较两种结果。

**[试玩开放式差速器](https://simulify.xn--ltr42g543b.cn/examples/open-differential/)** · [安装](INSTALL.md#中文)

[![试玩开放式差速器](examples/thumbs/open-differential.png)](https://simulify.xn--ltr42g543b.cn/examples/open-differential/)

> 用 Dimensify 解释为什么开放式差速器遇到一侧车轮打滑就推不动车。让我剖开看齿轮，把右轮从干地切到冰面，对比推进力。

## 做一个实验

以下流程适用于当前检出版本。在仓库根目录运行脚手架。

```bash
python scripts/new_bench.py my-bench --with-vendor --no-katex --serve
```

默认的 `lesson` 模式带读者逐步做实验。要直接调参、查看测量值，用 `--profile workbench`。默认的 `tactile` 是纸墨外观，深色展台用 `--look studio`。

在 `model.js` 定义 `solve(params, t)` 和用于验证模型的工况，在 8092 端口预览。做完后另开终端运行检查，再查看生成的截图。

```bash
python scripts/finalize.py my-bench
```

[技能说明](SKILL.md) · [制作与设计参考](references/design-system.md)

# Dimensify · CoralBook 4D

[English](README.md)

左侧阅读完整推导、离线 KaTeX 与数表，右侧在同一台正交 3D 舞台上重放过程。拖回时间轴，改变参数，开启 Ghost 即可对照同一时刻的基线。所有章节统一使用珊瑚排线建筑版画风格，支持明暗主题。

## 试玩三节点概率转移

```sh
python scripts/new_bench.py my-book --with-vendor --serve
```

打开 http://127.0.0.1:8092 。在 `book.js` 编辑正文和表格，在 `stage.js` 编辑模型与动作。另开终端执行四关验收，截图保存在 `my-book/.finalize/`。

```sh
uv run scripts/finalize.py my-book
```

[网格世界示例](examples/rl-ch1-book/book.js) · [安装](INSTALL.md) · [技能说明](SKILL.md) · [设计系统](references/design-system.md)

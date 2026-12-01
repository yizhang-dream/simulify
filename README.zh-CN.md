# Dimensify · CoralBook 4D

[English](README.md)

左侧阅读完整推导、离线 KaTeX 与数表，右侧在同一台正交 3D 舞台上重放过程。拖回时间轴，改变参数，开启 Ghost 即可对照同一时刻的基线。点选格子或概率柱，正文会标出对应状态，舞台显示当前读数。深色图版使用暖灰顶面和浅石色轮廓。

## 试玩三节点概率转移

```sh
python scripts/new_bench.py my-book --with-vendor --serve
```

打开 http://127.0.0.1:8092 。在 `book.js` 编辑正文和表格，在 `stage.js` 编辑模型与动作。另开终端执行四关验收，截图保存在 `my-book/.finalize/`。

```sh
uv run scripts/finalize.py my-book
```

[网格世界示例](examples/rl-ch1-book/index.html) · [安装](INSTALL.md) · [技能说明](SKILL.md) · [设计系统](references/design-system.md)

脚手架内置弧线、载体、数据柱、射线拾取和投影标注。网格世界的转移模型与章节放在同一目录。[舞台接口](kit/index.d.ts) · [章节画廊](index.html)

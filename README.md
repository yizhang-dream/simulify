# Dimensify

[简体中文](README.zh-CN.md)

Think Archify for 4D (3D + time). Give your agent a mechanism or a what-if question, then change a condition, scrub back in time, and compare what happens.

**[Try the open differential](https://simulify.xn--ltr42g543b.cn/examples/open-differential/)** · [Install](INSTALL.md)

[![Try the open differential](examples/thumbs/open-differential.png)](https://simulify.xn--ltr42g543b.cn/examples/open-differential/)

> Use Dimensify to show why an open differential loses drive when one wheel hits ice. Let me inspect the gears, switch the right wheel from dry road to ice, and compare the drive force.

## Build an experiment

This workflow is available in the current checkout. Run the scaffold from the repository root.

```bash
python scripts/new_bench.py my-bench --with-vendor --no-katex --serve
```

The default `lesson` profile guides the reader through an experiment. Use `--profile workbench` for direct access to controls and measurements. The default `tactile` look uses paper and ink. Choose `--look studio` for a dark stage.

Define `solve(params, t)` and the cases that test it in `model.js`. Preview the experiment on port 8092. When it is ready, run the checks from a second terminal and inspect the resulting screenshots.

```bash
python scripts/finalize.py my-bench
```

[Agent skill](SKILL.md) · [Authoring and design reference](references/design-system.md)

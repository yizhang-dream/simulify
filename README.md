# Dimensify · CoralBook 4D

[简体中文](README.zh-CN.md)

Read the derivation and offline KaTeX beside a persistent orthographic stage. Click a table row to replay a transfer, change the rate and scrub back to compare against the baseline Ghost. All chapters use Coral-Hatched Architectural Print in light and dark themes.

## Try the three-node probability transfer

```sh
python scripts/new_bench.py my-book --with-vendor --serve
```

Open http://127.0.0.1:8092. Edit the chapter and tables in `book.js` and the model and choreography in `stage.js`. Run the four gates from a second terminal and inspect the captures in `my-book/.finalize/`.

```sh
uv run scripts/finalize.py my-book
```

[Grid-world chapter](examples/rl-ch1-book/book.js) · [Install](INSTALL.md) · [Agent skill](SKILL.md) · [Design system](references/design-system.md)

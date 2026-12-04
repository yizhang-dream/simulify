# CoralBook 4D · Coral-Hatched Architectural Print

所有新章节使用同一套版式、材质与交互。章节作者在 `book.js` 写正文、公式、表格和操作，在 `stage.js` 写模型与编排。页面加载 [样式表](../kit/coral-book-4d.css) 和 [舞台运行时](../kit/coral-book-4d.js)，调用 `mountCoralBook`。通用题材使用 `createCoralStage`，离散格点可用 `createCoralBoard`。

## 色板与材质

| 用途 | 浅色 | 深色 |
|---|---|---|
| 纸页 / 图版 / 控件底色 | #FAF7F0 / #F3EFE6 / #FFFCF5 | #211F1C / #242320 / #2C2925 |
| 正文 / 次级文字 / 分隔线 | #25221E / #6C655C / #CFC8BC | #F6EDDF / #C2B6A7 / #524C44 |
| 强调文字 / 选区 | #A83D30 / #F3DFD3 | #FFA28D / #48302A |
| 实体顶面 / 侧面 / 暗面 / 排线 | #FAF6EE / #FAF6EE / #1C1B19 / #E05A47 | #3A3631 / #302C28 / #161412 / #E66E59 |
| 实体轮廓 | #1C1B19 | #C8B9A6 |

用 `stage.material()` 创建共享的 `printFill` 材质。着色器以世界法线识别顶面，以观察方向区分暗面和受光面，并按屏幕坐标绘制 45° 珊瑚排线。线距按设备像素比校正。以 `stage.solid(parent, geometry, material)` 装配实体，由 `EdgesGeometry` 提取墨线，允许箱体、圆柱及自定义几何。危险区域或在途质量可用调色板内的语义强调色。基线用半透明填充和轮廓。禁止换肤、旧版 token、暗棚环境贴图和裸 PBR 或照明材质。

## 阅读与操作

桌面左侧正文独立滚动，右侧固定一台可旋转的正交相机。窄屏把舞台放在正文上方（保证 390px 下画布高度不低于 165px 且零横向溢出；窄屏自动折叠次要 `pin`/`edge` 标注），表格和长公式在自身容器内滚动。章节切换、表格行或动作单元格、参数滑块和时间轴共享同一个场景。暂停后允许逐时刻回拨。相机可选等轴、正视、俯视与复位。

- **字数不封顶、按难度展开**：左侧滚动正文区没有字数上限，严禁把聊天回复的简短风格带入教材正文，也禁止把高难度机制压缩成公式备忘录；按“讲懂为止、不跳步”的需要自由展开（复杂章节每节可写到 2,000–3,500+ 字并用 `<h3>` 分层），稠密正文可拆入同级 `content.js`。
- **多实验与逐拍联动（`section → cue`）**：跨多个独立实验的物理/机制章节使用 `timeMode: 'section-loop'`；在 `spec.sections[i].cues` 声明分拍列表（支持 `parent` 嵌套子拍与分拍 `figure`、`guide`、`camera`、`compass`、`legend`、`patch`、`ghost`、`timeRange`），正文用 `<div class="cb-cue" data-cue="<id>">` 包裹对应小节/推导块，运行时自动渲染 `.cb-cuebar` 胶囊与小节内 `▶` 同步徽章，并由 `stage.setCue(id)` 与 `flyTo(cue.camera)` 同步切换右栏子装置与运镜。多装置章节须拆为 `scenes/*.js` 模块。声明 `cues` 后，`presets` 严格按 `cue`/`cues` 隔离显示。正文具象空间构件用 `<button type="button" class="cb-ref" data-focus="<partId>">` 锚定到舞台 `getFocusPart(id)`/`setFocus(id)`。用 `stage.glass()` 承载内部光路/波列，用 `kind: 'hud'` 放置状态读数避免遮挡画面中心。
- **曲线与标注**：`spec.chart` 随章节切换自动重绘并带 Y 轴刻度与悬停读数；`projectNotes` 自动避让所有 `dragHandle` 手柄；实时公式与浮标中的 `a_b` 下标由运行时渲染为 `<sub>`；考点目录自动将 `definition`/`derivation` 等类型映射为中文标签。

保留定义、推导、边界条件和完整数表。正文用 Newsreader 与中文宋体，控件用 Inter 与中文无衬线，读数用 JetBrains Mono。公式使用随包 KaTeX，支持行内 `\(...\)` 与独立 `\[...\]`。可操作表格提供表头、标题及可键盘聚焦的按钮（多模块汇总表须含明确的 `物理量（单位）` 列）。图例通过 `spec.legend` 指定语义（声明了 `ghost` 项时运行时自动去重），数值读数通过 `spec.readout(frame)` 提供。

## 单步时间编排

| 归一化进度 | 画面与因果关系 |
|---|---|
| 0–0.22 | 标出来源，用绘制范围逐段展开三维路线。 |
| 0.22–0.65 | 沿轨迹移动载体，地面投影随高度变化。 |
| 0.65–0.82 | 接触目的地，产生短暂回弹或着陆环。 |
| 0.82–1 | 读出已沉积的数量。柱体可从 0.68 起生长，标注在落地后出现。 |

每步默认占一个时间单位。其他时长由舞台返回正数 `stepDuration`，表格回放与四拍验收读取同一设置。Ghost 在相同时刻、同一坐标系内叠加基线。每一帧由时间和参数决定。拖回同一时刻应还原同一幅图。可在舞台模块导出纯函数 `evaluateStep(time, params)` 和 `DURATION`，供无头校验与实际绘制共用。

运行 `uv run scripts/finalize.py <章节目录>`。收据与多帧截图在该目录的 `.finalize/run-*` 中。用 `window.__dimensifyTest` 的 `seek(t)`、`goToCue(id)`、`setGhost(bool)`、`setTheme("dark" | "light")`、`view("俯视")` 与 `getState()` 复查交互，初始化与公式排版完成后 `window.__ready` 为真。

## 舞台与正文联动

用 `bar` 绘制当前量与同刻基线，用 `arc` 绘制路线，用 `carrier` 放置载体和随高度变化的接触影。状态格和柱传给 `pick`。读者悬停时，正文高亮对应芯片；点击或轻触可固定读数。鼠标拖转保留原选择。将读数与落地标注一并传给 `projectNotes`，数组顺序决定标注优先级。

明暗配色可通过 `material({preset, light, dark})` 逐项覆盖。在 `createTextPlate` 中提供 `color` 和 `darkColor` 可按底色调整字色。完整参数见[类型声明](../kit/index.d.ts)。

#!/usr/bin/env python3
"""Verify a Dimensify demo, stopping at the first failing gate."""
import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
GATES = ("lint", "phys", "render", "shot")
VERSION = "3.1.0"
FIXES = {
    "lint/coral-style": "使用 CoralBook 的样式表、mountCoralBook 和印刷材质舞台",
    "phys/runner": "用 Node 22.15+，确认 model.js 及依赖可在无浏览器环境导入",
    "phys/contract": "公开有限的 DURATION 和可调用的求解函数",
    "phys/non-finite": "检查对应参数与时间点的非法数值、除零和边界",
    "phys/nondeterministic": "移除求解里的随机、时钟、输入变异和共享状态",
    "phys/solve-error": "修复该组参数与时间点的异常",
    "render/verifier-error": "检查 verify_stage.py 输出和浏览器安装",
    "render/runtime-error": "修复浏览器报错或加载失败",
    "render/check-failed": "打开完整收据查看失败的视口与指标",
    "shot/missing": "检查输出目录权限，重新生成截图和 contact sheet",
}


def issue(code, where, expected, got):
    fix = FIXES[code]
    return {"code": code, "where": str(where), "expected": expected, "got": str(got), "fix": fix}


class Entry(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.imports = {}
        self.ranges = {}
        self.scripts = []
        self.stylesheets = []
        self.script_urls = []
        self.script_type = None
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "script":
            self.script_type = attrs.get("type", "")
            if self.script_type in ("", "module", "text/javascript", "application/javascript") and attrs.get("src"):
                self.script_urls.append(attrs["src"])
        if tag == "link" and "stylesheet" in attrs.get("rel", "").lower().split():
            self.stylesheets.append(attrs.get("href", ""))
        if tag == "input" and attrs.get("type") == "range":
            name = attrs.get("name") or attrs.get("id")
            if name and "min" in attrs and "max" in attrs:
                try:
                    self.ranges[name] = [float(attrs["min"]), float(attrs["max"])]
                except (TypeError, ValueError):
                    pass

    def handle_endtag(self, tag):
        if tag == "script":
            self.script_type = None

    def handle_data(self, data):
        if self.script_type == "importmap":
            try:
                self.imports.update(json.loads(data).get("imports", {}))
            except (ValueError, AttributeError):
                pass
        elif self.script_type in ("", "module", "text/javascript", "application/javascript"):
            self.scripts.append((data, self.getpos()[0]))


# Keep string keys and line positions. Mask comments and other strings before inspecting code.
TEXT = re.compile(r"""//[^\n]*|/\*[\s\S]*?\*/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60""")
RULES = (
    re.compile(r"\bRoomEnvironment\b"),
    re.compile(r"(?:\bscene\s*\.\s*environment|\bscene\s*\[\s*'environment'\s*\])\s*=(?!=|>)"),
)
IGNORED = {"kit", "vendor", "node_modules", ".finalize", ".verify-shots"}


def source_code(source):
    def mask(match):
        value = match[0]
        if value in {"'metalness'", '"metalness"'}:
            return " metalness "
        if value in {"'environment'", '"environment"'}:
            return "'environment'"
        return re.sub(r"[^\n]", " ", value)
    return TEXT.sub(mask, source)


MODULE_REF = re.compile(r"""\b(?:from\s*|import\s*(?:\(\s*)?)["']([^"']+)["']""")
LEGACY_STYLE = re.compile(
    r"""(?:primer-tokens|theme-studio|primer-lesson)\.css\b|(?:data-theme|dataset\.theme)\s*=\s*["']?"""
    r"""(?:dark-studio|blueprint|bio-cutaway|obsidian-gallery|monochrome-print|paper-ink)\b""", re.I)
CORAL_PBR = re.compile(r"\bMesh(?:Standard|Physical|Phong|Lambert)Material\b")
PURE = re.compile(r"\bexport\s+(?:(?:async\s+)?function|const|let)\s+(?:solve|evaluateStep|createModel|observe)\b")


def coral_sources(demo, entry, config):
    """Follow chapter modules; the vendored renderer is a dependency, not author code."""
    styles = [urlsplit(url).path.rsplit("/", 1)[-1] for url in config.stylesheets]
    sources = {entry: "\n".join(fragment for fragment, _ in config.scripts)}
    pending = [entry]
    coral_runtime = False
    coral_mounted = False
    film_runtime = False
    film_mounted = False
    while pending:
        path = pending.pop()
        urls = MODULE_REF.findall(sources[path])
        if path == entry:
            urls += config.script_urls
        for url in urls:
            target = urlsplit(config.imports.get(url, url)).path
            basename = target.rsplit("/", 1)[-1]
            if basename in ("coral-book-4d.js", "film-book.js"):
                is_film = basename == "film-book.js"
                mount_name = "mountFilmBook" if is_film else "mountCoralBook"
                if is_film:
                    film_runtime = True
                else:
                    coral_runtime = True
                # The stage can import materials successfully even if the entry
                # imports mountCoralBook/mountFilmBook from a missing or unrelated module.
                bindings = re.finditer(r"""\bimport\s*(\{[^}]*\}|\*\s+as\s+\w+)\s*from\s*["']"""
                                       + re.escape(url) + r"""["']""", sources[path])
                code = source_code(sources[path])
                found_mount = False
                for binding in bindings:
                    names = binding[1]
                    if names.startswith("*"):
                        call = re.escape(names.split()[-1]) + r"\s*\.\s*" + mount_name
                    else:
                        name = re.search(r"\b" + mount_name + r"\b(?:\s+as\s+(\w+))?", names)
                        if not name:
                            continue
                        call = re.escape(name[1] or mount_name)
                    found_mount |= bool(re.search(r"\b" + call + r"\s*\(", code))
                if is_film:
                    film_mounted |= found_mount
                else:
                    coral_mounted |= found_mount
                continue
            if not target.startswith(".") and url not in config.script_urls and url not in config.imports:
                continue
            parent = entry.parent if url in config.imports else path.parent
            if urlsplit(url).netloc or not target:
                continue
            local = (parent / unquote(target)).resolve()
            if (local in sources or not local.is_relative_to(demo) or not local.is_file()
                    or not IGNORED.isdisjoint(local.relative_to(demo).parts)):
                continue
            if local.suffix not in {".js", ".mjs", ".cjs"}:
                continue
            sources[local] = local.read_text(encoding="utf-8-sig")
            pending.append(local)
    profile = "film-book" if ("film-book.css" in styles or film_runtime) else "coral-book-4d"
    runtime = film_runtime if profile == "film-book" else coral_runtime
    mounted = film_mounted if profile == "film-book" else coral_mounted
    return sources, styles, profile, runtime, mounted


def lint_coral(demo, entry, coral):
    sources, styles, profile, runtime, mounted = coral
    issues = []
    code = "\n".join(source_code(source) for source in sources.values())
    if profile == "film-book":
        checks = [
            ("film-book.css" in styles, "film-book.css stylesheet"),
            (runtime, "film-book.js import"),
            (mounted, "mountFilmBook(...) from film-book.js"),
        ]
    else:
        checks = [
            ("coral-book-4d.css" in styles, "coral-book-4d.css stylesheet"),
            (runtime, "coral-book-4d.js import"),
            (mounted, "mountCoralBook(...) from coral-book-4d.js"),
            (re.search(r"\bcreateCoral(?:Stage|Board)\s*\(", code), "createCoralStage(...) or createCoralBoard(...)"),
        ]
    for ok, expected in checks:
        if not ok:
            issues.append(issue("lint/coral-style", entry.name, expected, "missing " + expected))
    # Inspect authored styles too, including CSS @imports and dynamically assigned themes.
    paths = set(sources) | {p for p in demo.rglob("*.css") if IGNORED.isdisjoint(p.relative_to(demo).parts)}
    for path in sorted(paths):
        raw = path.read_text(encoding="utf-8-sig")
        matches = list(LEGACY_STYLE.finditer(re.sub(r"/\*.*?\*/|<!--.*?-->", "", raw, flags=re.S)))
        chapter_code = source_code(sources.get(path, ""))
        for rule in (CORAL_PBR, *RULES):
            matches.extend(rule.finditer(chapter_code))
        for match in matches:
            issues.append(issue("lint/coral-style", path.relative_to(demo), "Coral-Hatched Architectural Print", match[0]))
    return issues


INTERACTIVE_ANCHORS = re.compile(
    r"\bdata-(?:state|cell|param|step|jump-beat|mode|trap|predict|sym-state|sym-cell|sym-param|term)\b"
)
SECTION_MARKER = re.compile(r"\bdata-section\b|\bid\s*:\s*['\"]")
SECTION_ID_PATTERN = re.compile(r"\bid\s*:\s*['\"]([^'\"]+)['\"]")
DEFINITION_MARKER = re.compile(r"\bcb-definition\b")
CHECKPOINT_MARKER = re.compile(r"\bcheckpoint\s*:\s*\{|\bdata-predict\b")
COVERAGE_ITEM = re.compile(r"\{\s*kind\s*:\s*['\"][^'\"]+['\"]\s*,\s*label\s*:\s*['\"][^'\"]+['\"]\s*,\s*section\s*:\s*['\"]([^'\"]+)['\"]")
BEAT_DURATION_CAPTION = re.compile(r"duration\s*:\s*(\d+(?:\.\d+)?)[\s\S]{0,600}?caption\s*:\s*['\"]([^'\"]+)['\"]")
JARGON_PATTERN = re.compile(r"鬼影|钉为基线|活影片|四拍因果|先猜后演")
RAW_IDENT_RE = re.compile(r"\b([a-zA-Z]_[a-zA-Z0-9]{1,6})\b")
RAW_IDENT_SKIP = {"a_b", "x_0", "y_0"}
USER_TEXT_FIELD_RE = re.compile(
    r"""(?:note|equation|readout|label|title|param|metric|baseMetric|guide|figure)\s*[:=]\s*(['"`])((?:\\[\s\S]|(?!\1)[^\\])*)\1"""
)
TABLE_HEADER_RE = re.compile(r"<table[\s\S]*?<thead>([\s\S]*?)</thead>", re.I)
COV_SECTION_HTML_RE = re.compile(r"id\s*:\s*['\"]([^'\"]+)['\"][\s\S]{0,1200}?html\s*:\s*(?:String\.raw)?`([\s\S]*?)`")


def pedagogy_sources(demo, coral):
    sources = dict(coral[0])
    pending = list(sources)
    examples_root = (ROOT / "examples").resolve()
    while pending:
        path = pending.pop()
        for url in MODULE_REF.findall(sources[path]):
            if not url.startswith("."):
                continue
            local = (path.parent / unquote(urlsplit(url).path)).resolve()
            if local in sources or not local.is_file() or local.suffix not in {".js", ".mjs"}:
                continue
            if not (local.is_relative_to(demo) or local.is_relative_to(examples_root)):
                continue
            if not IGNORED.isdisjoint(local.parts):
                continue
            sources[local] = local.read_text(encoding="utf-8-sig")
            pending.append(local)
    return sources


def inspect_pedagogy(coral, demo=None):
    sources_map, _, profile, _, _ = coral
    if demo is not None:
        sources_map = pedagogy_sources(demo, coral)
    joined = "\n".join(sources_map.values())
    sections = len(SECTION_MARKER.findall(joined))
    anchors = len(INTERACTIVE_ANCHORS.findall(joined))
    definitions = len(DEFINITION_MARKER.findall(joined))
    checkpoints = len(CHECKPOINT_MARKER.findall(joined))
    section_ids = set(SECTION_ID_PATTERN.findall(joined))
    cov_sections = COVERAGE_ITEM.findall(joined)
    warnings = []
    if anchors == 0:
        warnings.append("零交互锚点：正文未发现 data-state / data-cell / data-param / data-step 等联动控件")
    missing_cov_sec = sorted({s for s in cov_sections if s not in section_ids})
    if missing_cov_sec:
        warnings.append(f"coverage 引用了不存在的节: {', '.join(missing_cov_sec)}")
    max_cps = 0.0
    if profile == "film-book":
        for dur_s, cap in BEAT_DURATION_CAPTION.findall(joined):
            dur = max(0.5, float(dur_s))
            cps = len(cap) / dur
            max_cps = max(max_cps, cps)
            if cps > 12.0:
                warnings.append(f"字幕过密（{cps:.1f} 字/秒 > 12）：{cap[:24]}…")
    missing_glyphs = ""
    manifest_path = (demo / "kit" / "fonts" / "glyph-manifest.json") if demo else None
    if not manifest_path or not manifest_path.is_file():
        manifest_path = ROOT / "kit" / "fonts" / "glyph-manifest.json"
    if manifest_path.is_file():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            covered = set(manifest.get("sans", "")) & set(manifest.get("serif", ""))
            if covered:
                cjk = {ch for ch in joined if 0x4E00 <= ord(ch) <= 0x9FFF}
                missing_list = sorted(cjk - covered)
                missing_glyphs = "".join(missing_list)
                if missing_glyphs:
                    warnings.append(
                        f"离线字体子集缺少 {len(missing_glyphs)} 字（{missing_glyphs[:12]}），"
                        "可运行 setup_vendor.py --fonts-only --subset-cjk 补齐"
                    )
        except (OSError, ValueError):
            pass
    jargon_hits = sorted(set(JARGON_PATTERN.findall(joined)))
    if jargon_hits:
        warnings.append(f"存在生硬 AI 造词（{', '.join(jargon_hits)}），请替换为自然教材用语")
    if profile == "coral-book-4d" and not re.search(r"\blegend\s*:", joined):
        warnings.append("CoralBook 章节未显式声明 legend（图例）")
    raw_hits = []
    for _, text_val in USER_TEXT_FIELD_RE.findall(joined):
        cleaned = re.sub(r"\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$\{[^}]*\}", " ", text_val)
        for m in RAW_IDENT_RE.findall(cleaned):
            if m not in RAW_IDENT_SKIP and m not in raw_hits:
                raw_hits.append(m)
    if raw_hits:
        warnings.append(f"用户可见文案含未排版代码下标（{', '.join(raw_hits[:6])}），请改用 KaTeX 或 Unicode/<sub>")
    section_html_map = {sid: html_body for sid, html_body in COV_SECTION_HTML_RE.findall(joined)}
    cov_gaps = []
    for cov_m in re.finditer(r"\{\s*kind\s*:\s*['\"]([^'\"]+)['\"]\s*,\s*label\s*:\s*['\"]([^'\"]+)['\"]\s*,\s*section\s*:\s*['\"]([^'\"]+)['\"]", joined):
        _, cov_label, cov_sec = cov_m.groups()
        sec_body = section_html_map.get(cov_sec)
        if not sec_body:
            continue
        for lhs, rhs in re.findall(r"([\u4e00-\u9fff]{2,6})/([\u4e00-\u9fff]{2,6})", cov_label):
            if lhs not in sec_body:
                cov_gaps.append(f"{cov_sec}:{lhs}")
            if rhs not in sec_body:
                cov_gaps.append(f"{cov_sec}:{rhs}")
    if cov_gaps:
        warnings.append(f"考点目录词条在对应正文未展开（{', '.join(cov_gaps[:4])}）")
    for thead in TABLE_HEADER_RE.findall(joined):
        if "当前值" in thead and not re.search(r"物理量|指标|含义|输出|观测", thead):
            warnings.append("汇总表含「当前值」列但缺少「物理量/指标」说明列，易造成数值含义不明")
            break
    return {
        "sections": sections,
        "interactiveAnchors": anchors,
        "definitions": definitions,
        "checkpoints": checkpoints,
        "coverageItems": len(cov_sections),
        "jargonHits": jargon_hits,
        "rawIdentifiers": raw_hits,
        "coverageGaps": cov_gaps,
        "missingGlyphs": missing_glyphs,
        "maxCaptionCps": round(max_cps, 2) if profile == "film-book" else None,
        "warnings": warnings,
    }


def process(cmd, *, payload=None, timeout=60):
    return subprocess.run(cmd, input=payload, capture_output=True, text=True,
                          encoding="utf-8", errors="replace", cwd=ROOT, timeout=timeout)


def last_line(text):
    return next((line.strip() for line in reversed(text.splitlines()) if line.strip()), "no output")


def phys(demo, entry, model, config, *, deferred):
    imports = {}
    for name, target in config.imports.items():
        parts = urlsplit(target)
        if not parts.netloc and not parts.scheme:
            path = (ROOT / unquote(parts.path).lstrip("/") if parts.path.startswith("/")
                    else entry.parent / unquote(parts.path)).resolve()
            imports[name] = path.as_uri() + ("/" if target.endswith("/") else "")
    where = model.relative_to(demo).as_posix()
    try:
        result = process(["node", str(ROOT / "scripts" / "finalize-physics.mjs")],
                         payload=json.dumps({"model": model.as_uri(), "imports": imports, "ranges": config.ranges}))
        if result.returncode == 0:
            report = json.loads(last_line(result.stdout))
            if report and "deferred" in report:
                deferred.append(where)
                return []
            if report:
                return [issue(report["code"], where, report["expected"], report["got"])]
            return []
        got = last_line(result.stderr or result.stdout)
    except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
        got = str(exc)
    return [issue("phys/runner", where, "headless model check", got)]


def render_issues(checks, entry):
    issues = []
    for check in checks:
        if check["passed"]:
            continue
        errors = check["pageErrors"] + check["consoleErrors"] + check["failedRequests"] + check["gpuErrors"]
        detail = ", ".join(errors + check["failures"])
        code = "render/runtime-error" if errors else "render/check-failed"
        issues.append(issue(code, entry, "browser verifier passes", f"{check['viewport']} {detail}"))
    return issues


def render(demo, entry, output):
    root = ROOT if demo.is_relative_to(ROOT) else demo
    relative_entry = entry.relative_to(root).as_posix()
    slug = entry.parent.name if entry.parent != root else entry.stem
    receipt_path = output / f"{slug}-receipt.json"
    try:
        result = process(["uv", "run", str(ROOT / "scripts" / "verify_stage.py"),
                          "--root", str(root), "--entry", relative_entry, "--out-dir", str(output)],
                         timeout=360)
        receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
        checks = receipt["checks"]
        if result.returncode == 0 and receipt["passed"] and checks and all(c["passed"] for c in checks):
            return [], receipt
        findings = render_issues(checks, entry.relative_to(demo).as_posix())
        if findings:
            return findings, receipt
        got = last_line(result.stderr or result.stdout)
    except (OSError, ValueError, KeyError, subprocess.TimeoutExpired) as exc:
        got = last_line(result.stderr) if "result" in locals() and result.stderr else str(exc)
    return [issue("render/verifier-error", entry.name, "complete verifier receipt", got)], None


def shot(demo, receipt):
    screenshots = [check.get("screenshot") for check in receipt["checks"]]
    frames = [p for check in receipt["checks"] for p in check.get("frames", {}).values()]
    paths = [*screenshots, *frames, receipt.get("contactSheet")]
    issues = []
    profile = receipt.get("effectiveProfile", "coral-book-4d")
    required = {"beat1", "beat4", "beat6", "dark", "capture"} if profile == "film-book" else {"prepare", "flight", "landing", "settle", "ghost", "dark"}
    for label in required - receipt["checks"][0]["frames"].keys():
        issues.append(issue("shot/missing", label, f"{profile} review frame", "missing frame"))
    for path in paths:
        if not path or not Path(path).is_file() or Path(path).stat().st_size == 0:
            issues.append(issue("shot/missing", path or "screenshot", "nonempty PNG", "missing or empty"))
    return issues, [Path(path).relative_to(demo).as_posix() for path in paths if path]


def save_state(directory, codes):
    state = directory / "state.json"
    try:
        previous = json.loads(state.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        previous = {}
    count = previous.get("count", 0) + 1 if codes and codes == previous.get("codes") else int(bool(codes))
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=directory, delete=False) as buffer:
        json.dump({"codes": codes, "count": count}, buffer)
        temporary = Path(buffer.name)
    temporary.replace(state)
    return count


def prune_runs(storage, keep=3):
    runs = sorted(
        (p for p in storage.iterdir() if p.is_dir() and p.name.startswith("run-")),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    for old in runs[keep:]:
        shutil.rmtree(old, ignore_errors=True)


def clipped(value, length):
    value = " ".join(str(value).split())
    return value if len(value) <= length else value[:length - 1] + "…"


def display(report, artifacts, repeat):
    failed = None
    print(f'dimensify finalize {report["dir"]}')
    for gate in report["gates"]:
        name, status, issues = gate["name"], gate["status"], gate["issues"]
        if status == "skip":
            reason = f" ({failed} failed)" if failed and GATES.index(name) == GATES.index(failed) + 1 else ""
            print(f"  {name:<8} skipped{reason}")
        elif status == "fail":
            failed = name
            print(f"  {name:<8} FAIL {len(issues)}")
            for item in issues[:4]:
                print(f'    {item["code"]:<26} {item["where"]}   {clipped(item["got"], 75)} → {item["fix"]}')
            if len(issues) > 4:
                print(f"    另有 {len(issues) - 4} 个问题，用 --json 查看。")
        else:
            note = gate.get("note")
            print(f"  {name:<8} PASS" + (f" ({note})" if note else ""))
            if name == "lint":
                ped_warnings = (gate.get("pedagogy") or {}).get("warnings") or []
                for w in ped_warnings[:6]:
                    print(f"    ⚠ {w}")
                if len(ped_warnings) > 6:
                    print(f"    ⚠ 另有 {len(ped_warnings) - 6} 条教学检查提示。")
            if name == "shot":
                for path in artifacts:
                    print(f"    {path}")
    if failed:
        count = len(next(gate["issues"] for gate in report["gates"] if gate["name"] == failed))
        print(f"  → 先修 {failed}，再重跑。{count} 个问题。")
    if repeat >= 3:
        print("同一组问题已重复 3 次，换思路，不要再试同样的改法。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("demo_dir", type=Path)
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--entry", type=Path, default=Path("index.html"))
    args = parser.parse_args()
    demo = args.demo_dir.resolve()
    entry = (demo / args.entry).resolve()
    if not demo.is_dir() or args.entry.is_absolute() or not entry.is_relative_to(demo) or not entry.is_file():
        parser.error("demo-dir must contain the relative --entry file")
    model = entry.parent / "model.js"
    if not model.is_file() and (demo / "model.js").is_file():
        model = demo / "model.js"
    config = Entry(entry.read_text(encoding="utf-8-sig"))
    coral = coral_sources(demo, entry, config)
    storage = demo / ".finalize"
    storage.mkdir(exist_ok=True)
    artifacts = []
    receipt = None
    gates = []
    codes = []
    pedagogy = None
    for name in GATES:
        if codes:
            gates.append({"name": name, "status": "skip", "ms": 0, "issues": []})
            continue
        start = time.monotonic()
        if name == "lint":
            issues = lint_coral(demo, entry, coral)
            pedagogy = inspect_pedagogy(coral, demo)
        elif name == "phys":
            # Browser-only stage factories are exercised by render. Pure exports run here.
            modules = [p for p, src in coral[0].items() if p != entry and PURE.search(source_code(src))]
            if model.is_file() and model not in modules:
                modules.append(model)
            deferred = []
            issues = [i for p in modules for i in phys(demo, entry, p, config, deferred=deferred)]
        elif name == "render":
            output = Path(tempfile.mkdtemp(prefix="run-", dir=storage))
            issues, receipt = render(demo, entry, output)
        else:
            issues, artifacts = shot(demo, receipt)
        codes = sorted({item["code"] for item in issues})
        gates.append({"name": name, "status": "fail" if issues else "pass",
                      "ms": round(1000 * (time.monotonic() - start)), "issues": issues})
        if name == "lint" and pedagogy is not None:
            gates[-1]["pedagogy"] = pedagogy
            gates[-1]["note"] = f"{pedagogy['sections']} 节 · {pedagogy['interactiveAnchors']} 锚点"
        if name == "phys":
            gates[-1]["models"] = [p.relative_to(demo).as_posix() for p in modules if p.relative_to(demo).as_posix() not in deferred]
            gates[-1]["browserModules"] = deferred
            if not gates[-1]["models"]:
                gates[-1]["note"] = "DOM stage factory; frame checks run in render"
        if name == "shot" and artifacts:
            gates[-1]["artifacts"] = artifacts
    repeat = save_state(storage, codes)
    prune_runs(storage, keep=3)
    report = {"version": VERSION, "dir": args.demo_dir.as_posix(), "ok": not codes, "gates": gates}
    if args.json:
        if repeat >= 3:
            report["warning"] = "同一组问题已重复 3 次，换思路，不要再试同样的改法。"
        print(json.dumps(report, ensure_ascii=False))
    else:
        display(report, artifacts, repeat)
    return int(bool(codes))


if __name__ == "__main__":
    if not sys.stdout.isatty():
        sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main())

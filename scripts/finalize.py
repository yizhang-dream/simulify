#!/usr/bin/env python3
"""Verify a Dimensify demo, stopping at the first failing gate."""
import argparse
import json
import re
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
    "lint/forbidden-api": "换用 kit/geo-sculpt.js 的倒角构造器，或由 stage 管理环境",
    "lint/coral-style": "使用 CoralBook 的样式表、mountCoralBook 和印刷材质舞台",
    "lint/mud-metalness": "绝缘材质用 0，金属用至少 0.75",
    "lint/missing-export": "从 model.js 导出 solve(params, t) 或公开可求值的模型",
    "phys/runner": "用 Node 22.15+，确认 model.js 及依赖可在无浏览器环境导入",
    "phys/contract": "公开有限的 DURATION 和可调用的求解函数",
    "phys/non-finite": "检查对应参数与时间点的非法数值、除零和边界",
    "phys/nondeterministic": "移除求解里的随机、时钟、输入变异和共享状态",
    "phys/solve-error": "修复该组参数与时间点的异常",
    "render/verifier-error": "检查 verify_stage.py 输出和浏览器安装",
    "render/hook-missing": "初始化画布后调用 exposeTestHooks，并确认 __ready",
    "render/blank-canvas": "在截图前挂载并绘制场景",
    "render/runtime-error": "修复浏览器报错或加载失败",
    "render/overflow": "调整讲解区和移动端工具栏，确保内容放得下",
    "render/frame": "把画布或活动舞台放进首屏并留出足够宽高",
    "render/hud": "移动遮挡画布或其他控件的 HUD",
    "render/chart": "为图表预留足够宽高",
    "render/prose": "检查正文里的占位文本",
    "render/typography": "按收据里的字体、字号和画布密度项修正",
    "render/visual-integrity": "检查收据里的 GPU 错误、紫屏或横向截断",
    "render/geometry-diversity": "用 geo-sculpt 构造具有轮廓差异的零件",
    "render/three-views": "检查正面、侧面和等距视角下的主体及画面边界",
    "render/initial-sparsity": "首帧只显示当前步骤涉及的主体",
    "render/temporal-scrub": "让 seek(t) 还原同一时刻的画面状态",
    "render/camera-ownership": "用户接管相机后保持其视角，直到显式恢复",
    "render/mandatory-falsify": "提供可验证的反例和数值断言",
    "render/backend": "检查浏览器可用后端与页面报告",
    "render/check-failed": "打开完整收据查看失败的视口与指标",
    "shot/missing": "检查输出目录权限，重新生成截图和 contact sheet",
}


def issue(code, where, expected, got):
    fix = FIXES[code]
    if code == "lint/forbidden-api":
        fix = fix.split("，或")[0] if "BoxGeometry" in got else "由 stage 管理环境贴图"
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
NUMBER = r"[+-]?(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?)"
RULES = (
    re.compile(r"\b(?:new\s+THREE\s*\.\s*)?\bBoxGeometry\s*\("),
    re.compile(r"\bRoomEnvironment\b"),
    re.compile(r"(?:\bscene\s*\.\s*environment|\bscene\s*\[\s*'environment'\s*\])\s*=(?!=|>)"),
)
METALNESS = re.compile(rf"\bmetalness\s*:\s*({NUMBER})(?=\s*[,}}])")
EXPORT = re.compile(r"\bexport\s+(?:(?:async\s+)?function\s+(?:solve|observe|createModel)\b|(?:const|let|var)\s+(?:solve|observe|createModel)\b|\{[^}]*\b(?:solve|observe|createModel)\s*(?=[,}]))")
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
    runtime = False
    mounted = False
    while pending:
        path = pending.pop()
        urls = MODULE_REF.findall(sources[path])
        if path == entry:
            urls += config.script_urls
        for url in urls:
            target = urlsplit(config.imports.get(url, url)).path
            if target.rsplit("/", 1)[-1] == "coral-book-4d.js":
                runtime = True
                # The stage can import materials successfully even if the entry
                # imports mountCoralBook from a missing or unrelated module.
                bindings = re.finditer(r"""\bimport\s*(\{[^}]*\}|\*\s+as\s+\w+)\s*from\s*["']"""
                                       + re.escape(url) + r"""["']""", sources[path])
                code = source_code(sources[path])
                for binding in bindings:
                    names = binding[1]
                    if names.startswith("*"):
                        call = re.escape(names.split()[-1]) + r"\s*\.\s*mountCoralBook"
                    else:
                        name = re.search(r"\bmountCoralBook\b(?:\s+as\s+(\w+))?", names)
                        if not name:
                            continue
                        call = re.escape(name[1] or "mountCoralBook")
                    mounted |= bool(re.search(r"\b" + call + r"\s*\(", code))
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
    if runtime or "coral-book-4d.css" in styles or any("mountCoralBook" in v for v in sources.values()):
        return sources, styles, runtime, mounted
    return None


def lint_coral(demo, entry, coral):
    sources, styles, runtime, mounted = coral
    issues = []
    code = "\n".join(source_code(source) for source in sources.values())
    for ok, expected in [
        ("coral-book-4d.css" in styles, "coral-book-4d.css stylesheet"),
        (runtime, "coral-book-4d.js import"),
        (mounted, "mountCoralBook(...) from coral-book-4d.js"),
        (re.search(r"\bcreateCoral(?:Stage|Board)\s*\(", code), "createCoralStage(...) or createCoralBoard(...)"),
    ]:
        if not ok:
            issues.append(issue("lint/coral-style", entry.name, expected, "missing " + expected))
    # Inspect authored styles too, including CSS @imports and dynamically assigned themes.
    paths = set(sources) | {p for p in demo.rglob("*.css") if IGNORED.isdisjoint(p.relative_to(demo).parts)}
    for path in sorted(paths):
        raw = path.read_text(encoding="utf-8-sig")
        matches = list(LEGACY_STYLE.finditer(re.sub(r"/\*.*?\*/|<!--.*?-->", "", raw, flags=re.S)))
        chapter_code = source_code(sources.get(path, ""))
        for rule in (CORAL_PBR, *RULES[1:]):
            matches.extend(rule.finditer(chapter_code))
        for match in matches:
            issues.append(issue("lint/coral-style", path.relative_to(demo), "Coral-Hatched Architectural Print", match[0]))
    return issues


def lint(demo, model):
    issues = []
    files = sorted(path for path in demo.rglob("*")
                   if path.suffix in {".js", ".mjs", ".cjs", ".html"}
                   and IGNORED.isdisjoint(path.relative_to(demo).parts))
    exports_solver = False
    for path in files:
        source = path.read_text(encoding="utf-8-sig")
        sources = Entry(source).scripts if path.suffix == ".html" else [(source, 1)]
        for fragment, start_line in sources:
            code = source_code(fragment)
            where = lambda match: f"{path.relative_to(demo).as_posix()}:{start_line + code.count(chr(10), 0, match.start())}"
            for rule in RULES:
                for match in rule.finditer(code):
                    issues.append(issue("lint/forbidden-api", where(match), "stage / bevelled geometry", match[0]))
            for match in METALNESS.finditer(code):
                literal = match[1].replace("_", "")
                value = int(literal, 0) if re.match(r"[+-]?0[xXbBoO]", literal) else float(literal)
                if 0.2 <= value <= 0.7:
                    issues.append(issue("lint/mud-metalness", where(match), "outside 0.2–0.7", f"metalness: {match[1]}"))
            if path == model and EXPORT.search(code):
                exports_solver = True
    if not exports_solver:
        issues.append(issue("lint/missing-export", f"{model.relative_to(demo).as_posix()}:1",
                            "export solve(params, t)", "no exported solver"))
    return issues


def process(cmd, *, payload=None, timeout=60):
    return subprocess.run(cmd, input=payload, capture_output=True, text=True,
                          encoding="utf-8", errors="replace", cwd=ROOT, timeout=timeout)


def last_line(text):
    return next((line.strip() for line in reversed(text.splitlines()) if line.strip()), "no output")


def phys(demo, entry, model, config, *, coral=False, deferred=None):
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
                         payload=json.dumps({"model": model.as_uri(), "imports": imports, "ranges": config.ranges, "coral": coral}))
        if result.returncode == 0:
            report = json.loads(last_line(result.stdout))
            if coral and report and "deferred" in report:
                deferred.append(where)
                return []
            if report:
                return [issue(report["code"], where, report["expected"], report["got"])]
            return []
        got = last_line(result.stderr or result.stdout)
    except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
        got = str(exc)
    return [issue("phys/runner", where, "headless model check", got)]


HARD_RENDER = {
    "geometry_diversity": ("geometryDiversity", "render/geometry-diversity"),
    "three_views": ("threeViews", "render/three-views"),
    "initial_sparsity": ("initialSparsity", "render/initial-sparsity"),
    "temporal_scrub": ("temporalScrubDeterminism", "render/temporal-scrub"),
    "camera_ownership": ("cameraOwnership", "render/camera-ownership"),
    "mandatory_falsify": ("mandatoryFalsify", "render/mandatory-falsify"),
}
RENDER_CHECKS = {
    "frame": "render/frame", "chart": "render/chart", "hud": "render/hud",
    "prose": "render/prose", "typographyCrispness": "render/typography", "backend": "render/backend",
}


def render_issues(checks, entry):
    by_code = {}
    for check in checks:
        if check["passed"]:
            continue
        if check.get("effectiveProfile") == "coral-book-4d":
            errors = check["pageErrors"] + check["consoleErrors"] + check["failedRequests"] + check["gpuErrors"]
            detail = ", ".join(check["failures"] + errors)
            code = "render/runtime-error" if errors else "render/check-failed"
            by_code.setdefault(code, ([], detail))[0].append(check["viewport"])
            continue
        metrics, oracle = check["metrics"], check["oracle"]
        visual = oracle["visualIntegrity"]
        findings = {}
        errors = check["pageErrors"] + check["consoleErrors"] + check["failedRequests"]
        if errors:
            findings["render/runtime-error"] = str(errors[0])
        if not metrics["ready"] and metrics["dimensifyVersion"] == 1:
            findings["render/hook-missing"] = "__ready and test hook absent"
        if not visual["canvasNonBlank"]:
            findings["render/blank-canvas"] = "canvas missing or blank"
        elif not visual["passed"]:
            findings["render/visual-integrity"] = "visual integrity failed"
        if metrics["guideOverflow"] or (metrics["thumbVisible"] and metrics["thumbTop"] is not None
                                        and int(check["viewport"].split("x")[0]) <= 900
                                        and metrics["thumbTop"] > int(check["viewport"].split("x")[1])):
            findings["render/overflow"] = "guide or thumb dock overflows"
        for key, code in RENDER_CHECKS.items():
            if not oracle[key]["passed"]:
                findings[code] = f'{oracle[key]["w"]}×{oracle[key]["h"]}' if key == "frame" else f"{key} failed"
        for key, (oracle_key, code) in HARD_RENDER.items():
            if check["profileGates"].get(key) == "hard" and not oracle[oracle_key]["passed"]:
                findings[code] = f"{key} failed"
        for code, detail in (findings or {"render/check-failed": "verifier rejected viewport"}).items():
            viewports, _ = by_code.setdefault(code, ([], detail))
            viewports.append(check["viewport"])
    return [issue(code, entry, "browser verifier passes", f'{detail} ({", ".join(views)})')
            for code, (views, detail) in by_code.items()]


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
    if receipt.get("effectiveProfile") == "coral-book-4d":
        for label in {"prepare", "flight", "landing", "settle", "ghost", "dark"} - receipt["checks"][0]["frames"].keys():
            issues.append(issue("shot/missing", label, "CoralBook review frame", "missing frame"))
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
    for name in GATES:
        if codes:
            gates.append({"name": name, "status": "skip", "ms": 0, "issues": []})
            continue
        start = time.monotonic()
        if name == "lint":
            issues = lint_coral(demo, entry, coral) if coral else lint(demo, model)
        elif name == "phys":
            if coral:
                # Browser-only stage factories are exercised by render. Pure exports run here.
                modules = [p for p, src in coral[0].items() if p != entry and PURE.search(source_code(src))]
                if model.is_file() and model not in modules:
                    modules.append(model)
                deferred = []
                issues = [i for p in modules for i in phys(demo, entry, p, config, coral=True, deferred=deferred)]
            else:
                issues = phys(demo, entry, model, config)
        elif name == "render":
            output = Path(tempfile.mkdtemp(prefix="run-", dir=storage))
            issues, receipt = render(demo, entry, output)
        else:
            issues, artifacts = shot(demo, receipt)
        codes = sorted({item["code"] for item in issues})
        gates.append({"name": name, "status": "fail" if issues else "pass",
                      "ms": round(1000 * (time.monotonic() - start)), "issues": issues})
        if name == "phys" and coral:
            gates[-1]["models"] = [p.relative_to(demo).as_posix() for p in modules if p.relative_to(demo).as_posix() not in deferred]
            gates[-1]["browserModules"] = deferred
            if not gates[-1]["models"]:
                gates[-1]["note"] = "DOM stage factory; frame checks run in render"
        if name == "shot" and artifacts:
            gates[-1]["artifacts"] = artifacts
    repeat = save_state(storage, codes)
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

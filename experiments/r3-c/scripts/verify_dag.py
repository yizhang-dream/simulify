"""Verify a Dimensify derivation contract and collect rendered evidence."""

import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from itertools import combinations
import json
import math
from pathlib import Path
import re
import sys
from threading import Thread
from urllib.parse import quote

from PIL import Image, ImageChops, ImageDraw
from playwright.sync_api import Error as BrowserError, sync_playwright


ROOT = Path(__file__).resolve().parents[3]
IDENTIFIER = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]*\Z")
DESKTOP = {"width": 1440, "height": 900}
MOBILE = {"width": 390, "height": 844}
MODES = ("desktop", "mobile", "dark")


class Gate:
    def __init__(self):
        self.errors = []

    def require(self, condition, code, detail):
        if not condition:
            self.errors.append((code, detail))
        return condition


def number(value):
    return type(value) in (int, float) and math.isfinite(value)


def identifier(value):
    return isinstance(value, str) and bool(IDENTIFIER.fullmatch(value))


def tokens(value):
    return isinstance(value, list) and all(isinstance(token, str) and token.strip() and token == token.strip()
                                           for token in value) and len(set(value)) == len(value)


def contract(spec, gate):
    steps = spec.get("steps") if isinstance(spec, dict) else None
    if not gate.require(isinstance(steps, list), "DAG_SCHEMA", "steps must be an array"):
        return []
    gate.require(len(steps) >= 6, "DAG_LENGTH", f"expected at least 6 steps, got {len(steps)}")
    for index, step in enumerate(steps):
        if not isinstance(step, dict):
            gate.require(False, "DAG_SCHEMA", f"step {index + 1} must be an object")
            continue
        valid = (identifier(step.get("id")) and identifier(step.get("beat"))
                 and number(step.get("t")) and 0 <= step["t"] <= 1
                 and tokens([step.get("derives")])
                 and all(tokens(step.get(key)) for key in ("assumes", "introduces", "newlyAddedActors", "activeActors"))
                 and all(identifier(actor) for key in ("newlyAddedActors", "activeActors") for actor in step.get(key, []))
                 and type(step.get("minProseChars", 80)) is int and step.get("minProseChars", 80) >= 80)
        gate.require(valid, "DAG_SCHEMA", f"invalid fields on step {index + 1} ({step.get('id')})")
    if any(code == "DAG_SCHEMA" for code, _ in gate.errors):
        return []

    for key in ("id", "beat"):
        gate.require(len({step[key] for step in steps}) == len(steps), "DAG_DUPLICATE", f"duplicate {key}")
    producers, reveals = {}, {}
    for index, step in enumerate(steps):
        for token in [*step["introduces"], step["derives"]]:
            if gate.require(token != "given" and token not in producers, "DAG_PRODUCER",
                            f"{step['id']}: reserved or duplicate output {token!r}"):
                producers[token] = index
        for actor in step["newlyAddedActors"]:
            if gate.require(actor not in reveals, "ACTOR_REINTRODUCED", f"{step['id']}: {actor} already introduced"):
                reveals[actor] = index

    edges = [set() for _ in steps]
    for index, step in enumerate(steps):
        name = step["id"]
        for token in step["assumes"]:
            if token == "given":
                continue
            source = producers.get(token)
            if gate.require(source is not None, "DAG_DANGLING", f"{name}: no producer for {token!r}"):
                edges[index].add(source)
                gate.require(source < index, "DAG_ORDER", f"{name}: {token!r} comes from {steps[source]['id']}, not a prior step")
        active = set(step["activeActors"])
        gate.require(active and set(step["newlyAddedActors"]) <= active, "ACTOR_DECLARATION",
                     f"{name}: activeActors must include all newly added actors")
        for actor in active:
            gate.require(reveals.get(actor, len(steps)) <= index, "ACTOR_DECLARATION",
                         f"{name}: active actor {actor} lacks a current or earlier introduction")
        gate.require(step["newlyAddedActors"] or isinstance(step.get("advance"), dict), "NO_ADVANCE",
                     f"{name}: declare a new actor or an advance test")

    pending = set(range(len(steps)))
    while pending:
        available = {index for index in pending if edges[index].isdisjoint(pending)}
        if not gate.require(available, "DAG_CYCLE", f"cyclic dependencies block {', '.join(steps[i]['id'] for i in sorted(pending))}"):
            break
        pending -= available
    return steps


SAMPLE = """([beat, time]) => {
    window.__dimensify.seek(beat, time);
    const visible = node => node.getClientRects().length && node.checkVisibility({checkOpacity: true, checkVisibilityCSS: true});
    const notes = [...document.querySelectorAll('.cb-note')].filter(visible).map(node => {
        const {left, right, top, bottom} = node.getBoundingClientRect();
        return {left, right, top, bottom, text: node.textContent};
    }).filter(rect => rect.right > 0 && rect.left < innerWidth && rect.bottom > 0 && rect.top < innerHeight);
    return {probe: window.__dimensifyProbe(), notes};
}"""


def seek(page, step, time=None):
    return page.evaluate(SAMPLE, [step["beat"], step["t"] if time is None else time])


def onstage(actor, require_volume=True):
    scale = actor.get("scale") if isinstance(actor, dict) else None
    if actor is None or not isinstance(scale, list) or len(scale) != 3 or not all(map(number, scale)):
        return False
    extent = min if require_volume else max
    return actor.get("visible") is True and extent(map(abs, scale)) > .05


def audit_frame(gate, tag, step, sample, future, canonical):
    probe, notes = sample["probe"], sample["notes"]
    actors = probe.get("actors", {})
    gate.require(probe.get("activeBeat") == step["beat"], "BEAT_MISMATCH", f"{tag}: seek returned {probe.get('activeBeat')}")
    for actor in future:
        gate.require(not onstage(actors.get(actor), require_volume=False), "EARLY_ACTOR", f"{tag}: {actor} visible before introduction")
    if canonical:
        visible = {actor for actor, state in actors.items() if onstage(state)}
        expected = set(step["activeActors"])
        gate.require(visible == expected, "ACTIVE_ACTOR", f"{tag}: missing {sorted(expected - visible)}, extra {sorted(visible - expected)}")

    gate.require(len(notes) <= 3, "NOTE_COUNT", f"{tag}: {len(notes)} visible notes (maximum 3)")
    overlap = [(left["text"], right["text"]) for left, right in combinations(notes, 2)
               if min(left["right"], right["right"]) > max(left["left"], right["left"])
               and min(left["bottom"], right["bottom"]) > max(left["top"], right["top"])]
    gate.require(not overlap, "NOTE_OVERLAP", f"{tag}: overlapping callouts {overlap[:3]}")
    stats = probe.get("sceneStats", probe.get("metrics", {}).get("sceneStats"))
    solid = stats.get("solidCount") if isinstance(stats, dict) else None
    lines = stats.get("rawLineCount") if isinstance(stats, dict) else None
    if gate.require(type(solid) is int and solid > 0 and type(lines) is int and lines >= 0, "SCENE_STATS",
                    f"{tag}: expected a positive solidCount and nonnegative rawLineCount, got {stats}"):
        gate.require(5 * lines <= 3 * solid, "RAW_LINE_RATIO", f"{tag}: {lines} raw lines for {solid} solids (maximum ratio 0.6)")
    return {"notes": len(notes), "solids": solid, "rawLines": lines}


def prose(page, steps, gate):
    counts = {}
    for step in steps:
        reader = page.locator(f'[data-d4-reader] [data-beat="{step["beat"]}"]')
        count = reader.evaluate_all("""nodes => {
            const paragraphs = new Set(nodes.flatMap(node => node.matches('p') ? [node] : [...node.querySelectorAll('p')]));
            const visible = node => node.checkVisibility({checkOpacity: true, checkVisibilityCSS: true});
            const keep = node => node.nodeType === Node.TEXT_NODE ? node.textContent :
                (node.nodeType === Node.ELEMENT_NODE && visible(node) &&
                 !node.matches('.katex, [data-tex], button, script, style, [hidden], [aria-hidden=true]')) ?
                    [...node.childNodes].map(keep).join('') : '';
            return [...[...paragraphs].map(keep).join('').replace(/\\s/gu, '')].length;
        }""")
        counts[step["id"]] = count
        minimum = step.get("minProseChars", 80)
        gate.require(count >= minimum, "PROSE_DEPTH", f"{step['id']}: {count} non-whitespace prose characters (minimum {minimum})")
    errors = page.locator(".katex-error").count()
    gate.require(errors == 0, "KATEX_ERROR", f"found {errors} .katex-error nodes")
    equation_count = page.locator("[data-d4-reader] .katex-display .katex").evaluate_all("""nodes => new Set(nodes
        .filter(node => node.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}) &&
            node.querySelector('math :is(mo, mfrac, msup, msub, msqrt, mtable)') && node.querySelector('.katex-html'))
        .map(node => node.querySelector('annotation[encoding="application/x-tex"]')?.textContent)
        .filter(Boolean)).size""")
    gate.require(equation_count >= 2, "DERIVATION_MATH", f"found {equation_count} distinct rendered KaTeX display derivations (minimum 2)")
    return {"nonWhitespaceCharacters": counts, "displayDerivations": equation_count, "katexErrors": errors}


def move_reader(page, step):
    page.locator(f'[data-d4-reader] [data-beat="{step["beat"]}"]').first.evaluate("node => node.scrollIntoView({block: 'start'})")


def sample_steps(page, steps, mode, gate, output=None):
    receipts, captures = [], []
    for index, step in enumerate(steps):
        future = sorted({actor for later in steps[index + 1:] for actor in later["newlyAddedActors"]})
        times = sorted({0, .25, .5, .75, 1, step["t"]})
        if output and index:
            move_reader(page, step)
        frames = []
        for time in times:
            tag = f"{mode}/{step['id']}@{time:g}"
            frame = seek(page, step, time)
            gate.require(number(frame["probe"].get("time")) and abs(frame["probe"]["time"] - time) < 1e-6,
                         "SEEK_TIME", f"{tag}: did not render the requested time")
            frames.append({"t": time, **audit_frame(gate, tag, step, frame, future, time == step["t"])})
        canonical = seek(page, step)
        if output:
            path = output / f"{index + 1:02d}-{step['id']}--{mode}.png"
            page.screenshot(path=path, animations="disabled")
            captures.append(path)
        receipts.append({"step": step["id"], "beat": step["beat"], "canonicalTime": step["t"],
                         "activeActors": sorted(name for name, actor in canonical["probe"]["actors"].items() if onstage(actor)),
                         "samples": frames})
    return receipts, captures


def field(obj, path):
    for key in path.split("."):
        if isinstance(obj, dict):
            obj = obj.get(key)
        elif isinstance(obj, list) and key.isascii() and key.isdecimal() and int(key) < len(obj):
            obj = obj[int(key)]
        else:
            return None
    return obj


def motion(page, step, rule, gate):
    name, path = rule.get("actor"), rule.get("field")
    start, end, minimum = rule.get("from"), rule.get("to"), rule.get("minDelta")
    if not gate.require(isinstance(name, str) and name in step["activeActors"] and isinstance(path, str)
                        and all(number(value) for value in (start, end, minimum)) and 0 <= start < end <= 1 and minimum > 0,
                        "MOTION_SCHEMA", f"{step['id']}: invalid motion check"):
        return None
    actors = [seek(page, step, time)["probe"]["actors"].get(name) for time in (start, end)]
    values = [field(actor, path) for actor in actors]
    if not gate.require(all(map(onstage, actors)) and all(map(number, values)), "MOTION_SAMPLE",
                        f"{step['id']}: {name}.{path} requires two visible numeric samples"):
        return None
    delta = abs(values[1] - values[0])
    gate.require(delta >= minimum, "NO_MOTION", f"{step['id']}: {name}.{path} changed by {delta:g}, expected {minimum:g}")
    return {"step": step["id"], "actor": name, "field": path, "delta": delta}


def parameter_tests(page, spec, steps, gate):
    rules = spec.get("parameterTests")
    results, tested = [], set()
    if not gate.require(isinstance(rules, list) and rules, "PARAMETER_SCHEMA", "declare at least one parameter test"):
        return results
    for rule in rules:
        if not gate.require(isinstance(rule, dict), "PARAMETER_SCHEMA", "parameter test must be an object"):
            continue
        selector, step_id, metric = (rule.get(key) for key in ("control", "step", "metric"))
        target, expected, tolerance = (rule.get(key) for key in ("target", "expected", "tolerance"))
        if not gate.require(all(isinstance(value, str) for value in (selector, step_id, metric)) and step_id in steps
                            and all(map(number, (target, expected, tolerance))) and tolerance > 0,
                            "PARAMETER_SCHEMA", f"invalid parameter test: {rule}"):
            continue
        control = page.locator(selector)
        if not gate.require(control.count() == 1 and control.get_attribute("type") == "range", "PARAMETER_CONTROL",
                            f"{selector}: expected one range input"):
            continue
        key = control.get_attribute("data-param")
        if not gate.require(key and key not in tested, "PARAMETER_CONTROL", f"{selector}: missing or duplicate parameter key"):
            continue
        tested.add(key)
        step = steps[step_id]
        previous = float(control.input_value())
        initial = field(seek(page, step)["probe"].get("metrics"), metric)
        if not gate.require(number(initial) and abs(initial - expected) > tolerance, "PARAMETER_BASELINE",
                            f"{selector}: {metric} needs a numeric baseline distinct from {expected}"):
            continue
        frames = control.evaluate("""(input, {target, metric}) => new Promise(resolve => {
            const frames = [], start = performance.now();
            input.value = String(target);
            input.dispatchEvent(new Event('input', {bubbles: true}));
            function sample() {
                const probe = window.__dimensifyProbe();
                const value = metric.split('.').reduce((object, key) => object?.[key], probe.metrics);
                frames.push({value, transitioning: probe.transitioning, beat: probe.activeBeat});
                if (performance.now() - start >= 4000 || frames.length > 2 &&
                    frames.some(frame => frame.transitioning) && !probe.transitioning) resolve(frames);
                else requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
        })""", {"target": target, "metric": metric})
        final = frames[-1]
        intermediate = [frame["value"] for frame in frames if frame["transitioning"] and frame["beat"] == step["beat"]
                        and number(frame.get("value")) and min(initial, expected) < frame["value"] < max(initial, expected)]
        gate.require(intermediate, "PARAMETER_SNAP", f"{selector}: no intermediate {metric} value observed")
        gate.require(not final["transitioning"] and final["beat"] == step["beat"] and number(final.get("value"))
                     and abs(final["value"] - expected) <= tolerance, "PARAMETER_ENDPOINT",
                     f"{selector}: expected {metric} = {expected:g}, got {final.get('value')}")
        results.append({"control": selector, "metric": metric, "initial": initial, "intermediateSamples": len(intermediate),
                        "target": target, "final": final.get("value"), "expected": expected})
        control.fill(str(previous))
        page.wait_for_function("!window.__dimensifyProbe().transitioning", polling="raf")
        page.evaluate("window.__dimensify.clearGhost?.()")
    declared = set(page.locator("[data-param]").evaluate_all("nodes => nodes.map(node => node.dataset.param)"))
    gate.require(tested == declared, "PARAMETER_COVERAGE", f"tested {sorted(tested)}, rendered {sorted(declared)}")
    return results


def canvas(page):
    return page.locator(".d4-viewport canvas").screenshot(animations="disabled")


def image_difference(before, after):
    with Image.open(BytesIO(before)) as first, Image.open(BytesIO(after)) as second:
        diff = ImageChops.difference(first.convert("RGB"), second.convert("RGB"))
        return sum(diff.convert("L").histogram()[8:]) / (diff.width * diff.height)


def transport_test(page, steps, gate):
    first, second = steps[:2]
    page.locator(f'.d4-beats button[data-beat="{first["beat"]}"]').click()
    page.wait_for_function("beat => window.__dimensifyProbe().activeBeat === beat", arg=first["beat"])
    initial = seek(page, first)["probe"]
    before = canvas(page)
    buttons = page.locator(".d4-transport button")
    seek(page, first, .1)
    buttons.nth(0).click()
    page.wait_for_function("beat => { const p = window.__dimensifyProbe(); return p.activeBeat === beat && p.time > .14; }",
                           arg=first["beat"], timeout=5000)
    seek(page, second, .02)
    buttons.nth(1).click()
    page.wait_for_function("beat => window.__dimensifyProbe().activeBeat === beat", arg=first["beat"], timeout=5000)
    page.locator(".d4-timeline").fill("0")
    page.wait_for_function("beat => { const p = window.__dimensifyProbe(); return p.activeBeat === beat && p.time === 0; }",
                           arg=first["beat"], timeout=5000)
    restored = seek(page, first)["probe"]
    diff = image_difference(before, canvas(page))
    gate.require(initial["actors"] == restored["actors"] and initial["metrics"] == restored["metrics"] and diff < .001,
                 "REWIND_STATE", f"first frame changed after transport rewind ({diff:.6f} canvas difference)")
    return {"forwardPlayback": True, "reverseCrossedBeat": True, "scrubbedToZero": True, "restoredCanvasDifference": diff}


def layout(page, mode, gate):
    info = page.evaluate("""() => {
        const stage = document.querySelector('.d4-stage'), reader = document.querySelector('[data-d4-reader]');
        const panel = stage.getBoundingClientRect(), article = reader.getBoundingClientRect();
        const surface = stage.querySelector('canvas').getBoundingClientRect();
        return {width: innerWidth, height: innerHeight, documentWidth: document.documentElement.scrollWidth,
            panelLeft: panel.left, panelRight: panel.right, panelTop: panel.top, panelBottom: panel.bottom,
            readerLeft: article.left, readerRight: article.right, readerTop: article.top,
            canvasWidth: surface.width, canvasHeight: surface.height, theme: stage.closest('[data-theme]')?.dataset.theme,
            color: getComputedStyle(stage).backgroundColor};
    }""")
    gate.require(info["documentWidth"] <= info["width"] + 1 and info["panelLeft"] >= -.5 and info["readerLeft"] >= -.5
                 and max(info["panelRight"], info["readerRight"]) <= info["width"] + .5
                 and info["canvasWidth"] > 150 and info["canvasHeight"] > 100 and info["panelBottom"] <= info["height"] + .5,
                 "LAYOUT", f"{mode}: stage or reader overflows, or the canvas is too small: {info}")
    if mode == "mobile":
        gate.require(info["panelBottom"] <= info["readerTop"] + 1 and info["readerTop"] < info["height"] - 100,
                     "MOBILE_READER", f"mobile reader is not accessible below the stage: {info}")
    else:
        gate.require(info["readerRight"] <= info["panelLeft"] + 1, "DESKTOP_COLUMNS", f"reader and stage overlap: {info}")
    return info


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


@contextmanager
def serve(directory):
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(directory))) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()


def contact_sheet(captures, output):
    width, height = 412, 270
    rows = len(captures["desktop"])
    sheet = Image.new("RGB", (len(MODES) * width, rows * height), "#e9e1d5")
    draw = ImageDraw.Draw(sheet)
    for column, mode in enumerate(MODES):
        for row, path in enumerate(captures[mode]):
            left, top = column * width, row * height
            with Image.open(path) as image:
                image.thumbnail((width - 16, height - 27))
                sheet.paste(image, (left + (width - image.width) // 2, top + 6))
            draw.text((left + 10, top + height - 19), path.stem, fill="#302820")
    sheet.save(output / "contact_sheet.png")


def verify(browser, demo, output, spec, steps, gate):
    receipts, captures, layouts, theme_canvases = {}, {}, {}, {}
    errors, external = [], []
    by_id = {step["id"]: step for step in steps}
    with serve(ROOT) as origin:
        context = browser.new_context(viewport=DESKTOP, color_scheme="light", reduced_motion="no-preference")
        try:
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)

            def local_only(route):
                if route.request.url.startswith((origin + "/", "data:", "blob:")):
                    route.continue_()
                else:
                    external.append(route.request.url)
                    route.abort()

            page.route("**/*", local_only)
            page.goto(f"{origin}/{quote(demo.relative_to(ROOT).as_posix())}/index.html", wait_until="load")
            page.wait_for_function("window.__dimensify?.ready && typeof window.__dimensifyProbe === 'function'")
            page.evaluate("document.fonts.ready.then(() => true)")
            reader = prose(page, steps, gate)
            motion_rule = spec.get("motionTest")
            motions = []
            if gate.require(isinstance(motion_rule, dict) and identifier(motion_rule.get("step")) and motion_rule["step"] in by_id,
                            "MOTION_SCHEMA", "declare a motionTest with an existing step"):
                motions.append(motion(page, by_id[motion_rule["step"]], motion_rule, gate))
            for step in steps:
                if "advance" in step and isinstance(step["advance"], dict):
                    motions.append(motion(page, step, step["advance"], gate))
            transport = transport_test(page, steps, gate)
            parameters = parameter_tests(page, spec, by_id, gate)
            page.reload(wait_until="load")
            page.wait_for_function("window.__dimensify?.ready && typeof window.__dimensifyProbe === 'function'")
            page.evaluate("document.fonts.ready.then(() => true)")
            for mode in MODES:
                page.set_viewport_size(MOBILE if mode == "mobile" else DESKTOP)
                page.evaluate("window.scrollTo(0, 0)")
                if mode == "dark":
                    page.locator(".d4-heading button").click()
                    page.wait_for_function("document.querySelector('.d4').dataset.theme === 'dark'")
                seek(page, steps[0])
                layouts[mode] = layout(page, mode, gate)
                if mode != "mobile":
                    theme_canvases[mode] = canvas(page)
                receipts[mode], captures[mode] = sample_steps(page, steps, mode, gate, output)
        finally:
            context.close()
            gate.require(not errors, "BROWSER_ERROR", f"console/page errors: {errors}")
            gate.require(not external, "EXTERNAL_REQUEST", f"attempted external requests: {external}")
    theme_difference = image_difference(theme_canvases["desktop"], theme_canvases["dark"])
    gate.require(layouts["dark"]["theme"] == "dark" and layouts["dark"]["color"] != layouts["desktop"]["color"]
                 and theme_difference >= .01, "THEME", f"dark theme did not visibly change the stage ({theme_difference:.5f})")
    contact_sheet(captures, output)
    return {"steps": len(steps), "dependencies": sum(token != "given" for step in steps for token in step["assumes"]),
            "introducedActors": sum(len(step["newlyAddedActors"]) for step in steps), "reader": reader, "frames": receipts,
            "layout": layouts, "motion": motions, "rewind": transport, "parameterTests": parameters,
            "darkImageDifference": theme_difference, "consolePageErrors": errors, "externalRequests": external,
            "evidence": {"screenshots": sum(map(len, captures.values())), "contactSheet": "contact_sheet.png"}}


LAZY_FIXTURE = """<!doctype html><meta charset=utf-8>
<style>.cb-note {position:absolute;top:120px;left:80px;width:110px;height:26px;background:peachpuff}</style>
<article data-d4-reader>
    <p data-beat="first">It starts.</p>
    <p data-beat="middle">It changes.</p>
    <p data-beat="last">It ends.</p>
</article>
<div class="cb-note">First</div><div class="cb-note">Second</div><div class="cb-note">Third</div>
<div class="cb-note">Fourth</div><div class="cb-note">Fifth</div>
<script>
    let beat = 'first', time = 0;
    const actor = {visible: true, scale: [1, 1, 1], pos: [0, 0, 0]};
    window.__dimensify = {ready: true, seek(next, t) {beat = next; time = t;}};
    window.__dimensifyProbe = () => ({activeBeat: beat, time, actors: {alpha: actor, beta: actor, gamma: actor},
        sceneStats: {solidCount: 2, rawLineCount: 8}});
</script>"""


def selftest(browser):
    gate = Gate()
    names = [("first", "alpha", ["given", "result-middle"]), ("middle", "beta", ["result-first"]),
             ("last", "gamma", ["unexplained"])]
    spec = {"steps": [{"id": name, "beat": name, "t": .8, "assumes": assumes, "introduces": [],
                       "derives": f"result-{name}", "newlyAddedActors": [actor], "activeActors": [actor]}
                      for name, actor, assumes in names]}
    steps = contract(spec, gate)
    page = browser.new_page(viewport=DESKTOP)
    try:
        page.set_content(LAZY_FIXTURE)
        prose(page, steps, gate)
        sample_steps(page, steps, "fixture", gate)
    finally:
        page.close()
    needed = {"DAG_LENGTH", "DAG_ORDER", "DAG_DANGLING", "DAG_CYCLE", "PROSE_DEPTH", "DERIVATION_MATH", "EARLY_ACTOR",
              "ACTIVE_ACTOR", "NOTE_COUNT", "NOTE_OVERLAP", "RAW_LINE_RATIO"}
    diagnostics = dict(reversed(gate.errors))
    missing = needed.difference(diagnostics)
    if missing:
        raise RuntimeError(f"selftest regression: missing rejection diagnostics {sorted(missing)}")
    print("SELFTEST PASS: rejected synthetic lazy fixture")
    for code in sorted(needed):
        print(f"  {code}: {diagnostics[code]}")


def print_errors(gate):
    groups = {}
    for code, detail in gate.errors:
        groups.setdefault(code, []).append(detail)
    for code, details in groups.items():
        for detail in details[:3]:
            print(f"{code}: {detail}", file=sys.stderr)
        if len(details) > 3:
            print(f"{code}: {len(details) - 3} further failing samples", file=sys.stderr)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("demo", type=Path, nargs="?")
    parser.add_argument("--output-dir", type=Path)
    parser.add_argument("--chromium-executable", type=Path)
    parser.add_argument("--selftest", action="store_true")
    args = parser.parse_args()
    if args.selftest == (args.demo is not None) or (not args.selftest and args.output_dir is None):
        parser.error("provide DEMO and --output-dir, or use --selftest")
    gate = Gate()
    try:
        if not args.selftest:
            demo, output = args.demo.resolve(), args.output_dir.resolve()
            if not demo.is_relative_to(ROOT):
                parser.error(f"demo directory must be inside {ROOT}")
            spec = json.loads((demo / "process-spec.json").read_text(encoding="utf-8"))
            steps = contract(spec, gate)
            if gate.errors:
                print_errors(gate)
                return 1
            output.mkdir(parents=True, exist_ok=True)
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True, executable_path=args.chromium_executable,
                                                args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
            try:
                if args.selftest:
                    selftest(browser)
                    return 0
                receipt = verify(browser, demo, output, spec, steps, gate)
            finally:
                browser.close()
        receipt["status"] = "fail" if gate.errors else "pass"
        receipt["errors"] = [{"gate": code, "detail": detail} for code, detail in gate.errors]
        (output / "receipt.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        if gate.errors:
            print_errors(gate)
            return 1
        frames = [frame for mode in receipt["frames"].values() for step in mode for frame in step["samples"]]
        max_ratio = max(frame["rawLines"] / frame["solids"] for frame in frames)
        print(f"PASS: {receipt['steps']} steps, {receipt['dependencies']} earlier dependencies, "
              f"{receipt['introducedActors']} progressive actors, {len(frames)} frame samples, "
              f"max {max(frame['notes'] for frame in frames)} notes, max raw-line ratio {max_ratio:.2f}")
        print(f"Evidence: {output / 'contact_sheet.png'}")
        return 0
    except (OSError, ValueError, RuntimeError, BrowserError) as error:
        gate.require(False, "VERIFIER_ERROR", str(error))
        print_errors(gate)
        return 1


if __name__ == "__main__":
    sys.exit(main())

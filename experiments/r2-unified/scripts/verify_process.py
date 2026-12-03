#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import math
import sys
import tempfile
import threading
from dataclasses import dataclass
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from io import BytesIO
import re

from PIL import Image, ImageChops, ImageDraw
from playwright.sync_api import Error as PlaywrightError
from playwright.sync_api import sync_playwright


class GateError(RuntimeError):
    pass


@dataclass
class LocalServer:
    root: Path
    entry: Path | None = None

    def __enter__(self):
        root = self.root

        class Handler(SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(root), **kwargs)

            def log_message(self, *_args):
                return

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        entry = self.entry or Path("index.html")
        self.url = f"http://127.0.0.1:{self.server.server_port}/{entry.as_posix()}"
        return self

    def __exit__(self, *_args):
        self.server.shutdown()
        self.thread.join(timeout=2)
        self.server.server_close()


def fail(message: str):
    raise GateError(message)


PHASES = ("cause", "action", "outcome")
TRANSFORMS = {"pos", "scale", "rotY"}
CANVAS = ".d4-viewport canvas"


def read_spec(demo_dir):
    spec = json.loads((demo_dir / "process-spec.json").read_text(encoding="utf-8"))
    mechanisms = spec["mechanisms"]
    topology = spec["topology"]
    if topology not in {"single-system", "multi-mechanism"} or not mechanisms:
        fail("declare topology and at least one mechanism")
    scenes = {mechanism["scene"] for mechanism in mechanisms}
    if topology == "single-system" and len(scenes) != 1:
        fail("single-system must use one shared scene")
    if topology == "multi-mechanism" and (len(mechanisms) < 2 or len(scenes) != len(mechanisms)):
        fail("multi-mechanism must use a distinct scene per mechanism")
    used = set()
    for mechanism in mechanisms:
        name = mechanism["id"]
        if name in used or not re.fullmatch(r"[\w-]+", name, re.ASCII):
            fail(f"invalid or duplicate mechanism ID: {name}")
        used.add(name)
        actors = mechanism["actors"]
        if not actors or len(set(actors)) != len(actors):
            fail(f"{name} needs distinct named actors")
        phases = mechanism["phases"]
        if tuple(phase["id"] for phase in phases) != PHASES:
            fail(f"{name} needs ordered cause, action and outcome checkpoints")
        times = {}
        for phase in phases:
            if not (phase["beat"] and times.get(phase["beat"], -1) < phase["t"] <= 1 and phase["t"] >= 0 and all(
                phase[key].strip() for key in ("cause", "intermediate_action", "observable_outcome")
            )):
                fail(f"{name} checkpoint {phase['id']} needs a beat, increasing normalized time and causal observations")
            times[phase["beat"]] = phase["t"]
        invariants = mechanism["invariants"]
        motions = [rule for rule in invariants if rule["type"] == "actor-motion"]
        if not motions or len(motions) == len(invariants):
            fail(f"{name} needs an actor-motion invariant and a separate observation invariant")
        for rule in invariants:
            required = {"actor-state": {"equals", "min", "max"}, "pair-distance": {"min", "max"}}.get(rule["type"])
            if required and not required.intersection(rule):
                fail(f"{name} {rule['type']} needs at least one constraint")
        for rule in motions:
            if (rule["actor"] not in actors or not rule["fields"] or set(rule["fields"]) - TRANSFORMS or
                    rule["minDelta"] <= 0 or len(rule["between"]) != 2 or
                    PHASES.index(rule["between"][0]) >= PHASES.index(rule["between"][1])):
                fail(f"{name} actor-motion must name a declared actor, world transform, minimum and ordered phases")
        if len({test["selector"] for test in mechanism["anchorTests"]}) < 2:
            fail(f"{name} needs separate formula and prose anchor tests")
        for test in mechanism["parameterTests"]:
            minimum = test["intermediate"].get("minFraction", .05)
            maximum = test["intermediate"].get("maxFraction", .95)
            if not 0 <= minimum < maximum <= 1 or test["minChange"] <= 0 or test["tolerance"] < 0:
                fail(f"{name} parameter bounds must validate nonzero change and an interior fraction")
    return spec


def actor_field(actor, field):
    value = actor
    for part in field.split("."):
        value = value[int(part)] if part.isdigit() else value[part]
    return value


def distance(a, b):
    return math.sqrt(sum((float(x) - float(y)) ** 2 for x, y in zip(a, b)))


def numeric_delta(a, b):
    if isinstance(a, list) and isinstance(b, list):
        return distance(a, b)
    return abs(a - b) if type(a) in (int, float) and type(b) in (int, float) else float(a != b)


def canvas_capture(page):
    return page.locator(CANVAS).screenshot(style=".d4-viewport > :not(canvas){visibility:hidden!important}")


def visual_diff(first, second):
    with Image.open(BytesIO(first)) as before, Image.open(BytesIO(second)) as after:
        if before.size != after.size:
            fail("canvas dimensions changed during a gate")
        channels = ImageChops.difference(before.convert("RGB"),after.convert("RGB")).split()
        hist = ImageChops.lighter(ImageChops.lighter(channels[0],channels[1]),channels[2]).histogram()
        return sum(hist[18:])/sum(hist)


def print_palette(image):
    with Image.open(BytesIO(image)) as canvas:
        colors = canvas.convert('RGB').getcolors(canvas.width*canvas.height)
    targets = {'paper':(250,246,238),'ink':(28,27,25),'coral':(224,90,71)}
    return {name:sum(count for count,color in colors if max(abs(a-b) for a,b in zip(color,target))<=4)
            for name,target in targets.items()}


def check_invariant(invariant, samples):
    kind = invariant.get("type")
    if kind == "actor-motion":
        actor_name = invariant["actor"]
        before_name, after_name = invariant["between"]
        before = samples[before_name]["actors"].get(actor_name)
        after = samples[after_name]["actors"].get(actor_name)
        if before is None or after is None or not (before["visible"] or after["visible"]):
            fail(f"causal invariant actor-motion missing actor {actor_name}")
        deltas = [abs(math.remainder(before[field] - after[field], 2 * math.pi)) if field == "rotY"
                  else numeric_delta(before[field], after[field]) for field in invariant["fields"]]
        if max(deltas) < invariant["minDelta"]:
            fail(f"causal invariant actor-motion failed for {actor_name}: deltas={deltas}")
    elif kind == "number":
        actual = actor_field(samples[invariant["phase"]],invariant["path"])
        if not math.isclose(actual, invariant["expected"], rel_tol=0, abs_tol=invariant["tolerance"]):
            fail(f"causal invariant {invariant['path']} expected {invariant['expected']}, observed {actual}")
    elif kind == "actor-state":
        phase = samples[invariant["phase"]]
        value = actor_field(phase["actors"][invariant["actor"]], invariant["field"])
        if "equals" in invariant and value != invariant["equals"]:
            fail(f"causal invariant actor-state failed for {invariant['actor']} field {invariant['field']}")
        if invariant.get("min") is not None and float(value) < float(invariant["min"]):
            fail(f"causal invariant actor-state below minimum for {invariant['actor']}")
        if invariant.get("max") is not None and float(value) > float(invariant["max"]):
            fail(f"causal invariant actor-state above maximum for {invariant['actor']}")
    elif kind == "metric-value":
        phase = samples[invariant["phase"]]
        actual = float(phase["metrics"][invariant["metric"]])
        if abs(actual - float(invariant["expected"])) > float(invariant.get("tolerance", 1e-3)):
            fail(f"causal invariant metric-value failed for {invariant['metric']}: {actual} != {invariant['expected']}")
    elif kind == "pair-distance":
        phase = samples[invariant["phase"]]
        first = phase["actors"][invariant["actorA"]]["pos"]
        second = phase["actors"][invariant["actorB"]]["pos"]
        actual = distance(first, second)
        if invariant.get("min") is not None and actual < float(invariant["min"]):
            fail(f"causal invariant pair-distance below minimum: {actual}")
        if invariant.get("max") is not None and actual > float(invariant["max"]):
            fail(f"causal invariant pair-distance above maximum: {actual}")
    else:
        fail(f"unsupported invariant type {kind}")


def json_probe(page):
    probe = page.evaluate("window.__dimensifyProbe()")
    for flag in ("transitioning", "sceneTransitioning", "ghostActive"):
        if type(probe[flag]) is not bool:
            fail(f"probe {flag} must be boolean")
    if not 0 <= probe["time"] <= 1 or not isinstance(probe["metrics"], dict):
        fail("probe time or metrics are malformed")
    for name, actor in probe["actors"].items():
        if any(len(actor[field]) != 3 or not all(map(math.isfinite, actor[field])) for field in ("pos", "scale")):
            fail(f"invalid world-space vectors for {name}")
        if type(actor["visible"]) is not bool or not math.isfinite(actor["rotY"]) or "value" not in actor:
            fail(f"invalid visibility, rotation or value for {name}")
    return probe


def settled(page):
    page.wait_for_function("""() => {
        const probe = window.__dimensifyProbe();
        return !probe.transitioning && !probe.sceneTransitioning;
    }""", timeout=8000)


def seek(page, mechanism, phase):
    page.evaluate("([beat, time]) => window.__dimensify.seek(beat, time)", [phase["beat"], phase["t"]])
    settled(page)
    probe = json_probe(page)
    if (probe["activeScene"] != mechanism["scene"] or probe["activeBeat"] != phase["beat"] or
            abs(probe["time"] - phase["t"]) > 1e-6):
        fail(f"seek failed for {mechanism['id']} / {phase['id']}")
    if missing := set(mechanism["actors"]) - probe["actors"].keys():
        fail(f"{mechanism['id']} / {phase['id']} missing actors: {sorted(missing)}")
    return probe


def phase_samples(page, mechanism, output_dir, mode):
    samples, images = {}, []
    for phase in mechanism["phases"]:
        samples[phase["id"]] = seek(page, mechanism, phase)
        basename = f"{mechanism['id']}--{phase['id']}--{mode}"
        page.screenshot(path=output_dir / f"{basename}.png")
        if mode == "desktop":
            image = canvas_capture(page)
            (output_dir / f"{basename}--canvas.png").write_bytes(image)
            images.append(image)
    return samples, images


def baseline(page, dark=False):
    page.evaluate("document.fonts.ready")
    view = page.evaluate("""() => {
        const root = document.querySelector('.d4');
        const style = getComputedStyle(root);
        return { viewport: innerWidth, document: document.documentElement.scrollWidth,
                 book: root.scrollWidth, width: root.clientWidth, scheme: style.colorScheme,
                 stripe: style.getPropertyValue('--stripe').trim(), background: style.backgroundColor };
    }""")
    if view["document"] > view["viewport"] + 1 or view["book"] > view["width"] + 1:
        fail(f"horizontal overflow: {view}")
    if not page.locator(".katex .katex-mathml math").count():
        fail("KaTeX was not rendered")
    if view["stripe"].lower() != "#e05a47" or view["scheme"] != ("dark" if dark else "light"):
        fail(f"unexpected print palette or color scheme: {view}")
    return view["background"]


def check_rewind(page, mechanism):
    cause, action, outcome = mechanism["phases"]
    before = seek(page, mechanism, action)
    image = canvas_capture(page)
    seek(page, mechanism, outcome)
    seek(page, mechanism, cause)
    after = seek(page, mechanism, action)
    for section in ("actors", "metrics"):
        if before[section].keys() != after[section].keys():
            fail(f"rewind changed probe keys in {section}")
        for name, value in before[section].items():
            fields = value if section == "actors" else {name: value}
            result = after[section][name] if section == "actors" else {name: after[section][name]}
            for field, initial in fields.items():
                if numeric_delta(initial, result[field]) > 1e-5:
                    fail(f"rewind mismatch in {section}.{name}.{field}")
    difference = visual_diff(image, canvas_capture(page))
    if difference > .0001:
        fail(f"rewind changed the rendered canvas: {difference}")
    return difference


def check_anchors(page, mechanism, alternate):
    checked = []
    kinds = set()
    for test in mechanism["anchorTests"]:
        anchor = page.locator(test["selector"])
        metadata = anchor.evaluate("""element => ({
            reader: !!element.closest('[data-d4-reader]'), beat: element.dataset.beat,
            formula: element.matches('[data-tex], .katex') || !!element.querySelector('.katex')
        })""")
        if not metadata["reader"] or metadata["beat"] != test["beat"]:
            fail(f"invalid reader data-beat anchor: {test['selector']}")
        own_phases = [(mechanism, phase) for phase in mechanism["phases"] if phase["beat"] != test["beat"]]
        source = (own_phases or [entry for entry in alternate if entry[1]["beat"] != test["beat"]])
        if "fromBeat" in test:
            page.evaluate("([beat, time]) => window.__dimensify.seek(beat, time)", [test["fromBeat"], test.get("fromTime", 0)])
            settled(page)
        elif source:
            seek(page, *source[0])
        else:
            fail(f"anchor {test['selector']} needs a distinct fromBeat")
        if json_probe(page)["activeBeat"] == test["beat"]:
            fail(f"anchor {test['selector']} needs another beat to prove a switch")
        before = canvas_capture(page)
        anchor.evaluate("element => element.click()")
        page.wait_for_function("id => window.__dimensifyProbe().activeBeat === id", arg=test["beat"], timeout=8000)
        settled(page)
        if json_probe(page)["activeScene"] != mechanism["scene"] or anchor.get_attribute("aria-current") != "step":
            fail(f"anchor did not synchronize the expected scene and prose: {test['selector']}")
        diff = visual_diff(before, canvas_capture(page))
        if diff < .0005:
            fail(f"anchor did not visibly update the canvas: {test['selector']}")
        kind = "formula" if metadata["formula"] else "prose"
        kinds.add(kind)
        checked.append({**test, "kind": kind, "canvasChanged": diff})
    if kinds != {"formula", "prose"}:
        fail(f"{mechanism['id']} must exercise both formula and prose anchors")
    return checked


def set_control(control, value):
    kind = control.evaluate("element => element.tagName === 'SELECT' ? 'select' : element.type")
    if kind == "checkbox":
        if type(value) is not bool:
            fail("checkbox targetValue must be boolean")
        control.evaluate("(element, target) => { if (element.checked !== target) element.click(); }", value)
    elif kind == "select":
        control.select_option(str(value))
    elif kind in {"range", "number"}:
        control.evaluate("""(element, target) => {
            element.value = target;
            element.dispatchEvent(new Event('input', { bubbles: true }));
            element.dispatchEvent(new Event('change', { bubbles: true }));
        }""", str(value))
        if float(control.input_value()) != float(value):
            fail(f"control clamped or rounded declared value: {value}")
    else:
        fail(f"unsupported parameter control: {kind}")


def wait_metric(page, metric, expected, tolerance):
    page.wait_for_function("""([metric, expected, tolerance]) => {
        const probe = window.__dimensifyProbe();
        return !probe.transitioning && !probe.sceneTransitioning &&
            Math.abs(probe.metrics[metric] - expected) <= tolerance;
    }""", arg=[metric, expected, tolerance], timeout=8000)


def check_parameters(page, mechanism):
    results = []
    for test in mechanism["parameterTests"]:
        control = page.locator(test["control"])
        if control.get_attribute("data-param") is None:
            fail(f"parameter control needs data-param: {test['control']}")
        previous = control.evaluate("element => element.type === 'checkbox' ? element.checked : element.value")
        phase = next(phase for phase in mechanism["phases"] if phase["id"] == test.get("phase", "outcome"))
        before = seek(page, mechanism, phase)
        image = canvas_capture(page)
        page.evaluate("""() => {
            const frames = [];
            window.__processGateFrames = frames;
            const sample = () => {
                if (window.__processGateFrames !== frames) return;
                const probe = window.__dimensifyProbe();
                if (probe.transitioning) frames.push(probe);
                requestAnimationFrame(sample);
            };
            requestAnimationFrame(sample);
        }""")
        set_control(control, test["targetValue"])
        metric = test["expectedMetric"]
        wait_metric(page, metric, test["expected"], test["tolerance"])
        after = json_probe(page)
        frames = page.evaluate("() => { const frames = window.__processGateFrames; delete window.__processGateFrames; return frames; }")
        if (after["activeScene"], after["activeBeat"], after["time"]) != (before["activeScene"], before["activeBeat"], before["time"]):
            fail(f"parameter {test['control']} changed checkpoints; declare its target phase")
        page.evaluate("window.__dimensify.clearGhost()")
        diff = visual_diff(image, canvas_capture(page))
        if numeric_delta(before["metrics"][metric], after["metrics"][metric]) < test["minChange"] or diff < .0005:
            fail(f"parameter {test['control']} produced insufficient metric or canvas change")
        rule = test["intermediate"]
        path = rule["path"]
        start, finish = (actor_field(probe, path) for probe in (before, after))
        if abs(finish - start) < 1e-8:
            fail(f"no parameter displacement on {path}")
        low, high = rule.get("minFraction", .05), rule.get("maxFraction", .95)
        fractions = [(actor_field(frame, path) - start) / (finish - start) for frame in frames if frame["ghostActive"]]
        intermediate = [fraction for fraction in fractions if low < fraction < high]
        if not intermediate or not after["ghostActive"]:
            fail(f"parameter snapped or lacked a Ghost on {path}; sampled fractions: {fractions}")
        results.append(dict(control=test["control"], initial=before["metrics"][metric], final=after["metrics"][metric],
                            canvasChanged=diff, intermediateFractions=intermediate, sampledFrames=len(frames)))
        set_control(control, previous)
        wait_metric(page, metric, before["metrics"][metric], test["tolerance"])
        page.evaluate("window.__dimensify.clearGhost()")
    return results


def contact_sheet(screenshots, output_dir):
    columns, width, height = 4, 360, 250
    sheet = Image.new("RGB", (columns * width, math.ceil(len(screenshots) / columns) * height), "#f4eee4")
    draw = ImageDraw.Draw(sheet)
    for index, screenshot in enumerate(screenshots):
        left, top = (index % columns) * width, (index // columns) * height
        with Image.open(screenshot) as image:
            image.thumbnail((width, height - 26))
            sheet.paste(image, (left + (width - image.width) // 2, top + 2))
        draw.text((left + 8, top + height - 23), screenshot.stem[:48], fill="#2b2722")
    sheet.save(output_dir / "contact_sheet.png")


def verify_demo(demo_dir, output_dir):
    spec = read_spec(demo_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    receipt = {"demo": str(demo_dir), "topology": spec["topology"], "mechanisms": []}
    repo = Path(__file__).resolve().parents[3]
    try:
        serve_root = repo if demo_dir.is_relative_to(repo) else demo_dir
        entry = demo_dir.relative_to(serve_root) / "index.html"
        alternate = [(mechanism, phase) for mechanism in spec["mechanisms"] for phase in mechanism["phases"]]
        with LocalServer(serve_root, entry) as server, sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True, args=["--enable-unsafe-swiftshader"])
            page = browser.new_page(viewport={"width": 1440, "height": 900}, color_scheme="light")
            errors, external = [], []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("console", lambda event: errors.append(event.text) if event.type == "error" else None)
            origin = server.url.rsplit(f"/{entry.as_posix()}", 1)[0] + "/"

            def offline(route):
                url = route.request.url
                if url.startswith(origin):
                    route.continue_()
                else:
                    external.append(url)
                    route.abort()

            page.route("**/*", offline)
            page.goto(server.url, wait_until="load")
            page.wait_for_function("window.__dimensify?.ready && typeof window.__dimensifyProbe === 'function'", timeout=8000)
            light = baseline(page)
            controls = set(page.locator(".d4 [data-param]").evaluate_all("nodes => nodes.map(element => element.dataset.param)"))
            declared = {page.locator(test["control"]).get_attribute("data-param")
                        for mechanism in spec["mechanisms"] for test in mechanism["parameterTests"]}
            if controls != declared:
                fail(f"parameterTests must cover all controls: missing {sorted(controls - declared)}, unexpected {list(declared - controls)}")
            for mechanism in spec["mechanisms"]:
                page.evaluate("window.__dimensify.clearGhost()")
                samples, images = phase_samples(page, mechanism, output_dir, "desktop")
                for invariant in mechanism["invariants"]:
                    check_invariant(invariant, samples)
                diffs = [visual_diff(left, right) for left, right in zip(images, images[1:])]
                if min(diffs) < .0005:
                    fail(f"causal canvas gate failed for {mechanism['id']}: adjacent changed fractions {diffs}")
                palettes = [print_palette(image) for image in images]
                palette = {name: max(sample[name] for sample in palettes) for name in palettes[0]}
                if min(palette.values()) < 12:
                    fail(f"rendered canvas missing print colors: {palette}")
                rewind = check_rewind(page, mechanism)
                anchors = check_anchors(page, mechanism, alternate)
                parameters = check_parameters(page, mechanism)
                page.evaluate("window.scrollTo(0, 0)")
                page.set_viewport_size({"width": 390, "height": 844})
                baseline(page)
                phase_samples(page, mechanism, output_dir, "mobile")
                page.set_viewport_size({"width": 1440, "height": 900})
                page.evaluate("window.__dimensify.setTheme(true)")
                if baseline(page, dark=True) == light:
                    fail("dark mode did not change the background")
                phase_samples(page, mechanism, output_dir, "dark")
                if visual_diff(images[-1], canvas_capture(page)) < .001:
                    fail("dark mode did not change the rendered stage")
                page.evaluate("window.__dimensify.setTheme(false)")
                receipt["mechanisms"].append(dict(id=mechanism["id"], scene=mechanism["scene"], phaseProbes=samples,
                    adjacentCanvasChanges=diffs, palettePixels=palette, rewindCanvasChange=rewind,
                    anchorTests=anchors, parameterTests=parameters, status="pass"))
            browser.close()
            if errors or external:
                fail(f"browser errors: {errors}; external requests: {external}")
    except (GateError, PlaywrightError) as error:
        if 'errors' in locals() and (errors or external):
            raise GateError(f"{error}; browser errors: {errors}; external requests: {external}") from error
        raise
    screenshots = [output_dir / f"{mechanism['id']}--{phase['id']}--{mode}.png"
                   for mechanism in spec["mechanisms"] for phase in mechanism["phases"]
                   for mode in ("desktop", "desktop--canvas", "mobile", "dark")]
    contact_sheet(screenshots, output_dir)
    receipt.update(status="pass", checks=dict(consolePageErrors=[], externalRequests=[], desktop="pass", mobile="pass",
                   darkMode="pass", katex="pass", palette="pass", causalActors="pass", rewind="pass"),
                   evidence=dict(screenshots=len(screenshots), contactSheet="contact_sheet.png"))
    return receipt


def selftest(output_dir=None):
    candidate = Path(__file__).resolve().parents[1]
    with tempfile.TemporaryDirectory(prefix="gate-fixture-", dir=candidate) as temp:
        demo = Path(temp)
        phases = [dict(id=name, beat="move", t=index / 2, cause="Start condition",
                       intermediate_action="Change the named object", observable_outcome="Measure its transform")
                  for index, name in enumerate(PHASES)]
        contract = dict(topology="multi-mechanism", mechanisms=[dict(id="test", scene="main", phases=phases,
            actors=["object"], invariants=[
                dict(type="actor-motion", actor="object", fields=["pos"], between=["cause", "action"], minDelta=.3),
                dict(type="number", phase="action", path="actors.object.pos.1", expected=1.25, tolerance=.01)],
            anchorTests=[dict(selector="#formula", beat="move", fromBeat="other-start"),
                         dict(selector="#prose", beat="overview", fromBeat="move", fromTime=1)],
            parameterTests=[dict(control="#amount", targetValue=4, expectedMetric="position", expected=4.25,
                                 tolerance=.001, minChange=.5, intermediate=dict(path="actors.object.pos.1")),
                            dict(control="#enabled", targetValue=True, expectedMetric="position", expected=3.25,
                                 tolerance=.001, minChange=.5, intermediate=dict(path="actors.object.pos.1"))]),
            dict(id="other", scene="other", phases=[{**phase, "beat": "other-move"} for phase in phases],
                actors=["arrow"], invariants=[
                    dict(type="actor-motion", actor="arrow", fields=["pos"], between=["cause", "action"], minDelta=.5),
                    dict(type="number", phase="action", path="actors.arrow.pos.0", expected=0, tolerance=.001)],
                anchorTests=[dict(selector="#other-formula", beat="other-move", fromBeat="move"),
                             dict(selector="#other-prose", beat="other-start", fromBeat="other-move", fromTime=1)],
                parameterTests=[])])
        (demo / "process-spec.json").write_text(json.dumps(contract), encoding="utf-8")
        page = r'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="data:,"><link rel="stylesheet" href="../kit/dimensify-4d.css">
<script type="importmap">{"imports":{"three":"../../../kit/vendor/three/three.module.js"}}</script>
<main id="book"><article data-d4-reader><h1>Gate fixture</h1><p id="prose" data-beat="overview">Overview</p>
<p><span id="formula" data-beat="move" data-tex="a+b"></span></p>
<label>Amount <input id="amount" data-param="amount" type="range" min="1" max="5" step="1"></label>
<label><input id="enabled" data-param="enabled" type="checkbox"> Enable</label>
<p id="other-prose" data-beat="other-start">Second overview</p>
<p><span id="other-formula" data-beat="other-move" data-tex="a-b"></span></p></article></main>
<script type="module">
import * as THREE from 'three';
import { mountDimensifyBook, createActorStream, createSliceVolume, createMorphProfile, createStageChain,
    createVectorRig } from '../kit/dimensify-4d.js';
mountDimensifyBook(document.querySelector('#book'), {
    scenes: [{ id: 'main', build(stage, group) {
        const mesh = stage.solid(group, new THREE.BoxGeometry(3, .5, 2), stage.material('paper'));
        const marker = stage.solid(group, new THREE.BoxGeometry(.3, .3, .3), stage.material('accent'));
        return { render(t, { beat, params, weight }) {
            const height = .25 + t * params.amount + weight('enabled', true);
            mesh.position.set(beat.id === 'overview' ? 2 : -1, STATIC ? .25 : height, 0);
            marker.position.set(t * 3 - 1.5, .35, 1.5);
            return { actors: { object: mesh }, metrics: { position: height } };
        } };
    } }, { id: 'other', camera: { theta: -.45 }, build(stage) {
        const stream = createActorStream(stage, { actors: [{ path: t => [2.6 * t - 1.3, .3, 1.6] }] });
        const slice = createSliceVolume(stage, { range: [-2, -.2], profile: x => (x + 2) * .4, z: -1.25 });
        const morph = createMorphProfile(stage, { range: [.4, 2], from: () => ({ top: .3 }),
            to: x => ({ top: .45 * x }), z: -1.25 });
        const chain = createStageChain(stage, { stations: [{ position: [-1.3, 0, 1.6] }, { position: [1.3, 0, 1.6] }] });
        const vectors = createVectorRig(stage, { radius: .09 });
        return { render(t, { beat }) {
            const step = beat.id === 'other-start' ? .15 : t;
            stream.update(step);
            slice.update({ descent: step, cut: -1.2, split: step >= .5, scale: 1 + step * .3 });
            morph.update(step);
            chain.update([.2 + step * .7, (1 - step) * .5], [step, 1 - step]);
            vectors.update([{ origin: [3 * step - 1.5, .3, 0], vector: [.4, .7 + step, .1] }]);
            return { actors: { arrow: vectors.arrows[0].group }, metrics: { step } };
        } };
    } }],
    beats: [{ id: 'overview', scene: 'main' }, { id: 'move', scene: 'main', at: .65, formula: 'a+b' },
        { id: 'other-start', scene: 'other' }, { id: 'other-move', scene: 'other', at: .7, formula: 'a-b' }],
    params: [{ key: 'amount', value: 2 }, { key: 'enabled', value: false }], transitionMs: DURATION
});</script>'''
        index = demo / "index.html"
        index.write_text(page.replace("STATIC", "false").replace("DURATION", "650"), encoding="utf-8")
        evidence = output_dir or demo / "positive"
        receipt = verify_demo(demo, evidence)
        (evidence / "receipt.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
        print(f"SELFTEST PASS: two scenes, moving actors, rewind, anchors, slider and toggle accepted ({receipt['evidence']['screenshots']} screenshots)")
        for static, duration, reason in [("true", "650", "causal invariant actor-motion failed for object"),
                                         ("false", "0", "parameter snapped or lacked a Ghost")]:
            index.write_text(page.replace("STATIC", static).replace("DURATION", duration), encoding="utf-8")
            try:
                verify_demo(demo, demo / "negative")
            except GateError as error:
                if reason not in str(error):
                    raise
                print(f"SELFTEST PASS: rejected counterexample: {error}")
            else:
                fail(f"counterexample passed: {reason}")
    return 0


def main():
    parser = argparse.ArgumentParser(description="Verify a Dimensify process contract and export evidence")
    parser.add_argument("demo_dir", nargs="?")
    parser.add_argument("--output-dir")
    parser.add_argument("--selftest", action="store_true")
    args = parser.parse_args()
    if args.selftest:
        return selftest(Path(args.output_dir).resolve() if args.output_dir else None)
    if not args.demo_dir:
        parser.error("demo_dir is required unless --selftest is used")
    demo = Path(args.demo_dir).resolve()
    output_dir = Path(args.output_dir or demo / "evidence").resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    try:
        receipt = verify_demo(demo, output_dir)
    except (GateError, PlaywrightError, OSError, KeyError, TypeError, ValueError, IndexError, StopIteration) as error:
        receipt = {"status": "fail", "reason": str(error)}
        print(f"VERIFY FAIL: {error}", file=sys.stderr)
    (output_dir / "receipt.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2), encoding="utf-8")
    if receipt["status"] == "fail":
        return 1
    print(f"VERIFY PASS: {len(receipt['mechanisms'])} mechanisms, {receipt['evidence']['screenshots']} screenshots")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())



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
from itertools import combinations
from io import BytesIO
import re

from PIL import Image, ImageChops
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


def read_spec(demo_dir: Path):
    spec_path = demo_dir / "process-spec.json"
    if not spec_path.is_file():
        fail(f"missing process contract: {spec_path}")
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    if spec.get("topology") not in {"single-system", "multi-mechanism"}:
        fail("process contract must declare topology as single-system or multi-mechanism")
    if not spec.get("mechanisms"):
        fail("process contract must declare at least one mechanism")
    used = set()
    for mechanism in spec["mechanisms"]:
        name = mechanism["id"]
        if name in used or not re.fullmatch(r"[a-zA-Z0-9_-]+", name):
            fail(f"invalid or duplicate mechanism id {name}")
        used.add(name)
        phases = mechanism["phases"]
        if [phase["id"] for phase in phases] != ["cause", "action", "outcome"]:
            fail(f"{name} needs cause, action and outcome checkpoints")
        if not 0 <= phases[0]["t"] < phases[1]["t"] < phases[2]["t"] <= 1:
            fail(f"{name} checkpoints must increase within [0,1]")
        if not all(phase.get(key) for phase in phases for key in ("cause","intermediate_action","observable_outcome")):
            fail(f"{name} phase descriptions missing")
        if not mechanism["actors"] or not mechanism["invariants"] or not mechanism["parameterTests"]:
            fail(f"{name} must declare actors, invariants and parameter behavior")
    return spec


def json_probe(page):
    probe = page.evaluate("window.__dimensifyProbe && window.__dimensifyProbe()")
    if not probe:
        fail("missing window.__dimensifyProbe()")
    for key in ("activeMechanism", "time", "phase", "actors", "metrics", "ghostActive", "transitioning"):
        if key not in probe:
            fail(f"probe missing {key}")
    return probe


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
    if isinstance(a, bool) or isinstance(b, bool):
        return float(a != b)
    return abs(float(a) - float(b))


def seek(page, mechanism, normalized):
    start, end = mechanism.get("timeRange", [0, 1])
    page.evaluate("value => window.__dimensify.setTime(value)", start + (end-start)*normalized)
    page.wait_for_function("t => Math.abs(window.__dimensifyProbe().time-t)<1e-5 && !window.__dimensifyProbe().transitioning", arg=normalized, timeout=4000)
    current = json_probe(page)
    if current["activeMechanism"] != mechanism["id"]:
        fail(f"wrong mechanism when seeking {mechanism['id']}")
    return current


def canvas_capture(page):
    return page.locator(".cb-viewport canvas").screenshot(style=".cb-viewport > :not(canvas){visibility:hidden!important}")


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


def phase_samples(page, mechanism, out_dir, mode):
    samples, images = {}, []
    for phase in mechanism["phases"]:
        current = seek(page, mechanism, phase["t"])
        if current["phase"] != phase["id"]:
            fail(f"phase mismatch at {phase['id']}")
        basename = f"{mechanism['id']}--{phase['id']}--{mode}"
        page.screenshot(path=out_dir / (basename + ".png"))
        if mode == "desktop":
            image = canvas_capture(page)
            (out_dir / (basename + "--canvas.png")).write_bytes(image)
            images.append(image)
        samples[phase["id"]] = current
    return samples, images


def check_invariant(invariant, samples):
    kind = invariant.get("type")
    if kind == "actor-motion":
        actor_name = invariant["actor"]
        before_name, after_name = invariant.get("between", ["cause", "observable_outcome"])
        before = samples[before_name]["actors"].get(actor_name)
        after = samples[after_name]["actors"].get(actor_name)
        if before is None or after is None:
            fail(f"causal invariant actor-motion missing actor {actor_name}")
        deltas = [numeric_delta(actor_field(before, field), actor_field(after, field)) for field in invariant.get("fields", ["pos"])]
        if max(deltas, default=0) < float(invariant.get("minDelta", 0.05)):
            fail(f"causal invariant actor-motion failed for {actor_name}: deltas={deltas}")
    elif kind == "number":
        actual = actor_field(samples[invariant["phase"]],invariant["path"])
        if not math.isclose(actual,invariant["expected"],abs_tol=invariant["tolerance"]):
            fail(f"causal invariant {invariant['path']} expected {invariant['expected']}, observed {actual}")
    elif kind == "actor-state":
        phase = samples[invariant["phase"]]
        value = actor_field(phase["actors"][invariant["actor"]], invariant["field"])
        if invariant.get("equals") is not None and value != invariant["equals"]:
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


def check_baseline(page):
    errors = page.evaluate("({errors: window.__pageErrors || [], width: document.documentElement.scrollWidth, viewport: innerWidth})")
    if errors["errors"]:
        fail(f"console/page errors: {errors['errors']}")
    if errors["width"] > errors["viewport"] + 1:
        fail(f"horizontal overflow at {errors['viewport']}px: {errors['width']}px")
    if page.locator(".katex .katex-mathml math").count() == 0:
        fail("KaTeX was not rendered")
    palette = page.evaluate("getComputedStyle(document.querySelector('.cb')).getPropertyValue('--stripe').trim()")
    if palette.lower() != "#e05a47":
        fail("Coral-Hatched print palette is not present")


def check_dark_mode(page):
    page.evaluate("window.__dimensify && window.__dimensify.setTheme(true)")
    page.wait_for_timeout(120)
    if page.locator(".cb[data-theme='dark']").count() != 1:
        fail("dark mode did not activate")
    background = page.evaluate("getComputedStyle(document.querySelector('.cb')).backgroundColor")
    if background in {"rgb(250, 247, 240)", "rgb(255, 252, 245)"}:
        fail("dark mode kept the light print background")
    page.evaluate("window.__dimensify && window.__dimensify.setTheme(false)")


def check_rewind(page, mechanism):
    earlier = mechanism["phases"][1]["t"]
    first = seek(page, mechanism, earlier)
    seek(page, mechanism, mechanism["phases"][-1]["t"])
    second = seek(page, mechanism, earlier)
    for name, actor in first["actors"].items():
        for field in ("pos","scale","rotY","value","progress","visible"):
            if numeric_delta(actor[field],second["actors"][name][field]) > 1e-5:
                fail(f"rewind mismatch in {name}.{field}")
    for key,value in first["metrics"].items():
        if numeric_delta(value,second["metrics"][key]) > 1e-5:
            fail(f"rewind mismatch in metric {key}")


def check_parameters(page, mechanism):
    results = []
    for test in mechanism["parameterTests"]:
        control = page.locator(test["control"])
        previous = control.input_value()
        before = seek(page,mechanism,mechanism["phases"][-1]["t"])
        image = canvas_capture(page)
        page.evaluate("""() => {
            window.probeFrames=[]; window.recordFrames=true;
            function sample(){if(window.recordFrames){window.probeFrames.push(window.__dimensifyProbe());requestAnimationFrame(sample)}}
            requestAnimationFrame(sample);
        }""")
        if control.evaluate("e => e.tagName==='SELECT'"):
            control.select_option(str(test["targetValue"]))
        else:
            control.fill(str(test["targetValue"]))
        metric = test["expectedMetric"]
        page.wait_for_function("""([metric,target,tol])=>{const p=window.__dimensifyProbe();return !p.transitioning && Math.abs(p.metrics[metric]-target)<=tol}""",
                               arg=[metric,test["expected"],test["tolerance"]],timeout=4000)
        after = json_probe(page)
        frames = page.evaluate("() => {window.recordFrames=false;return window.probeFrames}")
        diff = visual_diff(image,canvas_capture(page))
        if numeric_delta(before["metrics"][metric],after["metrics"][metric]) < test["minChange"] or diff < .0005:
            fail(f"parameter {test['control']} produced insufficient metric or canvas change")
        intermediate = []
        if test.get("animated"):
            rule = test["intermediate"]
            path = rule["path"]
            start, finish = (actor_field(probe,path) for probe in (before,after))
            if abs(finish-start)<1e-6:
                fail(f"no parameter displacement on {path}")
            intermediate = [(actor_field(frame,path)-start)/(finish-start) for frame in frames if frame["transitioning"]]
            intermediate = [f for f in intermediate if rule['minFraction']<f<rule['maxFraction']]
            if not intermediate:
                fail(f"parameter snapped to its endpoint on {path}")
        results.append(dict(control=test['control'],initial=before['metrics'][metric],final=after['metrics'][metric],
                            canvasChanged=diff,intermediateFractions=intermediate))
        if control.evaluate("e => e.tagName==='SELECT'"):
            control.select_option(previous)
        else:
            control.fill(previous)
        page.wait_for_function("""([key,value])=>Math.abs(window.__dimensifyProbe().metrics[key]-value)<1e-6 && !window.__dimensifyProbe().transitioning""",
                               arg=[metric,before['metrics'][metric]])
    return results


def trajectories(mechanism, samples):
    paths = []
    for name in mechanism["actors"]:
        states = [sample['actors'][name] for sample in samples.values()]
        vectors = [actor['pos']+actor['scale']+[actor['rotY']] for actor in states]
        if not any(state['visible'] for state in states) or all(distance(vectors[0],v)<.01 for v in vectors[1:]):
            fail(f"causal invariant actor-motion failed for {name}: no visible transform change")
        paths.append(tuple(round(value-base,4) for v in vectors[1:] for value,base in zip(v,vectors[0])))
    return sorted(set(paths))


def verify_demo(demo_dir: Path, output_dir: Path):
    spec = read_spec(demo_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    receipt = {"demo": str(demo_dir), "topology": spec["topology"], "mechanisms": [], "checks": {}}
    kit = (demo_dir / "../../../kit").resolve()
    serve_root = kit.parent if kit.is_dir() else demo_dir
    entry = demo_dir.relative_to(serve_root)/"index.html"
    with LocalServer(serve_root, entry) as server, sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width":1440,"height":900},color_scheme="light")
        errors = []
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.on("console",lambda event: errors.append(event.text) if event.type=="error" else None)
        page.goto(server.url, wait_until="networkidle")
        page.wait_for_function("window.__dimensify?.ready && window.__dimensifyProbe")
        check_baseline(page)
        check_dark_mode(page)
        paths = {}
        for mechanism in spec["mechanisms"]:
            section = page.locator(mechanism["section"])
            control = section.locator(mechanism["controlSelector"])
            control.click()
            page.wait_for_function("id=>window.__dimensifyProbe().activeMechanism===id",arg=mechanism['id'])
            samples, images = phase_samples(page, mechanism, output_dir, "desktop")
            for invariant in mechanism["invariants"]:
                check_invariant(invariant,samples)
            paths[mechanism['id']] = trajectories(mechanism,samples)
            diffs = [visual_diff(left,right) for left,right in zip(images,images[1:])]
            if min(diffs)<.006:
                fail(f"causal canvas gate failed for {mechanism['id']}: adjacent changed fractions {diffs}")
            palette = print_palette(images[1])
            if min(palette.values()) < 20:
                fail(f"rendered canvas missing print colors: {palette}")
            check_rewind(page,mechanism)
            params = check_parameters(page,mechanism)
            page.set_viewport_size({"width":390,"height":844})
            check_baseline(page)
            phase_samples(page,mechanism,output_dir,"mobile")
            page.set_viewport_size({"width":1440,"height":900})
            page.evaluate("window.__dimensify.setTheme(true)")
            phase_samples(page,mechanism,output_dir,"dark")
            page.evaluate("window.__dimensify.setTheme(false)")
            receipt['mechanisms'].append(dict(id=mechanism['id'],phaseProbes=samples,adjacentCanvasChanges=diffs,
                                              palettePixels=palette,parameterTests=params,rewindTolerance=1e-5,status='pass'))
        if spec['topology']=='multi-mechanism':
            for left,right in combinations(paths,2):
                if paths[left]==paths[right]:
                    fail(f"identical actor trajectories in {left} and {right}")
        if errors:
            fail(f"browser errors: {errors}")
        receipt['checks'] = dict(consolePageErrors=errors,desktop='pass',mobile='pass',darkMode='pass',causalActors='pass',antiLaziness='pass')
        browser.close()
    screenshots = [output_dir / f"{mech['id']}--{phase['id']}--{mode}.png"
                   for mech in spec['mechanisms'] for phase in mech['phases']
                   for mode in ('desktop','desktop--canvas','mobile','dark')]
    thumbs = []
    for screenshot in screenshots:
        image = Image.open(screenshot).convert("RGB")
        image.thumbnail((360, 220))
        canvas = Image.new("RGB", (360, 250), "#f4eee4")
        canvas.paste(image, ((360 - image.width) // 2, 5))
        thumbs.append((screenshot.name, canvas))
    columns = 4
    rows = math.ceil(len(thumbs) / columns)
    contact_sheet = Image.new("RGB", (columns * 360, rows * 250), "#f4eee4")
    from PIL import ImageDraw
    draw = ImageDraw.Draw(contact_sheet)
    for index, (name, image) in enumerate(thumbs):
        x = (index % columns) * 360
        y = (index // columns) * 250
        contact_sheet.paste(image, (x, y))
        draw.text((x + 8, y + 228), name[:48], fill="#2b2722")
    contact_sheet.save(output_dir / "contact_sheet.png")
    receipt["evidence"] = {"screenshots": len(screenshots), "contactSheet": str(output_dir / "contact_sheet.png")}
    receipt["status"] = "pass"
    (output_dir / "receipt.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2), encoding="utf-8")
    return receipt


def selftest():
    candidate = Path(__file__).resolve().parents[1]
    with tempfile.TemporaryDirectory(prefix="lazy-fixture-", dir=candidate) as temp:
        root = Path(temp)
        phases = [{"id":name,"t":time,"cause":"apply load","intermediate_action":"lift panel","observable_outcome":"raised panel"}
                  for name,time in [("cause",0),("action",.5),("outcome",1)]]
        mechanism = dict(id="lift",section="#reading",controlSelector="button",actors=["panel","marker"],phases=phases,
                         invariants=[dict(type="actor-motion",actor="panel",fields=["pos"],minDelta=.3,between=["cause","outcome"])],
                         parameterTests=[dict(control="#load",targetValue=2,expectedMetric="load",expected=2,minChange=.5,tolerance=.01,animated=False)])
        (root/"process-spec.json").write_text(json.dumps(dict(topology="single-system",mechanisms=[mechanism])),encoding="utf8")
        (root/"index.html").write_text("""<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
<link rel="stylesheet" href="../../../kit/coral-book-4d.css"><link rel="stylesheet" href="../../../kit/katex/katex.min.css">
<script type="importmap">{"imports":{"three":"../../../kit/vendor/three/three.module.js"}}</script>
<main class="cb"><section id="reading"><button>Lift</button><input id="load" value="1"><span id="math"></span></section>
<div class="cb-viewport" style="height:320px"></div></main><script type="module">
import * as THREE from 'three'; import katex from '../../../kit/katex/katex.mjs';
import {createCoralStage} from '../../../kit/coral-book-4d.js'; katex.render('h',document.querySelector('#math'));
const stage=createCoralStage(document.querySelector('.cb-viewport')); const box=new THREE.BoxGeometry();
const panel=stage.solid(stage.scene,box,stage.material('paper'));panel.scale.set(5,.3,3);
const marker=stage.solid(stage.scene,box,stage.material('accent'));marker.scale.setScalar(.08);marker.position.y=.24;
let time=0;function setTime(t){time=t;marker.position.x=t*4-2;stage.render()};setTime(0);
window.__dimensify={ready:true,setTime,setTheme(dark){document.querySelector('.cb').dataset.theme=dark?'dark':'light';stage.theme(dark);stage.render()}};
window.__dimensifyProbe=()=>({activeMechanism:'lift',time,phase:time===1?'outcome':time===.5?'action':'cause',
actors:Object.fromEntries(Object.entries({panel,marker}).map(([name,obj])=>[name,{visible:obj.visible,pos:obj.position.toArray(),scale:obj.scale.toArray(),rotY:0,progress:0,value:0}])),
metrics:{load:1},ghostActive:false,transitioning:false});</script>""",encoding="utf8")
        try:
            verify_demo(root,root/"evidence")
        except GateError as error:
            if "causal invariant actor-motion failed for panel" not in str(error):
                raise
            print(f"SELFTEST PASS: moving marker with static panel rejected: {error}")
            return 0
        raise GateError("lazy stub passed")


def main():
    parser = argparse.ArgumentParser(description="Verify a domain-agnostic Dimensify process contract")
    parser.add_argument("demo_dir", nargs="?")
    parser.add_argument("--output-dir", default=None)
    parser.add_argument("--selftest", action="store_true")
    args = parser.parse_args()
    if args.selftest:
        return selftest()
    if not args.demo_dir:
        parser.error("demo_dir is required unless --selftest is used")
    demo_dir = Path(args.demo_dir).resolve()
    output_dir = Path(args.output_dir or demo_dir / "evidence").resolve()
    try:
        receipt = verify_demo(demo_dir, output_dir)
    except (GateError, PlaywrightError) as error:
        output_dir.mkdir(parents=True, exist_ok=True)
        (output_dir / "receipt.json").write_text(json.dumps({"status":"fail","reason":str(error)},indent=2),encoding="utf8")
        print(f"VERIFY FAIL: {error}", file=sys.stderr)
        return 1
    print(f"VERIFY PASS: {len(receipt['mechanisms'])} mechanisms, {receipt['evidence']['screenshots']} screenshots; {output_dir / 'receipt.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

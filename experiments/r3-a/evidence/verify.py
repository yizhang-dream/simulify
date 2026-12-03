import hashlib
import json
import math
import threading
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps
from playwright.sync_api import sync_playwright


EVIDENCE = Path(__file__).resolve().parent
ROOT = EVIDENCE.parents[2]
BEATS = ["step-series", "step-single-exp", "step-poisson-bridge", "step-erlang-sum",
         "step-t20-denom", "step-posterior", "step-t40-num", "step-cross-check", "step-param-sweep"]
EXPECTED = [
    {"conduit": 2},
    {"conduit": 1, "plotDeck": 2, "zero": 2},
    {"conduit": 1, "plotDeck": 1, "zero": 1, "counters": 2},
    {"plotDeck": 2, "zero": 2, "one": 2, "two": 2},
    {"plotDeck": 2, "zero": 1, "one": 1, "two": 1, "cut20": 2},
    {"posteriorDeck": 2, "posteriorSlabs": 2},
    {"plotDeck": 2, "zero": 1, "one": 1, "two": 1, "cut20": 2, "cut40": 2},
    {"residualDeck": 2, "residualSlabs": 2, "comparison": 2},
    {"residualDeck": 2, "residualSlabs": 2, "comparison": 2},
]
CAPTURE = [1, 3, 4, 6, 8, 9]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


@contextmanager
def serve():
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(ROOT))) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/experiments/r3-a/product/"
        finally:
            server.shutdown()
            thread.join()


def new_page(browser, url, errors, width, height, **options):
    page = browser.new_page(viewport={"width": width, "height": height}, **options)
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda response: errors.append(f"HTTP {response.status} {response.url}") if response.status >= 400 else None)
    page.goto(url, wait_until="networkidle")
    page.wait_for_function("window.__dimensify?.ready && document.fonts.status === 'loaded'")
    assert page.locator("article .katex").count() >= 30
    assert page.locator(".katex-error").count() == 0
    assert not page.locator("[data-display]").evaluate_all("nodes => nodes.filter(node => "
        "node.scrollWidth > node.clientWidth + 1).map(node => node.dataset.tex)")
    return page


def inspect_step(page, index, *, choose=True):
    beat = BEATS[index]
    if choose:
        page.locator(f'.d4-beats [data-beat="{beat}"]').click()
    page.wait_for_function("beat => { const p = __dimensifyProbe(); return p.activeBeat === beat && "
                           "p.metrics.buildFraction === 1 && !p.sceneTransitioning; }", arg=beat)
    probe = page.evaluate("__dimensifyProbe()")
    states = probe["metrics"]["layerStates"]
    assert {key: value for key, value in states.items() if value} == EXPECTED[index], (beat, states)
    for name, state in states.items():
        actor = probe["actors"][name]
        assert actor["visible"] is bool(state), (beat, name, actor)
        if state == 0:
            assert actor["value"] == 0, (beat, name, actor)
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth"), beat
    assert page.locator(".d4-formula .katex").count() == 1, beat
    notes = page.locator(".d4-viewport .cb-note").evaluate_all("""notes => notes
      .filter(note => Number(getComputedStyle(note).opacity) > .01)
      .map(note => note.getBoundingClientRect().toJSON())""")
    assert 1 <= len(notes) <= 3, (beat, notes)
    for index, first in enumerate(notes):
        for second in notes[index + 1:]:
            assert first["right"] <= second["left"] or second["right"] <= first["left"] or \
                first["bottom"] <= second["top"] or second["bottom"] <= first["top"], (beat, notes)
    return len(notes)


def check_long_chain(page):
    assert page.evaluate("""async () => {
      const { createProgressiveStage, limitNotes } = await import('../kit/progressive-kit.js');
      const { createCoralMaterial } = await import('../../../kit/coral-book-4d.js');
      const { Group } = await import('three');
      const scene = new Group();
      const names = Array.from({ length: 15 }, (_, index) => `layer-${index}`);
      const layers = Object.fromEntries(names.map(name => [name, new Group()]));
      const steps = names.map(id => ({ id, add: [id] }));
      const stage = { scene, material: createCoralMaterial, markDirty() {} };
      const build = createProgressiveStage(stage, { steps, durationMs: 500 }, layers);
      if (!Object.values(layers).every(layer => !layer.visible && layer.scale.length() === 0)) return false;
      build.update(names[0], { now: 0 });
      build.update(names[1], { now: 40 });
      const midway = build.update(names[1], { now: 290 });
      if (midway.fraction !== .5 || layers[names[1]].scale.y !== .5) return false;
      const end = build.update(names[14], { immediate: true, now: 540 });
      if (end.layers[names[14]] !== 2 || end.layers[names[0]] !== 1 || !layers[names[14]].visible) return false;
      build.update(names[0], { immediate: true, now: 580 });
      if (layers[names[14]].visible || layers[names[14]].scale.length()) return false;
      const notes = names.map((text, priority) => ({ text, priority, pos: [0, 0, 0] }));
      return limitNotes(notes, 7).map(note => note.text).join(',') === names.slice(-3).reverse().join(',');
    }""")


def shoot(page, filename, beat=None):
    if beat:
        page.mouse.move(1, 1)
        page.locator(f'article [data-beat="{beat}"]').evaluate("node => node.scrollIntoView({ block: 'start' })")
    page.screenshot(path=str(EVIDENCE / filename), animations="disabled")


def check_slider(page, reduced=False):
    slider = page.locator("#extra")
    slider.focus()
    assert slider.input_value() == "20"
    page.evaluate("""() => {
      window.sliderFrames = [];
      function sample() {
        const { metrics, actors } = __dimensifyProbe();
        sliderFrames.push([metrics.extraMinutes, metrics.total, actors.reference.scale[1]]);
        if (sliderFrames.length < 110) requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }""")
    slider.press("End")
    page.wait_for_function("__dimensifyProbe().metrics.extraMinutes === 45 && !__dimensifyProbe().transitioning")
    frames = page.evaluate("sliderFrames")
    in_flight = [frame for frame in frames if frame[0] is not None and 20 < frame[0] < 45]
    if reduced:
        assert not in_flight, in_flight
    else:
        assert len({round(frame[0], 3) for frame in in_flight}) >= 3, in_flight
        assert all(a[0] <= b[0] and a[1] >= b[1] and a[2] >= b[2] for a, b in zip(in_flight, in_flight[1:]))
    slider.press("Home")
    page.wait_for_function("__dimensifyProbe().metrics.extraMinutes === 0 && !__dimensifyProbe().transitioning")
    assert math.isclose(page.evaluate("__dimensifyProbe().metrics.total"), 1, abs_tol=1e-12)
    set_extra(page, 20)
    assert math.isclose(page.evaluate("__dimensifyProbe().metrics.total"), 13 / 5 * math.exp(-2), abs_tol=1e-12)
    assert page.locator('[data-param-output="extra"]').text_content() == "20 分钟"
    return len(in_flight)


def set_extra(page, value):
    page.locator("#extra").evaluate("(node, value) => { node.value = value; "
                                   "node.dispatchEvent(new Event('input', { bubbles: true })); }", value)
    page.wait_for_function("value => __dimensifyProbe().metrics.extraMinutes === value && !__dimensifyProbe().transitioning", arg=value)


def tile():
    names = [f"step{index}.png" for index in CAPTURE] + ["desktop_1440.png", "mobile_390.png", "dark_1280.png"]
    width, height, gap, caption = 575, 362, 14, 26
    sheet = Image.new("RGB", (width * 3 + gap * 4, (height + caption) * 3 + gap * 4), "#e8ddce")
    draw = ImageDraw.Draw(sheet)
    for index, name in enumerate(names):
        x = gap + index % 3 * (width + gap)
        y = gap + index // 3 * (height + caption + gap)
        with Image.open(EVIDENCE / name) as source:
            panel = ImageOps.pad(source.convert("RGB"), (width, height), color="#d8c9b7")
            sheet.paste(panel, (x, y + caption))
        draw.text((x + 4, y + 4), name, fill="#31231c", font_size=16)
    sheet.save(EVIDENCE / "contact_sheet.png")


def main():
    errors = []
    with serve() as url, sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, args=["--enable-unsafe-swiftshader"])
        desktop = new_page(browser, url, errors, 1440, 900)
        check_long_chain(desktop)
        shoot(desktop, "desktop_1440.png")
        desktop_notes, distinct = [], set()
        for index, beat in enumerate(BEATS):
            desktop_notes.append(inspect_step(desktop, index, choose=index != 0))
            canvas = desktop.locator(".d4-viewport canvas").screenshot()
            distinct.add(hashlib.sha256(canvas).hexdigest())
            if index + 1 in CAPTURE and index != 8:
                shoot(desktop, f"step{index + 1}.png", beat if index else None)
        assert len(distinct) >= 8, len(distinct)
        intermediate_frames = check_slider(desktop)
        set_extra(desktop, 32)
        shoot(desktop, "step9.png", BEATS[8])
        inspect_step(desktop, 0)
        inspect_step(desktop, 6)
        desktop.close()

        mobile = new_page(browser, url, errors, 390, 844, is_mobile=True, has_touch=True)
        shoot(mobile, "mobile_390.png")
        mobile_notes = [inspect_step(mobile, index, choose=index != 0) for index in range(9)]
        mobile.close()

        dark = new_page(browser, url, errors, 1280, 800, color_scheme="dark", reduced_motion="reduce")
        assert dark.locator("main").get_attribute("data-theme") == "dark"
        assert dark.locator("main").evaluate("node => getComputedStyle(node).colorScheme") == "dark"
        inspect_step(dark, 3)
        shoot(dark, "dark_1280.png", BEATS[3])
        theme_button = dark.get_by_role("button", name="深色")
        theme_button.click()
        assert dark.locator("main").get_attribute("data-theme") == "light"
        theme_button.click()
        assert dark.locator("main").get_attribute("data-theme") == "dark"
        inspect_step(dark, 8)
        check_slider(dark, reduced=True)
        browser.close()
    assert not errors, errors
    tile()
    print(json.dumps({"desktop_notes": desktop_notes, "mobile_notes": mobile_notes, "dark_toggle": "pass",
                      "katex": "pass", "horizontal_overflow": 0, "errors": errors,
                      "distinct_canvas_frames": len(distinct), "slider_intermediate_frames": intermediate_frames,
                      "slider_endpoints_and_reduced_motion": "pass", "layers_in_synthetic_chain": 15,
                      "contact_sheet": str(EVIDENCE / "contact_sheet.png")}, indent=2))


if __name__ == "__main__":
    main()

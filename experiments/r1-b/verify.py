import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps
from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parent
EVIDENCE = ROOT / "evidence"
BEATS = ["q1-race", "q1-cut", "q1-tail", "q3-stages", "q3-posterior", "q3-compare"]
FILES = [f"beat{number}_{beat.replace('-', '_')}.png" for number, beat in enumerate(BEATS, 1)]
FILES += ["desktop_1440.png", "mobile_390.png", "dark_1280.png"]


def state(page):
    return page.evaluate("window.beatBook.inspect()")


def viewport_check(page, width):
    widths = page.evaluate("""() => {
        const reader = document.querySelector('.bd-reader');
        return [document.documentElement.scrollWidth, innerWidth, reader.scrollWidth, reader.clientWidth];
    }""")
    assert widths[0] == widths[1] == width and widths[2] == widths[3], widths
    assert page.locator(".katex").count() >= 40
    assert page.locator(".katex-error").count() == 0
    assert page.locator("canvas").count() == 1


def open_book(browser, address, errors, width, height, *, mobile=False):
    context = browser.new_context(viewport={"width": width, "height": height}, color_scheme="light",
                                  is_mobile=mobile, has_touch=mobile)
    page = context.new_page()
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda error: errors.append(str(error)))
    context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(address)
                  else (errors.append(f"Unexpected network request: {route.request.url}"), route.abort()))
    page.goto(f"{address}/experiments/r1-b/product/", wait_until="domcontentloaded")
    page.wait_for_function("window.beatBook?.inspect().scene")
    page.evaluate("document.fonts.ready")
    viewport_check(page, width)
    return page


def show_beat(page, beat):
    page.evaluate("beat => window.beatBook.activate(beat, {reveal: true, replay: false})", beat)
    page.wait_for_function("!window.beatBook.inspect().cameraMoving")
    page.wait_for_function("window.beatBook.inspect().scene !== undefined")
    expect(page.locator(f"#formula-{beat}")).to_have_attribute("aria-current", "step")


def drag_and_check(page, name):
    control = page.locator(f"[data-bd-param={name}]")
    expect(control).to_be_visible()
    bounds = control.bounding_box()
    start = state(page)
    x, y = bounds["x"], bounds["y"] + bounds["height"] / 2
    page.mouse.move(x + bounds["width"] * .40, y)
    page.mouse.down()
    page.mouse.move(x + bounds["width"] * .71, y, steps=3)
    page.mouse.move(x + bounds["width"] * .83, y, steps=3)
    page.mouse.up()
    interim = page.wait_for_function("""name => {
        const current = window.beatBook.inspect();
        if (!current.transition || current.transition.progress < .10) return false;
        const value = current.state[name];
        const ghost = current.previous[name];
        const target = current.target[name];
        return current.scene.oldVisible && value > ghost && value < target ? current : false;
    }""", arg=name, timeout=2400).json_value()
    page.wait_for_function("!window.beatBook.inspect().transition")
    end = state(page)
    assert start["state"][name] == interim["previous"][name] == end["previous"][name]
    assert start["scene"]["markerX"] < interim["scene"]["markerX"] < end["scene"]["markerX"]
    assert end["target"][name] == end["state"][name]
    assert start["time"] == interim["time"] == end["time"]
    assert abs(end["scene"]["oldBoundary"] - start["scene"]["boundary"]) < 1e-6
    assert end["scene"]["value"] < start["scene"]["value"]
    expect(page.locator(".bd-ghost-status")).to_be_visible()
    print(f"drag {name}: {start['state'][name]} → {interim['state'][name]:.3f} → {end['state'][name]}, fixed Ghost")


def make_contact_sheet():
    cell_w, cell_h = 400, 278
    sheet = Image.new("RGB", (cell_w * 3, cell_h * 3), "#ede6da")
    labels = ["01 Device race", "02 Memoryless alignment", "03 Device right tail", "04 Erlang layers",
              "05 Stage posterior", "06 Erlang vs. one stage", "Desktop 1440 x 900", "Mobile 390 x 844",
              "Dark 1280 x 900"]
    draw = ImageDraw.Draw(sheet)
    for index, (name, label) in enumerate(zip(FILES, labels, strict=True)):
        x = index % 3 * cell_w
        y = index // 3 * cell_h
        with Image.open(EVIDENCE / name) as image:
            thumb = ImageOps.contain(image.convert("RGB"), (cell_w - 14, cell_h - 29), Image.Resampling.LANCZOS)
        sheet.paste(thumb, (x + (cell_w - thumb.width) // 2, y + 23))
        draw.text((x + 8, y + 6), label, fill="#25221e")
    sheet.save(EVIDENCE / "contact_sheet.png")


def verify_toggle(page):
    page.evaluate("""async () => {
        const {mountBeatDirector} = await import('../kit/beat-director.js');
        const {BoxGeometry} = await import('three');
        window.beatBook.dispose();
        const root = document.querySelector('#book');
        root.querySelector('.bd-beats').replaceChildren();
        root.querySelector('.bd-reader').replaceChildren();
        root.querySelector('.bd-parameters').innerHTML = '<label class="bd-param">Gate <input type="checkbox" data-bd-param="open"></label>';
        window.beatBook = mountBeatDirector(root, {
            beats: [{id: 'gate', section: 'Gate', label: 'Gate lift', duration: 1,
                direct(u, state, previous, frame) {
                    return {amount: frame.weight('open', true), before: previous?.open};
                }}],
            params: [{key: 'open', value: false}],
            transitionMs: 900,
            createScene(stage) {
                const geometry = new BoxGeometry(.5, .4, .6);
                const gate = stage.solid(stage.scene, geometry, stage.material('accent'));
                const ghost = stage.solid(stage.scene, geometry, stage.ghostFill, stage.ghostEdge);
                return {draw(payload) {
                    gate.position.y = payload.amount;
                    ghost.visible = payload.before !== undefined;
                    ghost.position.set(0, Number(payload.before), .1);
                    payload.inspect = {lift: gate.position.y, ghostVisible: ghost.visible};
                }};
            },
        });
    }""")
    control = page.locator("[data-bd-param=open]")
    control.check()
    first = page.wait_for_function("""() => {
        const current = window.beatBook.inspect();
        return current.scene?.lift > .12 && current.scene.lift < .70 ? current : false;
    }""").json_value()
    assert first["scene"]["ghostVisible"] and first["previous"]["open"] is False
    control.uncheck()
    reversal = state(page)
    assert reversal["transition"]["to"]["open"] is False
    assert reversal["scene"]["lift"] > .08, reversal
    page.wait_for_function("!window.beatBook.inspect().transition")
    assert state(page)["scene"]["lift"] == 0
    print("domain-independent checkbox lifts geometry continuously and reverses mid-flight with Ghost")


def run(address):
    EVIDENCE.mkdir(exist_ok=True)
    errors = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--enable-unsafe-swiftshader"])
        desktop = open_book(browser, address, errors, 1440, 900)
        desktop.screenshot(path=EVIDENCE / "desktop_1440.png")
        initial = state(desktop)
        desktop.locator("#formula-q1-cut").click()
        expect(desktop.locator("#book")).to_have_attribute("data-active-beat", "q1-cut")
        expect(desktop.locator("#formula-q1-cut")).to_have_attribute("aria-current", "step")
        desktop.wait_for_function("""() => {
            const current = window.beatBook.inspect();
            return current.beat === 'q1-cut' && current.freeze > 0 && current.local === .80;
        }""")
        assert state(desktop)["camera"] != initial["camera"]
        expect(desktop.locator(".cb-note").filter(has_text="对齐：条件尾部 = 原始生存曲线")).to_have_css("opacity", "1")
        desktop.locator("#formula-q1-tail").hover()
        expect(desktop.locator("#book")).to_have_attribute("data-active-beat", "q1-tail")
        print("formula click and hover update stage and camera; critical freeze projected")

        timeline = desktop.locator(".bd-timeline")
        timeline.fill("10.457")
        assert abs(state(desktop)["time"] - 10.457) < 1e-7
        assert state(desktop)["beat"] == "q3-stages"
        desktop.locator(".bd-reverse").click()
        desktop.wait_for_function("window.beatBook.inspect().time < 10.37")
        desktop.locator(".bd-play").click()
        stopped = state(desktop)["time"]
        desktop.wait_for_timeout(130)
        assert state(desktop)["time"] == stopped
        print("fractional timeline seek, reverse playback, pause passed")

        for beat, filename in zip(BEATS, FILES[:6], strict=True):
            show_beat(desktop, beat)
            desktop.mouse.move(8, 8)
            desktop.screenshot(path=EVIDENCE / filename)
        drag_and_check(desktop, "extraMinutes")
        show_beat(desktop, "q1-tail")
        drag_and_check(desktop, "extraHours")

        mobile = open_book(browser, address, errors, 390, 844, mobile=True)
        mobile.screenshot(path=EVIDENCE / "mobile_390.png")
        mobile.locator(".bd-beats [data-beat=q3-posterior]").tap()
        expect(mobile.locator("#book")).to_have_attribute("data-active-beat", "q3-posterior")
        viewport_check(mobile, 390)
        dark = open_book(browser, address, errors, 1280, 900)
        dark.locator(".bd-theme").click()
        expect(dark.locator("#book")).to_have_attribute("data-theme", "dark")
        assert dark.evaluate("getComputedStyle(document.querySelector('#book')).colorScheme") == "dark"
        show_beat(dark, "q3-compare")
        dark.screenshot(path=EVIDENCE / "dark_1280.png")
        verify_toggle(dark)
        browser.close()

    assert not errors, errors
    make_contact_sheet()
    print("PASS: local assets only, zero console/page errors, KaTeX, no horizontal overflow, mobile tap, dark theme")
    print(EVIDENCE / "contact_sheet.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--address", default="http://127.0.0.1:8842")
    run(parser.parse_args().address.rstrip("/"))

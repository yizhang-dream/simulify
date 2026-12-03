# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright>=1.45", "pillow>=10.1"]
# ///
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import expect, sync_playwright


class QuietHTTP(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


experiment = Path(__file__).resolve().parent
evidence = experiment / "evidence"
evidence.mkdir(exist_ok=True)


def frame(page, value):
    page.get_by_role("slider", name="场景进度").fill(str(value))
    expect(page.locator(".sd-time")).to_have_text(f"t = {value:.2f}")


def open_book(browser, base, width, height, scheme="light"):
    page = browser.new_page(viewport={"width": width, "height": height}, color_scheme=scheme)
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("request", lambda request: requests.append(request.url))
    page.on("requestfailed", lambda request: errors.append(f"Failed {request.url}"))
    page.on("response", lambda response: errors.append(f"HTTP {response.status} {response.url}") if not response.ok else None)
    page.goto(f"{base}/experiments/r1-a/product/", wait_until="networkidle")
    page.evaluate("document.fonts.ready")
    expect(page.locator(".sd-stage.is-active canvas")).to_be_visible()
    assert page.locator(".katex").count() >= 25
    assert page.locator(".katex-error").count() == 0
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    assert page.locator(".cb-reader").evaluate("node => node.scrollWidth === node.clientWidth")
    expect(page.locator(".sd-book")).to_have_attribute("data-theme", scheme)
    return page, errors, requests


def finish(page, errors, requests, base):
    assert not errors, errors
    assert all(url.startswith(base + "/") for url in requests), requests
    print(f"PASS {page.viewport_size}, {page.locator('.sd-book').get_attribute('data-theme')}, "
          f"{page.locator('.katex').count()} KaTeX, zero errors, {len(requests)} local requests, no horizontal overflow")
    page.close()


def contact_sheet():
    names = [f"s{scene}_t{time}.png" for scene in [1, 2] for time in [15, 50, 90]]
    names += ["desktop_1440.png", "mobile_390.png", "dark_1280.png"]
    size = (580, 390)
    sheet = Image.new("RGB", (3 * (size[0] + 12) + 12, 3 * (size[1] + 36) + 12), "#26221f")
    pen = ImageDraw.Draw(sheet)
    for index, name in enumerate(names):
        with Image.open(evidence / name) as raw:
            tile = raw.convert("RGB")
        tile.thumbnail(size, Image.Resampling.LANCZOS)
        left = 12 + index % 3 * (size[0] + 12)
        top = 12 + index // 3 * (size[1] + 36)
        pen.text((left, top), name, font=ImageFont.load_default(size=15), fill="#faf6ee")
        sheet.paste(tile, (left + (size[0] - tile.width) // 2, top + 25 + (size[1] - tile.height) // 2))
    sheet.save(evidence / "contact_sheet.png")


def verify(browser, base):
    desktop, errors, requests = open_book(browser, base, 1440, 900)
    stage = desktop.locator("#mechanisms")
    assert stage.get_by_text("0.5353", exact=True).count() == 1
    for number, button_name in [(1, "§10.1 两只元件"), (2, "§10.3 三段维修")]:
        stage.get_by_role("button", name=button_name).click()
        for time in [.15, .50, .90]:
            frame(desktop, time)
            desktop.wait_for_timeout(510)
            stage.screenshot(path=evidence / f"s{number}_t{round(time * 100)}.png")
    assert stage.get_by_text("0.3519", exact=True).count() == 1
    assert stage.get_by_text("0.1353", exact=True).count() == 1
    expect(desktop.locator("#repair table")).to_contain_text("20%")
    assert desktop.locator("#repair table td").all_text_contents().count("40%") == 2
    for scene, value, result in [("repair", "30", "0.1842"), ("race", "24", "0.3679")]:
        desktop.locator(f"#{scene}-delta").fill(value)
        expect(desktop.locator(f"#{scene}-output")).to_contain_text(result)
        expect(stage.get_by_text(result, exact=True)).to_be_visible()
    desktop.locator("#repair-delta").fill("20")
    desktop.locator("#race-delta").fill("15")
    expect(desktop.locator(".sd-time")).to_have_text("t = 0.90")
    ghost = stage.get_by_role("checkbox", name="Ghost 对照")
    canvas = stage.locator(".is-active canvas")
    ghost.check()
    desktop.wait_for_timeout(510)
    on = canvas.screenshot()
    frame(desktop, .15)
    assert canvas.screenshot() != on
    frame(desktop, .90)
    assert canvas.screenshot() == on
    ghost.uncheck()
    assert canvas.screenshot() != on
    ghost.check()
    for direction in ["正视", "俯视"]:
        stage.get_by_role("button", name=direction).click()
        expect(stage.get_by_role("button", name=direction)).to_have_attribute("aria-pressed", "true")
    stage.get_by_role("button", name="复位").click()
    expect(stage.get_by_role("button", name="等轴")).to_have_attribute("aria-pressed", "true")
    stage.get_by_role("combobox", name="播放速度").select_option("2")
    frame(desktop, .15)
    stage.get_by_role("button", name="播放").click()
    expect(stage.get_by_role("button", name="暂停")).to_be_visible()
    desktop.wait_for_function("Number(document.querySelector('.sd-timeline').value) > 0.17")
    stage.get_by_role("button", name="暂停").click()
    frame(desktop, .90)
    desktop.locator(".cb-reader").evaluate("node => node.scrollTop = 0")
    expect(stage.get_by_role("heading")).to_have_text("两只元件，一台设备")
    expect(desktop.locator(".sd-time")).to_have_text("t = 0.90")
    desktop.wait_for_timeout(510)
    desktop.screenshot(path=evidence / "desktop_1440.png")
    theme = desktop.get_by_role("button", name="深色模式")
    theme.click()
    expect(theme).to_have_attribute("aria-pressed", "true")
    theme.click()
    finish(desktop, errors, requests, base)

    medium, errors, requests = open_book(browser, base, 1280, 900, "dark")
    medium.get_by_role("button", name="§10.3 三段维修").click()
    frame(medium, .90)
    medium.wait_for_timeout(510)
    medium.screenshot(path=evidence / "dark_1280.png")
    finish(medium, errors, requests, base)

    mobile, errors, requests = open_book(browser, base, 390, 844)
    frame(mobile, .50)
    mobile.locator(".sd-timeline").evaluate("node => node.blur()")
    mobile.wait_for_timeout(510)
    mobile.screenshot(path=evidence / "mobile_390.png")
    mobile.get_by_role("button", name="§10.3 三段维修").click()
    expect(mobile.locator(".sd-heading")).to_have_text("维修到了哪一段")
    assert mobile.evaluate("document.documentElement.scrollWidth === innerWidth")
    finish(mobile, errors, requests, base)
    contact_sheet()
    print(f"PASS scenes, scrubbing, scroll follow, parameter sliders, cameras, playback speed, Ghost and theme toggles\n{evidence / 'contact_sheet.png'}")


if __name__ == "__main__":
    handler = partial(QuietHTTP, directory=str(experiment.parents[1]))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
        browser = pw.chromium.launch(channel="chrome", headless=True, args=args)
        try:
            verify(browser, f"http://127.0.0.1:{server.server_port}")
        finally:
            browser.close()
            server.shutdown()

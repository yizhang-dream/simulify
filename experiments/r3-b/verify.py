import json
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
from threading import Thread

from PIL import Image, ImageChops, ImageDraw, ImageOps
from playwright.sync_api import sync_playwright


EXPERIMENT = Path(__file__).resolve().parent
REPO = EXPERIMENT.parent.parent
EVIDENCE = EXPERIMENT / 'evidence'
ID_PATTERN = r'^### Step \d+ · `([^`]+)`'
CANVAS = '.d4-viewport canvas'
CAPTURE = {1, 3, 4, 6, 8, 9}
CANVAS_STYLE = '.cb-note, .d4-reset { visibility: hidden !important; }'


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(REPO), **kwargs)

    def log_message(self, *_args):
        pass


def manuscript_check(page, source):
    expected = [
        [str(number), '' if line == '---' else re.sub(r'^(#{1,3} |[>\-] |\d+\. )', '', line)
         .replace('**', '').replace('`', '')]
        for number, line in enumerate(source.splitlines(), 1) if line.strip()
    ]
    actual = page.locator('[data-source-line]').evaluate_all('''nodes => nodes.map(node => {
        const copy = node.cloneNode(true);
        for (const math of [copy, ...copy.querySelectorAll('[data-tex]')]) {
          if (!math.hasAttribute('data-tex')) continue;
          const marks = math.hasAttribute('data-display') ? '$$' : '$';
          math.textContent = marks + math.dataset.tex + marks;
        }
        return [node.dataset.sourceLine, copy.textContent];
    })''')
    assert len(actual) == len(expected)
    for actual_line, expected_line in zip(actual, expected, strict=True):
        assert actual_line == expected_line, (actual_line, expected_line)
    prose = '\n'.join(re.sub(r'\$\$[^$]*\$\$|\$[^$]*\$', '', line) for _, line in actual)
    cjk = len(re.findall(r'[\u3400-\u9fff]', prose))
    assert cjk >= 2000, f'Only {cjk} preservation-checked CJK characters'
    tex_total = page.locator('[data-d4-reader] [data-tex]').count()
    assert tex_total == page.locator('[data-d4-reader] [data-tex] .katex').count()
    assert page.locator('.katex-error').count() == 0
    return {'file_lines': len(source.splitlines()), 'source_lines_matched': len(expected),
            'cjk_characters': cjk, 'reader_katex_elements': tex_total}


def select(page, selector):
    page.locator(selector).click()


def wait_beat(page, key):
    page.wait_for_function('''key => {
      const { activeBeat, sceneTransitioning } = window.__dimensifyProbe();
      return activeBeat === key && !sceneTransitioning;
    }''', arg=key)


def reveal(page, selector, top):
    page.locator(selector).evaluate('''(el, top) => scrollTo({
        top: scrollY + el.getBoundingClientRect().top - top,
        behavior: 'instant',
    })''', top)


def screenshot(page, name):
    page.screenshot(path=EVIDENCE / f'{name}.png', animations='disabled')


def canvas_pixels(page):
    image = page.locator(CANVAS).screenshot(style=CANVAS_STYLE)
    return Image.open(BytesIO(image)).convert('RGB')


def changed_pixels(first, second):
    difference = ImageChops.difference(first, second).convert('L')
    return sum(difference.histogram()[19:])


def page_checks(page, url, width, height, issues, *, scheme='light'):
    page.set_viewport_size({'width': width, 'height': height})
    page.emulate_media(color_scheme=scheme)
    page.on('pageerror', lambda error: issues.append(f'pageerror: {error}'))
    page.on('console', lambda message: issues.append(f'console: {message.text}')
            if message.type == 'error' else None)
    page.on('response', lambda response: issues.append(f'HTTP {response.status}: {response.url}')
            if response.status >= 400 else None)
    page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(url.rsplit('/experiments/', 1)[0])
               else (issues.append(f'External asset: {route.request.url}'), route.abort()))
    page.goto(url, wait_until='networkidle')
    page.wait_for_function('window.__dimensify?.ready')
    page.evaluate('document.fonts.ready')
    assert page.locator('#book').get_attribute('data-theme') == scheme
    assert page.locator('.katex-error').count() == 0
    check_width(page, width)


def check_width(page, width):
    doc_width = page.evaluate('document.documentElement.scrollWidth')
    assert doc_width == width, (width, doc_width)
    overflow = page.locator('.reader-equation .katex-display').evaluate_all('''equations => equations
        .filter(equation => equation.scrollWidth > equation.clientWidth + 1)
        .map(equation => equation.closest('[data-source-line]').dataset.sourceLine)''')
    assert not overflow, (width, overflow)


def verify_beats(page, keys):
    evidence = {}
    last_canvas = None
    for index, key in enumerate(keys, 1):
        reveal(page, f'#{key}', 75)
        wait_beat(page, key)
        heading = f'#{key} button[data-beat="{key}"]'
        select(page, heading)
        wait_beat(page, key)
        assert page.locator(heading).get_attribute('aria-current') == 'step'
        assert page.locator(f'.d4-beats [data-beat="{key}"]').get_attribute('aria-current') == 'step'
        settled = canvas_pixels(page)
        if last_canvas is not None:
            assert changed_pixels(last_canvas, settled) > 900, f'{key} did not change the canvas'
        last_canvas = settled
        page.evaluate('(key) => window.__dimensify.seek(key, .15)', key)
        midpoint_canvas = canvas_pixels(page)
        pixels = changed_pixels(settled, midpoint_canvas)
        assert pixels > 320, f'{key} animation changed {pixels} canvas pixels'
        assert page.evaluate('window.__dimensifyProbe().metrics.noteCount') <= 3
        page.evaluate('(key) => window.__dimensify.seek(key, 1)', key)
        count = page.evaluate('window.__dimensifyProbe().metrics.noteCount')
        visible = page.locator('.cb-note').evaluate_all('notes => notes.filter(note => +note.style.opacity > 0).length')
        assert 0 < visible <= count <= 3, (key, visible, count)
        evidence[key] = {'changed_canvas_pixels': pixels, 'visible_notes': visible, 'notes': count}
        if index in CAPTURE:
            if index == 9:
                reveal(page, '.live-check', 455)
            screenshot(page, f'step{index}')

    select(page, f'.d4-beats [data-beat="{keys[0]}"]')
    wait_beat(page, keys[0])
    select(page, f'.d4-beats [data-beat="{keys[-1]}"]')
    wait_beat(page, keys[-1])
    return evidence


def verify_wait_slider(page):
    slider = page.locator('#wait')
    assert [slider.get_attribute(name) for name in ('min', 'max', 'step')] == ['0', '45', '1']
    assert slider.input_value() == '20'
    assert page.locator('#live-total').inner_text() == '0.3519'
    assert page.locator('[data-contribution]').all_text_contents() == ['0.1353', '0.1624', '0.0541']
    slider.evaluate('''input => {
      const samples = [];
      window.__waitSamples = samples;
      const read = () => {
        const state = window.__dimensifyProbe();
        samples.push([state.metrics.minutes, state.metrics.total, state.transitioning]);
        if (state.transitioning || state.metrics.minutes !== 0) requestAnimationFrame(read);
      };
      input.value = '0';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      requestAnimationFrame(read);
    }''')
    page.wait_for_function('''() => window.__waitSamples.at(-1)?.[0] === 0''')
    samples = page.evaluate('window.__waitSamples')
    intermediate = [minutes for minutes, _, moving in samples if 0 < minutes < 20 and moving]
    assert len(set(intermediate)) >= 3 and intermediate == sorted(intermediate, reverse=True)
    assert page.locator('#live-total').inner_text() == '1.0000'
    assert page.locator('[data-contribution]').all_text_contents() == ['0.2000', '0.4000', '0.4000']
    slider.press('End')
    page.wait_for_function('window.__dimensifyProbe().metrics.minutes === 45')
    maximum = page.locator('#live-total').inner_text()
    assert maximum == '0.0636', maximum
    slider.fill('20')
    page.wait_for_function('window.__dimensifyProbe().metrics.minutes === 20')
    assert page.locator('#live-total').inner_text() == '0.3519'
    return {'intermediate_sample_count': len(set(intermediate)), 'delta_0': '1.0000',
            'delta_20': '0.3519', 'delta_45': maximum}


def assemble_sheet():
    names = [*(f'step{index}' for index in sorted(CAPTURE)), 'desktop_1440', 'mobile_390', 'dark_1280']
    sheet = Image.new('RGB', (1512, 1044), '#ded5c8')
    draw = ImageDraw.Draw(sheet)
    for index, name in enumerate(names):
        x, y = 12 + 500 * (index % 3), 12 + 344 * (index // 3)
        draw.rectangle((x, y, x + 488, y + 330), fill='#ede6dc')
        draw.text((x + 9, y + 7), name, fill='#342b24')
        with Image.open(EVIDENCE / f'{name}.png') as source:
            tile = ImageOps.contain(source.convert('RGB'), (488, 306), Image.Resampling.LANCZOS)
        sheet.paste(tile, (x + (488 - tile.width) // 2, y + 22))
    sheet.save(EVIDENCE / 'contact_sheet.png')


def main():
    EVIDENCE.mkdir(exist_ok=True)
    source = (EXPERIMENT / 'manuscript.md').read_text(encoding='utf-8')
    keys = re.findall(ID_PATTERN, source, re.MULTILINE)
    assert len(keys) == 9
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    url = f'http://127.0.0.1:{server.server_port}/experiments/r3-b/product/index.html'
    issues = []
    result = {}
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True, args=['--enable-unsafe-swiftshader'])
            desktop = browser.new_page()
            page_checks(desktop, url, 1440, 900, issues)
            result['manuscript'] = manuscript_check(desktop, source)
            screenshot(desktop, 'desktop_1440')
            result['beats'] = verify_beats(desktop, keys)
            result['slider'] = verify_wait_slider(desktop)
            check_width(desktop, 1440)
            mobile = browser.new_page(is_mobile=True, has_touch=True)
            page_checks(mobile, url, 390, 844, issues)
            mobile.screenshot(path=EVIDENCE / 'mobile_390.png')
            reveal(mobile, '#step-posterior', 430)
            wait_beat(mobile, 'step-posterior')
            check_width(mobile, 390)
            reveal(mobile, '.live-check', 420)
            wait_beat(mobile, 'step-param-sweep')
            check_width(mobile, 390)
            dark = browser.new_page()
            page_checks(dark, url, 1280, 900, issues, scheme='dark')
            reveal(dark, '#step-cross-check', 76)
            wait_beat(dark, 'step-cross-check')
            dark_canvas = canvas_pixels(dark)
            screenshot(dark, 'dark_1280')
            dark.get_by_role('button', name='深色').click()
            assert dark.locator('#book').get_attribute('data-theme') == 'light'
            assert dark.evaluate('getComputedStyle(document.documentElement).colorScheme') == 'light'
            assert changed_pixels(dark_canvas, canvas_pixels(dark)) > 900
            assert not issues, issues
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)

    assemble_sheet()
    result.update({'console_and_page_errors': 0, 'katex_errors': 0, 'external_requests': 0,
                   'horizontal_overflow_px': {'1440x900': 0, '390x844': 0}, 'dark_mode': 'passed'})
    summary = json.dumps(result, indent=2, ensure_ascii=False)
    (EVIDENCE / 'verification.json').write_text(summary + '\n', encoding='utf-8')
    print(summary)


if __name__ == '__main__':
    main()

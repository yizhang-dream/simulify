#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright>=1.45", "numpy>=1.24", "pillow>=9.0"]
# ///
"""Render and exercise the CoralBook chapter in three browser viewports."""
import argparse
import functools
import http.server
import io
import json
import math
import pathlib
import threading
from urllib.parse import urljoin

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class ThreadingVerifyServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    request_queue_size = 64
    daemon_threads = True


def start_server(root_dir: pathlib.Path):
    handler = functools.partial(QuietHandler, directory=str(root_dir))
    httpd = ThreadingVerifyServer(('127.0.0.1', 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def launch_browser(playwright, channel='auto'):
    channels = ['chrome', None, 'msedge'] if channel == 'auto' else [None if channel == 'chromium' else channel]
    for name in channels:
        try:
            return playwright.chromium.launch(channel=name, headless=True,
                args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        except Exception as exc:
            last_error = exc
    raise RuntimeError(f'Unable to launch Chromium: {last_error}')


def save_contact_sheet(results: list[dict], out_path: pathlib.Path) -> str | None:
    tiles = []
    for result in results:
        for label, file in [('VIEW', result['screenshot']), *result['frames'].items()]:
            if pathlib.Path(file).is_file():
                tiles.append((f"{label.upper()} {result['viewport']}", pathlib.Path(file)))
    if not tiles:
        return None

    cols = 2 if len(tiles) <= 4 else 3
    rows = math.ceil(len(tiles) / cols)
    cell_w, cell_h = 640, 400
    header_h, gap, pad = 30, 14, 16
    sheet_w = pad * 2 + cols * cell_w + (cols - 1) * gap
    sheet_h = pad * 2 + rows * (cell_h + header_h) + (rows - 1) * gap

    sheet = Image.new('RGB', (sheet_w, sheet_h), (20, 22, 26))
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.load_default(size=15)
    except TypeError:
        font = ImageFont.load_default()
    resample = getattr(Image, 'Resampling', Image).LANCZOS

    for idx, (label, img_path) in enumerate(tiles):
        r, c = divmod(idx, cols)
        x0 = pad + c * (cell_w + gap)
        y0 = pad + r * (cell_h + header_h + gap)
        draw.rectangle([x0, y0, x0 + cell_w - 1, y0 + header_h - 1], fill=(32, 37, 46))
        draw.rectangle([x0, y0 + header_h, x0 + cell_w - 1, y0 + header_h + cell_h - 1], fill=(12, 14, 18))
        draw.text((x0 + 10, y0 + 7), label, fill=(235, 240, 248), font=font)
        with Image.open(img_path) as raw:
            im = raw.convert('RGB')
            scale = min(cell_w / max(im.width, 1), cell_h / max(im.height, 1))
            nw = max(1, int(round(im.width * scale)))
            nh = max(1, int(round(im.height * scale)))
            resized = im.resize((nw, nh), resample)
            ox = x0 + (cell_w - nw) // 2
            oy = y0 + header_h + (cell_h - nh) // 2
            sheet.paste(resized, (ox, oy))
        draw.rectangle([x0, y0, x0 + cell_w - 1, y0 + header_h + cell_h - 1], outline=(56, 64, 78), width=1)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path)
    return str(out_path)


def png_mean_abs_diff(png_a: bytes, png_b: bytes) -> float:
    a = np.asarray(Image.open(io.BytesIO(png_a)).convert('RGB'), dtype=np.float32)
    b = np.asarray(Image.open(io.BytesIO(png_b)).convert('RGB'), dtype=np.float32)
    if a.shape != b.shape:
        return 255.0
    return float(np.abs(a - b).mean())


def coral_print_pixels(png, dpr):
    rgb = np.asarray(Image.open(io.BytesIO(png)).convert('RGB'), dtype=np.int16)
    def near(color, tolerance):
        return (np.abs(rgb - color).max(axis=2) <= tolerance)
    paper = near((250, 246, 238), 3)
    ink = near((28, 27, 25), 4)
    r, g, b = rgb.transpose(2, 0, 1)
    coral = (r > 185) & (r - g > 52) & (g - b > 4) & (g < 184)
    # A 45-degree stroke persists along one diagonal. A flat coral patch
    # persists equally in both directions and contributes no oriented pairs.
    d = max(1, round(2 * dpr))
    along = (coral[d:, :-d] & coral[:-d, d:]).sum()
    across = (coral[d:, d:] & coral[:-d, :-d]).sum()
    oriented = int(along) - int(across)
    return {'paperPixels': int(paper.sum()), 'inkPixels': int(ink.sum()),
            'coralPixels': int(coral.sum()), 'diagonalPairs': oriented,
            'passed': bool(paper.sum() > 80 and ink.sum() > 40 and oriented > 20 * dpr)}


def check_coral(page, shot, primary, dpr, errors):
    width, height = page.viewport_size['width'], page.viewport_size['height']
    failures, frames, metrics = [], {}, {}
    result = dict(effectiveProfile='coral-book-4d', viewport=f'{width}x{height}', url=page.url,
                  screenshot=str(shot), frames=frames, failures=failures, metrics=metrics, **errors)
    shot.parent.mkdir(parents=True, exist_ok=True)
    canvas = page.locator('.cb-viewport canvas').first
    def pixels():
        # The camera hook marks the end of a frame on the JS thread. Wait for
        # WebGL and the compositor to present that frame before copying pixels.
        canvas.evaluate("""async el => {
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          (el.getContext('webgl2') || el.getContext('webgl'))?.finish();
        }""")
        return canvas.screenshot(style='.cb-viewport > :not(canvas) { visibility: hidden !important }')
    def frame(label):
        path = shot.with_name(f'{shot.stem}-{label}.png')
        page.screenshot(path=str(path))
        frames[label] = str(path)
    def seek(t):
        page.evaluate("t => window.__dimensifyTest.seek(t)", t)
        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        return page.evaluate("""() => {
          const hook = window.__dimensifyTest;
          const seen = new WeakSet();
          function finite(value) {
            if (typeof value === 'number') return Number.isFinite(value);
            if (!value || typeof value !== 'object' || seen.has(value)) return true;
            seen.add(value);
            return Object.values(value).every(finite);
          }
          if (!hook.api.frame || !finite(hook.api.frame)) throw Error('empty or non-finite stage frame');
          return hook.getState();
        }""")
    def require(condition, name):
        if not condition:
            failures.append(name)
    try:
        page.screenshot(path=str(shot))
        layout = page.evaluate("""() => {
          const q = s => document.querySelector(s);
          const excess = el => el.scrollWidth - el.clientWidth;
          return {ready: window.__ready && !!window.__dimensifyTest?.ready,
            overflow: Math.max(...[document.documentElement, q('.cb-reader'), q('.cb-stage'),
              q('.cb-top'), q('.cb-transport')].map(excess)),
            math: document.querySelectorAll('.cb-reader .katex math').length,
            mathErrors: document.querySelectorAll('.katex-error').length,
            plainMath: q('.cb').dataset.math === 'plain',
            rawMath: /\\\\[[(]/.test(q('.cb-reader').textContent),
            styledMath: getComputedStyle(q('.katex') || q('.cb-reader')).fontFamily.includes('KaTeX'),
            canvasHeight: q('.cb-viewport canvas')?.clientHeight || 0}
        }""")
        metrics.update(layout)
        require(layout['ready'], 'missing ready CoralBook hook')
        require(layout['overflow'] == 0, 'horizontal overflow')
        math_ok = layout['plainMath'] or (layout['math'] and layout['styledMath'])
        require(math_ok and not layout['mathErrors'] and not layout['rawMath'], 'KaTeX')
        require(layout['canvasHeight'] >= (150 if width <= 390 else 220), 'canvas too small')
        light_color = page.locator('.cb').evaluate("e => getComputedStyle(e).backgroundColor")
        state = seek(0)
        time_mode = state.get('timeMode', 'cumulative')
        first = pixels()
        metrics['print'] = coral_print_pixels(first, dpr)
        require(metrics['print']['passed'], 'paper / ink / diagonal coral hatch')
        if time_mode == 'cumulative':
            require(page.locator('.cb-phase').inner_text() in ('00 初始分布', '00 初始状态'), 'initial badge')
        ux = page.evaluate("""() => {
          const btns = [...document.querySelectorAll('.cb-buttons button')].filter(b => b.offsetParent !== null);
          const maxBtnH = btns.reduce((m, b) => Math.max(m, b.getBoundingClientRect().height), 0);
          const cam = document.querySelector('.cb-cameras');
          const camR = cam && cam.offsetParent !== null ? cam.getBoundingClientRect() : null;
          const canvasEl = document.querySelector('.cb-viewport canvas');
          const canvasR = canvasEl ? canvasEl.getBoundingClientRect() : null;
          const canvasArea = canvasR ? Math.max(1, canvasR.width * canvasR.height) : 1;
          const handles = window.__dimensifyTest?.getHandleRects?.() || [];
          let noteOverlap = false;
          let handleOverlap = false;
          let noteArea = 0;
          for (const n of document.querySelectorAll('.cb-note')) {
            if (Number(getComputedStyle(n).opacity) <= 0.05) continue;
            const nr = n.getBoundingClientRect();
            if (!nr.width || !nr.height) continue;
            noteArea += nr.width * nr.height;
            if (camR && nr.left < camR.right && nr.right > camR.left && nr.top < camR.bottom && nr.bottom > camR.top) {
              noteOverlap = true;
            }
            if (canvasR) {
              const nl = nr.left - canvasR.left, nrig = nr.right - canvasR.left;
              const nt = nr.top - canvasR.top, nb = nr.bottom - canvasR.top;
              for (const hr of handles) {
                const pad = hr.r + 4;
                if (nl < hr.x + pad && nrig > hr.x - pad && nt < hr.y + pad && nb > hr.y - pad) {
                  handleOverlap = true;
                }
              }
            }
          }
          return { maxBtnH, noteOverlap, handleOverlap, noteAreaRatio: Number((noteArea / canvasArea).toFixed(3)) };
        }""")
        metrics['ux'] = ux
        require(ux['maxBtnH'] <= 46, 'button vertical wrapping')
        require(not ux['noteOverlap'], 'note overlaps camera bar')
        require(not ux['handleOverlap'], 'note overlaps dragHandle')
        if width <= 390:
            require(ux['noteAreaRatio'] <= 0.32, 'mobile notes obscure 3D canvas')
        if primary and page.locator('.cb-cov-btn').count():
            page.locator('.cb-cov-btn').click()
            require(page.locator('.cb-cov-drawer').is_visible(), 'coverage drawer opens')
            page.locator('.cb-cov-close').click()
        # A tap or click must pick geometry and update the authored state chip.
        chips = page.locator('.cb-reader [data-state]')
        if chips.count() and (primary or width <= 390):
            rect = canvas.bounding_box()
            x, y = rect['x'] + rect['width'] / 2, rect['y'] + rect['height'] / 2
            active = page.locator('.cb-reader [data-state][aria-pressed=true]')
            if width <= 390:
                page.touchscreen.tap(x, y)
            else:
                page.mouse.move(x, y)
                require(active.count() == 1, 'mesh hover to reader')
                page.mouse.click(x, y)
                page.mouse.move(2, 2)
            require(active.count() == 1, 'mesh selection persists')
            page.wait_for_function("Array.from(document.querySelectorAll('.cb-note')).some(n => Number(getComputedStyle(n).opacity) > 0)",
                                   timeout=2000)
            note = page.locator('.cb-note').first
            require(note.is_visible() and float(note.evaluate('e => getComputedStyle(e).opacity')) > 0,
                    'projected state readout')
            frame('pick')
            if primary and active.count():
                chosen = active.get_attribute('data-state')
                page.mouse.move(x - 45, y)
                page.mouse.down()
                page.mouse.move(x + 60, y + 25, steps=8)
                page.mouse.up()
                page.mouse.move(2, 2)
                require(active.count() == 1 and active.get_attribute('data-state') == chosen, 'orbit changed selection')
                page.locator('.cb-cameras').get_by_role('button', name='复位').click()
                page.wait_for_function('!window.__dimensifyTest.getState().cameraMoving')
                if page.locator('.cb-reader [data-sym-state="0"]').count():
                    page.evaluate('window.__dimensifyTest.api.select(0)')
                    require(page.locator('.cb-reader [data-sym-state="0"].is-linked').count() >= 1,
                            'symbol linking highlights formula')
                page.evaluate('window.__dimensifyTest.api.select(-1)')
        if primary:
            has_chart = page.locator('.cb-chart-toggle').count() > 0
            if has_chart:
                page.locator('.cb-chart-toggle').click()
                chart_w = page.evaluate("() => document.querySelector('.cb-chart-panel svg')?.getBoundingClientRect().width || 0")
                require(chart_w > 100, 'evolution chart renders')
            page.locator('.cb-follow input').uncheck()
            sections = state.get('sections') or []
            for idx in range(len(sections)):
                page.evaluate("i => window.__dimensifyTest.goToSection(i)", idx)
                page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                if has_chart:
                    require(page.evaluate("() => window.__dimensifyTest.checkChartSync()"), 'chart syncs across sections')
                frame(f'sec-{idx + 1}')
            cues = state.get('cues') or []
            if cues:
                cue_shots = []
                hd_stage_shots = []
                cue_pixels_by_sec = {}
                for c_idx, cue in enumerate(cues):
                    cid = cue['id']
                    c_state = page.evaluate("id => window.__dimensifyTest.goToCue(id)", cid)
                    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                    require(c_state.get('cue') == cid, f'cue {cid} active')
                    parity = page.evaluate("id => window.__dimensifyTest.checkFocusParity(id)", cid)
                    require(parity['ok'], f"cue {cid} focus parity: missing={parity.get('missing')} hidden={parity.get('hidden')}")
                    if has_chart:
                        require(page.evaluate("() => window.__dimensifyTest.checkChartSync()"), f'chart syncs at cue {cid}')
                    cue_ux = page.evaluate("""() => {
                      const cam = document.querySelector('.cb-cameras');
                      const camR = cam && cam.offsetParent !== null ? cam.getBoundingClientRect() : null;
                      const canvasEl = document.querySelector('.cb-viewport canvas');
                      const canvasR = canvasEl ? canvasEl.getBoundingClientRect() : null;
                      const handles = window.__dimensifyTest?.getHandleRects?.() || [];
                      let noteOverlap = false, handleOverlap = false;
                      for (const n of document.querySelectorAll('.cb-note')) {
                        if (Number(getComputedStyle(n).opacity) <= 0.05) continue;
                        const nr = n.getBoundingClientRect();
                        if (!nr.width || !nr.height) continue;
                        if (camR && nr.left < camR.right && nr.right > camR.left && nr.top < camR.bottom && nr.bottom > camR.top) noteOverlap = true;
                        if (canvasR) {
                          const nl = nr.left - canvasR.left, nrig = nr.right - canvasR.left;
                          const nt = nr.top - canvasR.top, nb = nr.bottom - canvasR.top;
                          for (const hr of handles) {
                            const pad = hr.r + 4;
                            if (nl < hr.x + pad && nrig > hr.x - pad && nt < hr.y + pad && nb > hr.y - pad) handleOverlap = true;
                          }
                        }
                      }
                      return { noteOverlap, handleOverlap };
                    }""")
                    require(not cue_ux['noteOverlap'], f'cue {cid} note overlaps camera bar')
                    require(not cue_ux['handleOverlap'], f'cue {cid} note overlaps dragHandle')
                    cue_pixels_by_sec.setdefault(cue['section'], []).append(pixels())
                    c_path = shot.with_name(f'cue-{c_idx + 1:02d}-{cid}.png')
                    page.screenshot(path=str(c_path))
                    cue_shots.append((f"{c_idx + 1:02d} {cid}", c_path))
                    hd_path = shot.with_name(f'cue-hd-{c_idx + 1:02d}-{cid}.png')
                    page.locator('.cb-viewport').screenshot(path=str(hd_path))
                    hd_stage_shots.append((f"{c_idx + 1:02d} {cid} · {cue.get('label', '')}", hd_path))
                for sec_id, sec_px in cue_pixels_by_sec.items():
                    if len(sec_px) >= 2:
                        max_d = max(png_mean_abs_diff(sec_px[0], p) for p in sec_px[1:])
                        require(max_d > .025, f'cues in {sec_id} visually distinct')
                if cue_shots:
                    cols = 4
                    rows_n = (len(cue_shots) + cols - 1) // cols
                    cw, ch, hh = 420, 260, 26
                    csheet = Image.new('RGB', (cols * cw, rows_n * (ch + hh)), (24, 28, 36))
                    cdraw = ImageDraw.Draw(csheet)
                    for idx_c, (lbl, pth) in enumerate(cue_shots):
                        r_c, c_c = divmod(idx_c, cols)
                        x0, y0 = c_c * cw, r_c * (ch + hh)
                        cdraw.rectangle([x0, y0, x0 + cw, y0 + hh], fill=(38, 44, 56))
                        cdraw.text((x0 + 8, y0 + 6), lbl, fill=(240, 244, 248))
                        with Image.open(pth) as cim:
                            cim_rgb = cim.convert('RGB')
                            cim_rgb.thumbnail((cw - 4, ch - 4), Image.Resampling.LANCZOS)
                            csheet.paste(cim_rgb, (x0 + (cw - cim_rgb.width) // 2, y0 + hh + (ch - cim_rgb.height) // 2))
                    csheet.save(shot.with_name('cues-contact.png'))
                if hd_stage_shots:
                    cw, ch, hh = 640, 400, 30
                    for batch_idx in range(0, len(hd_stage_shots), 4):
                        batch = hd_stage_shots[batch_idx:batch_idx + 4]
                        cols = 2
                        rows_n = (len(batch) + 1) // 2
                        hsheet = Image.new('RGB', (cols * cw, rows_n * (ch + hh)), (24, 28, 36))
                        hdraw = ImageDraw.Draw(hsheet)
                        for idx_b, (lbl, pth) in enumerate(batch):
                            r_b, c_b = divmod(idx_b, cols)
                            x0, y0 = c_b * cw, r_b * (ch + hh)
                            hdraw.rectangle([x0, y0, x0 + cw, y0 + hh], fill=(38, 44, 56))
                            hdraw.text((x0 + 10, y0 + 8), lbl, fill=(240, 244, 248))
                            with Image.open(pth) as him:
                                him_rgb = him.convert('RGB')
                                him_rgb.thumbnail((cw - 6, ch - 6), Image.Resampling.LANCZOS)
                                hsheet.paste(him_rgb, (x0 + (cw - him_rgb.width) // 2, y0 + hh + (ch - him_rgb.height) // 2))
                        hsheet.save(shot.with_name(f'cues-stage-hd-{batch_idx // 4 + 1}.png'))
            if has_chart:
                page.locator('.cb-chart-toggle').click()
            if sections:
                page.evaluate("() => window.__dimensifyTest.goToSection(0)")
                page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
            phase_images = []
            for phase, (label, fraction) in enumerate(zip(('prepare', 'flight', 'landing', 'settle'), (.16, .46, .73, .94))):
                t = fraction * state['stepDuration']
                require(seek(t)['phase'] == phase, f'{label} phase')
                phase_images.append((t, pixels()))
                frame(label)
            changes = [png_mean_abs_diff(a[1], b[1]) for a, b in zip(phase_images, phase_images[1:])]
            t, snapshot = phase_images[1]
            seek(t)
            rewind = png_mean_abs_diff(snapshot, pixels())
            metrics.update(phaseDiff=changes, rewindDiff=rewind)
            require(min(changes) > .025 and rewind < .015, 'temporal motion / deterministic rewind')
            t, snapshot = phase_images[-1]
            slider = page.locator('.cb-reader input[type=range][data-param]').first
            if slider.count():
                key = slider.evaluate("s => s.value === s.min ? 'End' : 'Home'")
                slider.press(key)
                # The input may enable Ghost automatically. Measure both states
                # for the same parameter and time, independent of that UI policy.
                page.evaluate("window.__dimensifyTest.setGhost(false)")
                seek(t)
                snapshot = pixels()
            else:
                seek(t)
            page.locator('.cb-ghost input').check()
            metrics['ghostDiff'] = png_mean_abs_diff(snapshot, pixels())
            require(page.evaluate('window.__dimensifyTest.getState().ghost') and metrics['ghostDiff'] > .025, 'Ghost overlay')
            frame('ghost')
            page.locator('.cb-theme').click()
            dark_color = page.locator('.cb').evaluate("e => getComputedStyle(e).backgroundColor")
            require(page.evaluate('window.__dimensifyTest.getState().dark') and dark_color != light_color, 'dark theme')
            rgb = np.asarray(Image.open(io.BytesIO(pixels())).convert('RGB'), dtype=np.int16)
            def coverage(color, tolerance=3):
                return float((np.abs(rgb - color).max(axis=2) <= tolerance).mean())
            # Sample the rendered shader output; the page background alone cannot pass.
            metrics['dark'] = {'paperCap': coverage((58, 54, 49)), 'inkFace': coverage((22, 20, 18)),
                               'outline': coverage((200, 185, 166), 16), 'brightPaper': coverage((250, 246, 238))}
            dark = metrics['dark']
            require(dark['paperCap'] > .005 and dark['inkFace'] > .001 and dark['outline'] > .0002
                    and dark['brightPaper'] < .004, 'dark print luminance and contrast')
            frame('dark')
            page.locator('.cb-theme').click()
            require(page.locator('.cb').evaluate("e => getComputedStyle(e).backgroundColor") == light_color, 'light theme restore')
            page.locator('.cb-ghost input').uncheck()
            seek(t)
            camera_home = pixels()
            view_pixels = {}
            for view in ('正视', '俯视', '复位'):
                page.locator('.cb-cameras').get_by_role('button', name=view).click()
                page.wait_for_function("!window.__dimensifyTest.getState().cameraMoving")
                observed = pixels()
                view_pixels[view] = observed
                delta = png_mean_abs_diff(camera_home, observed)
                if view == '复位' and delta >= .05:
                    shot.with_name('camera-before.png').write_bytes(camera_home)
                    shot.with_name('camera-reset.png').write_bytes(observed)
                metrics.setdefault('viewDiff', {})[view] = delta
                require(delta < .05 if view == '复位' else delta > .3, f'camera {view}')
            if '正视' in view_pixels and '俯视' in view_pixels:
                ft_diff = png_mean_abs_diff(view_pixels['正视'], view_pixels['俯视'])
                metrics['frontTopDiff'] = ft_diff
                require(ft_diff > .3, '3D orbit front/top distinctness')
            geom3d = page.evaluate("() => window.__dimensifyTest?.get3DMetrics?.() || null")
            if geom3d:
                metrics['geometry3D'] = geom3d
                require(geom3d['spanX'] > .5 and geom3d['spanY'] > .25 and geom3d['spanZ'] > .5, 'non-degenerate 3D bounding box')
            timeline = page.locator('.cb-timebar')
            timeline.focus()
            timeline.press('End')
            page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
            require(page.evaluate('window.__dimensifyTest.getState().time') == state['duration'], 'timeline end')
            if time_mode == 'cumulative':
                page.wait_for_function("document.querySelector('.cb-phase').textContent.startsWith('稳态')", timeout=2000)
            rows = page.locator('[data-table="distribution"] tbody tr')
            if rows.count():
                marked = page.locator('[data-table="distribution"] tr[aria-current=step]')
                require(marked.count() == 1 and rows.last.get_attribute('aria-current') == 'step', 'last row highlight')
            timeline.press('Home')
            require(page.evaluate('window.__dimensifyTest.getState().time') == 0, 'timeline rewind')
            # Stop reading-driven transitions before the click so that a scroll
            # or hover alone cannot satisfy the replay test.
            replay = page.locator('.cb-table [data-step], .cb-table [data-cell]:not(:disabled)').last
            if replay.count():
                replay.scroll_into_view_if_needed()
                seek(0)
                replay.click()
                page.wait_for_function("window.__dimensifyTest.getState().playing", timeout=3500)
                frame('table')
                if replay.get_attribute('data-step') is not None and rows.count():
                    duration = state['duration']
                    if time_mode == 'cumulative':
                        page.wait_for_function('d => { const s = window.__dimensifyTest.getState(); return !s.playing && s.time === d; }',
                                               arg=duration, timeout=8000)
                    else:
                        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                    require(marked.count() == 1 and rows.last.get_attribute('aria-current') == 'step', 'replay end row')
                    frame('final')
                    rows.first.locator('button').first.click()
                    page.wait_for_function('window.__dimensifyTest.getState().playing')
                    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                    require(marked.count() == 1 and rows.first.get_attribute('aria-current') == 'step', 'replay departure row')
                    if duration == 6 and chips.count() == 9:
                        seek(5.999)
                        require(marked.count() == 1 and rows.last.get_attribute('aria-current') == 'step', 'k=6 threshold')
                        seek(5.18)
                        frame('goal-loop')

    except Exception as exc:
        failures.append(str(exc))
    result['passed'] = not failures and not any(errors.values())
    return result


def check_filmbook(page, shot, primary, dpr, errors, url, ctx):
    width, height = page.viewport_size['width'], page.viewport_size['height']
    failures, frames, metrics = [], {}, {}
    result = dict(effectiveProfile='film-book', viewport=f'{width}x{height}', url=page.url,
                  screenshot=str(shot), frames=frames, failures=failures, metrics=metrics, **errors)
    shot.parent.mkdir(parents=True, exist_ok=True)
    canvas = page.locator('.fb-viewport canvas').first
    def pixels():
        canvas.evaluate("""async el => {
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          (el.getContext('webgl2') || el.getContext('webgl'))?.finish();
        }""")
        return canvas.screenshot(style='.fb-viewport > :not(canvas) { visibility: hidden !important }')
    def frame(label):
        path = shot.with_name(f'{shot.stem}-{label}.png')
        page.screenshot(path=str(path))
        frames[label] = str(path)
    def seek(t):
        page.evaluate("t => window.__dimensifyTest.seek(t)", t)
        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        return page.evaluate("() => window.__dimensifyTest.getState()")
    def require(condition, name):
        if not condition:
            failures.append(name)
    try:
        page.screenshot(path=str(shot))
        layout = page.evaluate("""() => {
          const q = s => document.querySelector(s);
          const excess = el => el ? (el.scrollWidth - el.clientWidth) : 0;
          return {ready: window.__ready === true && !!window.__dimensifyTest?.ready,
            overflow: Math.max(...[document.documentElement, q('.fb-column'), q('.fb-stage-pane'),
              q('.fb-top'), q('.fb-transport')].map(excess)),
            math: document.querySelectorAll('.fb-column .katex math').length,
            mathErrors: document.querySelectorAll('.katex-error').length,
            rawMath: /\\\\[[(]/.test(q('.fb-column').textContent),
            styledMath: getComputedStyle(q('.katex') || q('.fb-column')).fontFamily.includes('KaTeX'),
            canvasHeight: q('.fb-viewport canvas')?.clientHeight || 0}
        }""")
        metrics.update(layout)
        require(layout['ready'], 'missing ready FilmBook hook')
        require(layout['overflow'] <= 1, 'horizontal overflow')
        require(layout['math'] > 0 and layout['styledMath'] and not layout['mathErrors'] and not layout['rawMath'], 'KaTeX')
        require(layout['canvasHeight'] >= 100, 'canvas too small')
        light_color = page.locator('.fb').evaluate("e => getComputedStyle(e).backgroundColor")
        state = seek(0)
        first = pixels()
        metrics['print'] = coral_print_pixels(first, dpr)
        require(metrics['print']['passed'], 'paper / ink / diagonal coral hatch')
        if primary:
            dur = state['duration']
            require(dur > 0, 'positive duration')
            beat0_dur = page.evaluate("() => window.__dimensifyTest.api.beats[0].duration")
            t1 = min(dur * 0.1, beat0_dur * 0.25)
            t2 = dur * 0.45
            t3 = dur * 0.78
            beat_images = []
            for label, t in (('beat1', t1), ('beat4', t2), ('beat6', t3)):
                st = seek(t)
                if label == 'beat1' and page.locator('.fb-column [data-state]').count():
                    require(page.locator('.fb-column [data-state][aria-pressed="true"]').count() == 1,
                            'directed.selected highlights chip')
                    if page.locator('.fb-column [data-sym-state="0"]').count():
                        require(page.locator('.fb-column [data-sym-state="0"].is-linked').count() >= 1,
                                'filmbook symbol linking highlights formula')
                beat_images.append((t, pixels(), st))
                frame(label)
            changes = [png_mean_abs_diff(a[1], b[1]) for a, b in zip(beat_images, beat_images[1:])]
            seek(t1)
            rewind = png_mean_abs_diff(beat_images[0][1], pixels())
            metrics.update(beatDiff=changes, rewindDiff=rewind)
            require(min(changes) > .025 and rewind < .015, 'beat motion / deterministic rewind')
            page.locator('.fb-theme-btn').click()
            dark_color = page.locator('.fb').evaluate("e => getComputedStyle(e).backgroundColor")
            require(page.evaluate('window.__dimensifyTest.getState().dark') and dark_color != light_color, 'dark theme')
            rgb = np.asarray(Image.open(io.BytesIO(pixels())).convert('RGB'), dtype=np.int16)
            def coverage(color, tolerance=3):
                return float((np.abs(rgb - color).max(axis=2) <= tolerance).mean())
            metrics['dark'] = {'paperCap': coverage((58, 54, 49)), 'inkFace': coverage((22, 20, 18)),
                               'outline': coverage((200, 185, 166), 16), 'brightPaper': coverage((250, 246, 238))}
            dark = metrics['dark']
            require(dark['paperCap'] > .005 and dark['inkFace'] > .001 and dark['outline'] > .0002
                    and dark['brightPaper'] < .004, 'dark print luminance and contrast')
            frame('dark')
            page.locator('.fb-theme-btn').click()
            require(page.locator('.fb').evaluate("e => getComputedStyle(e).backgroundColor") == light_color, 'light theme restore')
            page.locator('.fb-toggle-col').click()
            require(page.locator('.fb').get_attribute('data-collapsed') == 'true', 'collapse column')
            page.locator('.fb-toggle-col').click()
            require(page.locator('.fb').get_attribute('data-collapsed') == 'false', 'expand column')
            page.locator('.fb-aspect-btn').click()
            page.evaluate('() => new Promise(r => requestAnimationFrame(r))')
            aspect = page.evaluate("""() => {
              const s = document.querySelector('.fb-viewport-shell')?.getBoundingClientRect();
              const v = document.querySelector('.fb-viewport')?.getBoundingClientRect();
              return s && v ? { ratio: v.width / Math.max(1, v.height), vw: v.width, vh: v.height, sw: s.width, sh: s.height } : null;
            }""")
            require(aspect and abs(aspect['ratio'] - 16 / 9) < 0.03 and aspect['vw'] <= aspect['sw'] + 1 and aspect['vh'] <= aspect['sh'] + 1,
                    '16:9 viewport aspect ratio')
            page.locator('.fb-aspect-btn').click()
            if page.locator('.fb-quiz-btn').count():
                page.locator('.fb-quiz-btn').click()
                require(page.locator('.fb-quiz-btn').get_attribute('aria-pressed') == 'true', 'quiz mode toggle on')
                page.locator('.fb-quiz-btn').click()
                require(page.locator('.fb-quiz-btn').get_attribute('aria-pressed') == 'false', 'quiz mode toggle off')
            sep = '&' if '?' in url else '?'
            cap_page = ctx.new_page()
            try:
                cap_page.goto(f"{url}{sep}capture=stage&t={t2:.2f}")
                cap_page.wait_for_function('window.__ready === true', timeout=15000)
                cap_page.evaluate('document.fonts.ready')
                cap_page.evaluate('() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
                cap_metrics = cap_page.evaluate("""() => {
                  const q = s => document.querySelector(s);
                  const c = q('.fb-viewport canvas');
                  return {
                    topH: q('.fb-top')?.offsetHeight || 0,
                    colH: q('.fb-column')?.offsetHeight || 0,
                    transH: q('.fb-transport')?.offsetHeight || 0,
                    cw: c?.clientWidth || 0,
                    ch: c?.clientHeight || 0,
                    vw: window.innerWidth,
                    vh: window.innerHeight,
                  };
                }""")
                require(cap_metrics['topH'] == 0 and cap_metrics['colH'] == 0 and cap_metrics['transH'] == 0
                        and cap_metrics['cw'] >= cap_metrics['vw'] * 0.95 and cap_metrics['ch'] >= cap_metrics['vh'] * 0.95,
                        'capture=stage layout')
                cap_path = shot.with_name(f'{shot.stem}-capture.png')
                cap_page.screenshot(path=str(cap_path))
                frames['capture'] = str(cap_path)
            finally:
                cap_page.close()
    except Exception as exc:
        failures.append(str(exc))
    result['passed'] = not failures and not any(errors.values())
    return result


def check_target(browser, url, shot, width, height, primary, dpr):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              device_scale_factor=dpr, has_touch=width <= 390)
    page = ctx.new_page()
    errors = dict(consoleErrors=[], gpuErrors=[], pageErrors=[], failedRequests=[])
    def console(message):
        if message.type == 'error':
            errors['consoleErrors'].append(message.text)
        elif 'context lost' in message.text.lower():
            errors['gpuErrors'].append(message.text)
    page.on('console', console)
    page.on('pageerror', lambda exc: errors['pageErrors'].append(str(exc)))
    page.on('requestfailed', lambda req: errors['failedRequests'].append(req.url))
    page.on('response', lambda res: errors['failedRequests'].append(f'{res.status} {res.url}') if res.status >= 400 else None)
    try:
        page.goto(url)
        page.wait_for_function('window.__ready === true', timeout=15000)
        page.evaluate('document.fonts.ready')
        profile = page.evaluate("() => window.__dimensifyTest?.profile || 'coral-book-4d'")
        if profile == 'film-book':
            return check_filmbook(page, shot, primary, dpr, errors, url, ctx)
        return check_coral(page, shot, primary, dpr, errors)
    except Exception as exc:
        return dict(viewport=f'{width}x{height}', screenshot=str(shot), frames={}, metrics={},
                    failures=[str(exc)], passed=False, **errors)
    finally:
        ctx.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', default='.')
    parser.add_argument('--entry', default='index.html')
    parser.add_argument('--out-dir', type=pathlib.Path, default=pathlib.Path('.verify-shots'))
    parser.add_argument('--dpr', type=float, default=1)
    parser.add_argument('--channel', choices=['auto', 'chrome', 'chromium', 'msedge'], default='auto')
    args = parser.parse_args()
    out = args.out_dir.resolve()
    out.mkdir(parents=True, exist_ok=True)
    slug = pathlib.Path(args.entry).parent.name or pathlib.Path(args.entry).stem
    server, port = start_server(pathlib.Path(args.root).resolve())
    results = []
    try:
        with sync_playwright() as pw:
            browser = launch_browser(pw, args.channel)
            url = urljoin(f'http://127.0.0.1:{port}/', args.entry)
            for w, h in [(1280, 800), (1440, 900), (390, 844)]:
                results.append(check_target(browser, url, out / f'{slug}-{w}x{h}.png', w, h, w == 1280, args.dpr))
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
    effective_profile = results[0].get('effectiveProfile', 'coral-book-4d') if results else 'coral-book-4d'
    receipt = dict(effectiveProfile=effective_profile, checks=results, passed=all(r['passed'] for r in results),
                   contactSheet=save_contact_sheet(results, out / f'{slug}-contact-sheet.png'))
    (out / f'{slug}-receipt.json').write_text(json.dumps(receipt, indent=2, ensure_ascii=False), encoding='utf-8')
    for check in results:
        print(check['viewport'], 'PASS' if check['passed'] else check['failures'])
    return int(not receipt['passed'])


if __name__ == '__main__':
    raise SystemExit(main())

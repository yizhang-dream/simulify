#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright>=1.45", "numpy>=1.24", "pillow>=9.0"]
# ///
"""Capture gallery covers from the mounted CoralBook at the specified time."""
import argparse
import json
from pathlib import Path
from urllib.parse import urljoin

from verify_stage import start_server, launch_browser, sync_playwright, coral_print_pixels


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, required=True)
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--dpr', type=float, default=2)
    parser.add_argument('--channel', default='auto')
    args = parser.parse_args()
    root = args.root.resolve()
    server, port = start_server(root)
    try:
        with sync_playwright() as pw:
            browser = launch_browser(pw, args.channel)
            for item in json.loads(args.manifest.read_text(encoding='utf-8')):
                page = browser.new_page(viewport={'width': item['width'], 'height': item['height']},
                                        device_scale_factor=args.dpr)
                page.goto(urljoin(f'http://127.0.0.1:{port}/', item['url']))
                page.wait_for_function('window.__ready === true')
                page.evaluate('document.fonts.ready')
                page.evaluate('t => window.__dimensifyTest.seek(t)', item['t'])
                page.evaluate('() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
                png = page.locator('.cb-viewport canvas, .fb-viewport canvas').first.screenshot(
                    style='.cb-viewport > :not(canvas), .fb-viewport > :not(canvas) { visibility: hidden !important }')
                if not coral_print_pixels(png, args.dpr)['passed']:
                    raise RuntimeError(f"No CoralBook print in {item['url']}")
                target = root / item['out']
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(png)
                print(target)
                page.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    main()

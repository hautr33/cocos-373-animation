#!/usr/bin/env python3
"""Playwright smoke test for the Interactive Animation Hub.

Usage:
    python3 scripts/smoke-test.py                       # serve docs/ on a temporary local port
    python3 scripts/smoke-test.py --url https://hautr33.github.io/cocos-373-animation/
    python3 scripts/smoke-test.py --shots /tmp/hub-shots  # also save screenshots

Requires: pip install playwright && python3 -m playwright install chromium
Optional: Pillow (adds a pixel check for letterbox bars).
Exit code 0 = PASS, 1 = FAIL.
"""
import argparse
import functools
import http.server
import os
import socketserver
import sys
import threading
import time

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sys.exit('playwright is missing: pip install playwright && python3 -m playwright install chromium')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEMOS = [
    'cyber-dash-juice',
    'spring-easing-lab',
    'ik-verlet-playground',
    'shader-vfx-lab',
    'ui-microinteractions',
    'stylized-stepped-smear',
]
SHADERS = ['hit-flash', 'procedural-dissolve', 'streamer-sheen', 'fake-3d-tilt', 'shockwave', 'glitch-rgb', 'hologram', 'liquid-fill', 'none']
UI_MICRO_MAX_DC = 20

failures = []
console_errors = []
failed_requests = []


def check(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond:
        failures.append(msg)


def serve_docs():
    handler = functools.partial(QuietHandler, directory=os.path.join(ROOT, 'docs'))
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f'http://127.0.0.1:{httpd.server_address[1]}/'


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def attach(page, tag):
    page.on('console', lambda m: m.type == 'error' and console_errors.append(f'[{tag}] {m.text}'))
    page.on('pageerror', lambda e: console_errors.append(f'[{tag}] pageerror: {e}'))
    page.on('response', lambda r: r.status >= 400 and failed_requests.append(f'[{tag}] {r.status} {r.url}'))
    page.on('requestfailed', lambda r: failed_requests.append(f'[{tag}] failed {r.url} ({r.failure})'))


def wait_ready(page):
    page.wait_for_function('window.__ANIM_HUB__ && window.__ANIM_HUB__.getCurrentDemoId()', timeout=90000)
    page.wait_for_selector('#loader.hidden', state='attached', timeout=90000)
    time.sleep(1.0)


def hub(page, expr):
    return page.evaluate(f'window.__ANIM_HUB__.{expr}')


def cumulative_time(page):
    return page.evaluate('window.cc.director.root.cumulativeTime')


def select_demo(page, demo_id, via_ui=True):
    if via_ui and page.locator(f'.demo-item[data-id="{demo_id}"]').is_visible():
        page.locator(f'.demo-item[data-id="{demo_id}"]').click()
    else:
        page.evaluate(f'window.__ANIM_HUB__.selectDemo("{demo_id}")')
    page.wait_for_function(f'window.__ANIM_HUB__.getCurrentDemoId() === "{demo_id}"', timeout=10000)
    time.sleep(1.2)


def letterbox_info(page):
    """Viewport của engine phải phủ kín canvas (không offset) và canvas phải khớp #stage."""
    return page.evaluate('''() => {
        const vp = window.cc.view.getViewportRect();
        const c = document.getElementById('GameCanvas');
        const s = document.getElementById('stage').getBoundingClientRect();
        const r = c.getBoundingClientRect();
        return {
            viewport: [vp.x, vp.y, vp.width, vp.height],
            canvasPx: [c.width, c.height],
            canvasCss: [Math.round(r.width), Math.round(r.height)],
            stageCss: [Math.round(s.width), Math.round(s.height)],
        };
    }''')


def check_no_letterbox(page, tag, shots):
    info = letterbox_info(page)
    vx, vy, vw, vh = info['viewport']
    cw, ch = info['canvasPx']
    check(abs(info['canvasCss'][0] - info['stageCss'][0]) <= 3 and abs(info['canvasCss'][1] - info['stageCss'][1]) <= 3,
          f'{tag}: #GameCanvas fills #stage {info["canvasCss"]} vs {info["stageCss"]}')
    check(abs(vx) < 1 and abs(vy) < 1 and abs(vw - cw) <= 2 and abs(vh - ch) <= 2,
          f'{tag}: engine viewport covers the whole canvas {info["viewport"]} vs {info["canvasPx"]} (no letterbox)')
    try:
        from PIL import Image
        import io
        img = Image.open(io.BytesIO(page.locator('#GameCanvas').screenshot())).convert('RGB')
        w, h = img.size
        rows = [2, h - 3]
        black = 0
        for y in rows:
            for x in range(0, w, max(1, w // 40)):
                r, g, b = img.getpixel((x, y))
                if r + g + b < 12:
                    black += 1
        check(black == 0, f'{tag}: no pure-black letterbox pixels on top/bottom edges')
        if shots:
            img.save(os.path.join(shots, f'{tag}-canvas.png'))
    except ImportError:
        print('  skip pixel letterbox check (Pillow not installed)')


def run(base, shots):
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])

        # ------------------------------------------------------------------ Desktop
        print('== desktop 1440x900')
        ctx = browser.new_context(viewport={'width': 1440, 'height': 900})
        page = ctx.new_page()
        attach(page, 'desktop')
        page.goto(base)
        wait_ready(page)
        ids = [d['id'] for d in hub(page, 'getDemos()')]
        check(ids == DEMOS, f'registry has 6 demos {ids}')
        check(page.locator('.demo-item').count() == 6, 'sidebar lists 6 demos')
        check(page.locator('#pills button:disabled').count() == 0, 'all 5 category pills are enabled')
        check('6 demos · 5 categories' in page.locator('#demoCount').inner_text(), 'demoCount is dynamic')
        check_no_letterbox(page, 'desktop', shots)

        # Switch qua lại toàn bộ demo (2 vòng) + snippet
        for cycle in range(2):
            for demo in DEMOS:
                select_demo(page, demo)
                check(f'demo={demo}' in page.url, f'cycle {cycle}: {demo} selected, URL synced')
                snippet = hub(page, 'getCodeSnippet()')
                if cycle == 0:
                    check(isinstance(snippet, str) and len(snippet) > 40, f'{demo}: getCodeSnippet() non-empty ({len(snippet or "")} chars)')
                    if shots:
                        page.screenshot(path=os.path.join(shots, f'desktop-{demo}.png'))
            roots = page.evaluate('''() => window.cc.director.getScene().getChildByName('Canvas')
                .getChildByName('StageRoot').getChildByName('DemoHost').children.length''')
            check(roots == 1, f'cycle {cycle}: exactly one demo root alive ({roots})')

        # UI micro draw calls
        select_demo(page, 'ui-microinteractions')
        time.sleep(1.0)
        samples = []
        for _ in range(5):
            samples.append(hub(page, 'getStats()')['drawCalls'])
            time.sleep(0.3)
        samples.sort()
        dc = samples[len(samples) // 2]
        check(0 < dc <= UI_MICRO_MAX_DC, f'ui-microinteractions draw calls {dc} <= {UI_MICRO_MAX_DC} (samples {samples})')
        page.evaluate('window.__ANIM_HUB__.triggerAction("collect")')
        time.sleep(0.6)
        dc_coins = hub(page, 'getStats()')['drawCalls']
        check(dc_coins <= UI_MICRO_MAX_DC, f'ui-microinteractions draw calls with coins flying {dc_coins} <= {UI_MICRO_MAX_DC}')

        # Shader lab: 8 shader + none
        select_demo(page, 'shader-vfx-lab')
        time.sleep(1.5)
        for sh in SHADERS:
            page.locator('#inspectorBody select').first.select_option(sh)
            time.sleep(0.35)
            page.evaluate('window.__ANIM_HUB__.triggerAction("play-fx")')
            time.sleep(0.35)
            eff = page.evaluate('''() => {
                const cc = window.cc;
                const card = cc.director.getScene().getChildByName('Canvas').getChildByName('StageRoot')
                    .getChildByName('DemoHost').children[0].getChildByName('Card');
                const sp = card.getComponent(cc.Sprite);
                return sp.customMaterial ? sp.getMaterialInstance(0).effectName : null;
            }''')
            ok = eff is None if sh == 'none' else (eff or '').endswith(sh)
            check(ok, f'shader-vfx-lab: {sh} -> effect {eff}')
            if shots:
                page.screenshot(path=os.path.join(shots, f'shader-{sh}.png'))

        # Pause / Step (Space, '.')
        select_demo(page, 'stylized-stepped-smear')
        page.locator('#stage').click(position={'x': 20, 'y': 20})
        page.keyboard.press('Space')
        time.sleep(0.15)
        check(hub(page, 'isPaused()') is True, 'Space -> isPaused() === true')
        check(page.locator('#btnPause.on').count() == 1, 'Pause button shows paused state')
        t0 = cumulative_time(page)
        time.sleep(0.6)
        t1 = cumulative_time(page)
        check(abs(t1 - t0) < 1e-6, f'paused: engine time frozen ({t1 - t0:.6f}s)')
        page.keyboard.press('.')
        time.sleep(0.3)
        t2 = cumulative_time(page)
        check(abs((t2 - t1) - 1 / 60) < 2e-3, f'Step +1f advances exactly one frame ({t2 - t1:.5f}s)')
        page.locator('#btnStep').click()
        time.sleep(0.3)
        t3 = cumulative_time(page)
        check(abs((t3 - t2) - 1 / 60) < 2e-3, f'Step button advances one frame ({t3 - t2:.5f}s)')
        page.keyboard.press('Space')
        time.sleep(0.1)
        check(hub(page, 'isPaused()') is False, 'Space again -> resumed')
        page.keyboard.press('Space')
        select_demo(page, 'cyber-dash-juice')
        check(hub(page, 'isPaused()') is False, 'switching demo auto-resumes')

        # Slow-Mo 0.2x
        select_demo(page, 'spring-easing-lab')
        t0 = cumulative_time(page); time.sleep(1.0); normal = cumulative_time(page) - t0
        page.locator('#speedSeg button[data-speed="0.2"]').click()
        t0 = cumulative_time(page); time.sleep(1.0); slow = cumulative_time(page) - t0
        check(0.1 < slow < 0.3 and normal > 0.7, f'Slow-Mo 0.2x: {slow:.3f}s vs 1x {normal:.3f}s per real second')
        page.locator('#speedSeg button[data-speed="1"]').click()

        # Reset Params + snippet giữ giá trị
        page.evaluate('window.__ANIM_HUB__.setParam("f", 7.2)')
        page.locator('#ctl-z').evaluate('(el) => { el.value = 1.3; el.dispatchEvent(new Event("input", { bubbles: true })); }')
        time.sleep(0.3)
        before = hub(page, 'getParamValues()')
        page.locator('#btnReset').click()
        time.sleep(0.3)
        after = hub(page, 'getParamValues()')
        check(before['z'] == 1.3 and after['f'] == 4.5 and after['z'] == 0.45 and after['r'] == 0.5 and after['preset'] == 'bouncy-ui',
              f'Reset Params restores defaults ({before["f"]},{before["z"]}) -> ({after["f"]},{after["z"]},{after["r"]},{after["preset"]})')
        check(abs(float(page.locator('#ctl-z').input_value()) - 0.45) < 1e-6, 'Reset Params syncs the Inspector slider')
        check('SecondOrderDynamics1D(4.50, 0.45, 0.50' in hub(page, 'getCodeSnippet()'), 'spring snippet carries current values')

        # Mute
        page.keyboard.press('m')
        time.sleep(0.1)
        muted = hub(page, 'isMuted()')
        page.keyboard.press('m')
        check(muted is True and hub(page, 'isMuted()') is False, 'M toggles mute')

        # Inspector collapse (desktop)
        w0 = page.locator('#GameCanvas').bounding_box()['width']
        page.keyboard.press('i')
        time.sleep(0.6)
        w1 = page.locator('#GameCanvas').bounding_box()['width']
        page.keyboard.press('i')
        time.sleep(0.6)
        check(w1 > w0 + 200, f'Inspector toggle widens the stage ({w0:.0f} -> {w1:.0f})')
        check_no_letterbox(page, 'desktop-after-toggle', shots)
        ctx.close()

        # ------------------------------------------------------------------ Deep link
        print('== deep link')
        ctx = browser.new_context(viewport={'width': 1280, 'height': 800})
        page = ctx.new_page()
        attach(page, 'deeplink')
        page.goto(base.rstrip('/') + '/?demo=stylized-stepped-smear')
        wait_ready(page)
        check(hub(page, 'getCurrentDemoId()') == 'stylized-stepped-smear', '?demo=stylized-stepped-smear opens the stylized demo')
        check(page.locator('.demo-item.active[data-id="stylized-stepped-smear"]').count() == 1, 'deep-linked demo is active in the sidebar')
        if shots:
            page.screenshot(path=os.path.join(shots, 'deeplink-stylized.png'))
        ctx.close()

        # ------------------------------------------------------------------ Mobile
        print('== mobile 390x844')
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = ctx.new_page()
        attach(page, 'mobile')
        page.goto(base.rstrip('/') + '/?demo=ui-microinteractions')
        wait_ready(page)
        check(page.locator('#hub.sheet-collapsed').count() == 1, 'mobile starts with the bottom sheet collapsed')
        check_no_letterbox(page, 'mobile', shots)
        overflow = page.evaluate("(() => { const t = document.querySelector('.toolbar'); return t.scrollWidth - t.clientWidth; })()")
        check(overflow <= 1, f'mobile toolbar fits without scrolling (overflow {overflow}px)')
        if shots:
            page.screenshot(path=os.path.join(shots, 'mobile.png'))
        ctx.close()
        browser.close()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--url', help='Test a deployed URL instead of serving docs/')
    ap.add_argument('--shots', help='Directory to write screenshots to')
    args = ap.parse_args()
    if args.shots:
        os.makedirs(args.shots, exist_ok=True)

    httpd = None
    base = args.url
    if not base:
        if not os.path.exists(os.path.join(ROOT, 'docs', 'index.html')):
            sys.exit('docs/index.html not found: run `npm run build:pages` first')
        httpd, base = serve_docs()
    print(f'Smoke testing {base}')
    try:
        run(base, args.shots)
    finally:
        if httpd:
            httpd.shutdown()

    print('== network & console')
    check(not console_errors, f'0 console/page errors ({len(console_errors)})')
    for e in console_errors[:20]:
        print('     ', e)
    check(not failed_requests, f'0 failed HTTP requests ({len(failed_requests)})')
    for r in failed_requests[:20]:
        print('     ', r)

    if failures:
        print(f'\nFAIL: {len(failures)} check(s) failed')
        sys.exit(1)
    print('\nPASS: all checks passed')


if __name__ == '__main__':
    main()

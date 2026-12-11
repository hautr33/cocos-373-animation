#!/usr/bin/env python3
"""Playwright smoke test for the Interactive Animation Hub.

Usage:
    python3 scripts/smoke-test.py                       # serve docs/ on a temporary local port
    python3 scripts/smoke-test.py --url https://hautr33.github.io/cocos-373-animation/
    python3 scripts/smoke-test.py --shots /tmp/hub-shots  # also save screenshots

Requires: pip install playwright Pillow && python3 -m playwright install chromium
Exit code 0 = PASS, 1 = FAIL.
"""
import argparse
import functools
import io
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

try:
    from PIL import Image, ImageChops
except ImportError:  # pragma: no cover
    sys.exit('Pillow is missing: pip install Pillow')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEMOS = [
    'cyber-dash-juice',
    'balatro-card-hand',
    'spider-foot-stepper',
    'spring-easing-lab',
    'ik-verlet-playground',
    'shader-vfx-lab',
    'ui-microinteractions',
    'stylized-stepped-smear',
    'camera-director-lab',
    'elemental-spell-vfx',
    'match3-cascade-juice',
    'spline-boids-lab',
    'damage-number-styles',
    'parry-perfect-timing',
    'gacha-card-reveal',
    'anime-impact-frames',
    'screen-transition-gallery',
    'arcane-missile-barrage',
]
MAX_DRAW_CALLS = 20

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


def wait_simulation(page, seconds):
    page.wait_for_function('(target) => window.cc.director.root.cumulativeTime >= target',
                           arg=cumulative_time(page) + seconds, timeout=10000)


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


NODE_RECT_JS = '''(path) => {
    // Rect CSS của node (theo UITransform) — quy đổi world → design → CSS, không phụ thuộc camera.
    const cc = window.cc;
    const canvasNode = cc.director.getScene().getChildByName('Canvas');
    let node = canvasNode.getChildByName('StageRoot').getChildByName('DemoHost').children[0];
    for (const name of path) node = node.getChildByName(name);
    // Không dùng getBoundingBoxToWorld(): hàm đó gộp cả bounding box của node con.
    const ut = node.getComponent('cc.UITransform');
    const wp = node.worldPosition, ws = node.worldScale;
    const bw = ut.contentSize.width * Math.abs(ws.x), bh = ut.contentSize.height * Math.abs(ws.y);
    const bb = { x: wp.x - bw * ut.anchorX, y: wp.y - bh * ut.anchorY, width: bw, height: bh };
    const c = canvasNode.worldPosition;
    const vis = cc.view.getVisibleSize();
    const r = document.getElementById('GameCanvas').getBoundingClientRect();
    const sx = r.width / vis.width, sy = r.height / vis.height;
    return {
        x: r.left + (bb.x - c.x + vis.width / 2) * sx,
        y: r.top + (vis.height / 2 - (bb.y + bb.height - c.y)) * sy,
        w: bb.width * sx,
        h: bb.height * sy,
    };
}'''


ACTIVE_THUMBS_JS = '''() => {
    const root = window.cc.director.getScene().getChildByName('Canvas').getChildByName('StageRoot')
        .getChildByName('DemoHost').children[0];
    return root.children.filter((n) => n.active && n.name.indexOf('Thumb_') === 0).map((n) => n.name.slice(6));
}'''


CARD_EFFECT_JS = '''() => {
    const cc = window.cc;
    const card = cc.director.getScene().getChildByName('Canvas').getChildByName('StageRoot')
        .getChildByName('DemoHost').children[0].getChildByName('Card');
    const sp = card.getComponentInChildren(cc.Sprite);
    return sp.customMaterial ? sp.getMaterialInstance(0).effectName : null;
}'''


def check_shader_lab_padding(page, shots):
    """Vùng đệm trong suốt của card + vùng click thumbnail + đồng bộ Inspector khi setParam programmatic."""
    # setParam programmatic → dropdown Inspector đồng bộ
    page.evaluate('window.__ANIM_HUB__.setParam("shader", "glitch-rgb")')
    time.sleep(0.3)
    sel = page.locator('#inspectorBody select').first.input_value()
    check(sel == 'glitch-rgb', f'setParam("shader", "glitch-rgb") syncs the Inspector dropdown ({sel})')

    # fake-3d-tilt, fovScale 0.8, hover sát 4 góc thẻ → mép quad không được chứa pixel thẻ
    page.evaluate('window.__ANIM_HUB__.setParam("shader", "fake-3d-tilt"); window.__ANIM_HUB__.setParam("autoAnimate", false); window.__ANIM_HUB__.setParam("fovScale", 0.8)')
    time.sleep(0.4)
    fov_ui = page.locator('#ctl-fovScale').input_value()
    check(abs(float(fov_ui) - 0.8) < 1e-6, f'setParam("fovScale", 0.8) syncs the Inspector slider ({fov_ui})')
    card = page.evaluate(NODE_RECT_JS, ['Card'])
    quad = page.evaluate(NODE_RECT_JS, ['Card', 'CardSprite'])
    check(abs(quad['w'] / card['w'] - 1 / 0.6) < 0.02, f'card quad is {quad["w"]:.0f}px for a {card["w"]:.0f}px visible card (pad 20%)')
    inset = 6
    corners = {
        'top-left': (card['x'] + inset, card['y'] + inset),
        'top-right': (card['x'] + card['w'] - inset, card['y'] + inset),
        'bottom-left': (card['x'] + inset, card['y'] + card['h'] - inset),
        'bottom-right': (card['x'] + card['w'] - inset, card['y'] + card['h'] - inset),
    }
    for name, (mx, my) in corners.items():
        page.mouse.move(mx, my, steps=4)
        time.sleep(0.9)
        tilt = page.evaluate('''() => {
            const cc = window.cc;
            const card = cc.director.getScene().getChildByName('Canvas').getChildByName('StageRoot')
                .getChildByName('DemoHost').children[0].getChildByName('Card');
            const t = card.getComponentInChildren(cc.Sprite).getMaterialInstance(0).getProperty('tilt');
            return [t.x, t.y];
        }''')
        strong = abs(tilt[0]) > 0.9 and abs(tilt[1]) > 0.9
        check(strong, f'tilt {name}: hover drives a near-max tilt {tilt[0]:.2f},{tilt[1]:.2f}')
        clip = {'x': quad['x'], 'y': quad['y'], 'width': quad['w'], 'height': quad['h']}
        img = Image.open(io.BytesIO(page.screenshot(clip=clip))).convert('RGB')
        w, h = img.size
        edge_hits = 0
        for i in range(0, max(w, h), 2):
            for (x, y) in ((min(i, w - 1), 2), (min(i, w - 1), h - 3), (2, min(i, h - 1)), (w - 3, min(i, h - 1))):
                r, g, b = img.getpixel((x, y))
                if max(r, g, b) > 110:  # pixel thẻ (viền vàng / gradient sáng) thay vì nền panel tối
                    edge_hits += 1
        bright = sum(1 for x in range(0, w, 6) for y in range(0, h, 6) if max(img.getpixel((x, y))) > 110)
        check(edge_hits == 0 and bright > 50, f'tilt {name}: card stays inside its quad (edge card pixels {edge_hits}, card pixels {bright})')
        if shots:
            img.save(os.path.join(shots, f'tilt-{name}.png'))
    page.mouse.move(5, 5)
    page.evaluate('window.__ANIM_HUB__.setParam("autoAnimate", true); window.__ANIM_HUB__.setParam("fovScale", 0.4)')

    # Thumbnail: click sát 4 cạnh của mỗi ô phải chọn đúng ô đó; click vào khe giữa các ô không đổi shader
    # Ô gallery theo trang category: chọn fake-3d-tilt → trang "Distortion & Warp", đọc tên Thumb_<id> đang hiện
    page.evaluate('window.__ANIM_HUB__.setParam("shader", "fake-3d-tilt")')
    time.sleep(0.3)
    ids = page.evaluate(ACTIVE_THUMBS_JS)
    check(len(ids) == 8, f'gallery page shows 8 thumbnails ({ids})')
    wrong = []
    for sid in ids:
        r = page.evaluate(NODE_RECT_JS, ['Thumb_' + sid])
        cx, cy = r['x'] + r['w'] / 2, r['y'] + r['h'] / 2
        for (px, py) in ((r['x'] + 4, cy), (r['x'] + r['w'] - 4, cy), (cx, r['y'] + 4), (cx, r['y'] + r['h'] - 4)):
            page.evaluate('window.__ANIM_HUB__.setParam("shader", "none")')
            page.mouse.click(px, py)
            time.sleep(0.12)
            got = hub(page, 'getParamValues()')['shader']
            if got != sid:
                wrong.append(f'{sid}@({px:.0f},{py:.0f})->{got}')
    check(not wrong, f'thumbnail edge clicks select the right shader ({len(ids) * 4} clicks, wrong: {wrong[:4]})')
    a = page.evaluate(NODE_RECT_JS, ['Thumb_' + ids[0]])
    b = page.evaluate(NODE_RECT_JS, ['Thumb_' + ids[1]])
    page.evaluate(f'window.__ANIM_HUB__.setParam("shader", "{ids[2]}")')
    page.mouse.click((a['x'] + a['w'] + b['x']) / 2, a['y'] + a['h'] / 2)
    time.sleep(0.12)
    check(hub(page, 'getParamValues()')['shader'] == ids[2], 'click in the gap between thumbnails selects nothing')

    # Nút ▶ đổi trang gallery (không đổi shader đang chọn); chọn shader ở trang khác → gallery nhảy theo
    nxt = page.evaluate(NODE_RECT_JS, ['PageNext'])
    page.mouse.click(nxt['x'] + nxt['w'] / 2, nxt['y'] + nxt['h'] / 2)
    time.sleep(0.2)
    ids2 = page.evaluate(ACTIVE_THUMBS_JS)
    check(ids2 and ids2 != ids and hub(page, 'getParamValues()')['shader'] == ids[2], f'PageNext switches gallery page ({ids2[:3]}...)')
    page.evaluate('window.__ANIM_HUB__.setParam("shader", "lava-flow")')
    time.sleep(0.2)
    check('lava-flow' in page.evaluate(ACTIVE_THUMBS_JS), 'selecting a shader jumps the gallery to its category page')


RUNTIME_ACTIONS = {
    'balatro-card-hand': ['triggerAction("play-best")', 'triggerAction("score-slam")'],
    'spider-foot-stepper': ['setParam("legPairs", 4)', 'triggerAction("hop")'],
    'spring-easing-lab': ['triggerAction("kick")'],
    'ik-verlet-playground': ['setParam("mode", "verlet")'],
    'shader-vfx-lab': ['setParam("shader", "fire-aura")', 'triggerAction("play-fx")'],
    'ui-microinteractions': ['triggerAction("collect")', 'triggerAction("damage")'],
    'stylized-stepped-smear': ['triggerAction("swing")'],
    'camera-director-lab': ['setParam("mode", "boss-intro")', 'triggerAction("trigger-wipe")'],
    'elemental-spell-vfx': ['triggerAction("cast-burst")', 'triggerAction("cast-burst")'],
    'match3-cascade-juice': ['triggerAction("bomb-blast")'],
    'spline-boids-lab': ['setParam("mode", "boids")', 'setParam("boidCount", 160)'],
    'damage-number-styles': ['triggerAction("flurry")', 'triggerAction("crit-burst")'],
    'parry-perfect-timing': ['setParam("tempo", 2)'],
    'gacha-card-reveal': ['setParam("rarity", "SSR")', 'triggerAction("pull-10")'],
    'anime-impact-frames': ['triggerAction("combo-3")'],
    'screen-transition-gallery': ['setParam("transition", "diamond-grid")', 'setParam("manualScrub", true)', 'setParam("scrub", 0.5)'],
    'arcane-missile-barrage': ['setParam("missileCount", 24)', 'triggerAction("barrage")'],
}
REQUIRED_PAUSE = {
    'cyber-dash-juice', 'ik-verlet-playground', 'elemental-spell-vfx',
    'spring-easing-lab', 'spline-boids-lab', 'anime-impact-frames',
    'screen-transition-gallery', 'arcane-missile-barrage',
}
DEMO_DC_LIMITS = {'anime-impact-frames': 12, 'arcane-missile-barrage': 10}


def runtime_peak(page, demo):
    page.evaluate('''() => {
        const hub = window.__ANIM_HUB__;
        window.auditPeak = new Promise(resolve => {
            const start = performance.now();
            let peak = 0;
            function sample(now) {
                peak = Math.max(peak, hub.getStats().drawCalls);
                if (now - start >= 2500) resolve(peak);
                else requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
        });
    }''')
    if demo == 'cyber-dash-juice':
        box = page.locator('#GameCanvas').bounding_box()
        start = time.monotonic()
        step = 0
        while time.monotonic() - start < 2.5:
            if step % 2:
                hub(page, 'triggerAction("strike")')
            else:
                page.mouse.click(box['x'] + box['width'] * (0.33 if step % 4 == 0 else 0.67),
                                 box['y'] + box['height'] * 0.48)
            step += 1
            time.sleep(0.11)
    else:
        for action in RUNTIME_ACTIONS[demo]:
            hub(page, action)
    return page.evaluate('window.auditPeak')


def paused_pixels(page, name, shots):
    stage = page.locator('#stage')
    hub(page, 'setPaused(true)')
    try:
        first = stage.screenshot()
        time.sleep(0.8)
        second = stage.screenshot()
        a = Image.open(io.BytesIO(first)).convert('RGB')
        b = Image.open(io.BytesIO(second)).convert('RGB')
        channels = ImageChops.difference(a, b).split()
        changed = ImageChops.lighter(ImageChops.lighter(channels[0], channels[1]), channels[2])
        if shots:
            a.save(os.path.join(shots, f'paused-{name}.png'))
        return a.width * a.height - changed.histogram()[0]
    finally:
        hub(page, 'setPaused(false)')


def check_runtime(page, shots):
    print('== runtime audit (idle max / 2.5s stress peak / changed pixels over 0.8s)')
    for demo in DEMOS:
        select_demo(page, demo, via_ui=False)
        page.mouse.move(5, 5)
        idle = max(page.evaluate('''() => new Promise(resolve => {
            const start = performance.now();
            const samples = [];
            function sample(now) {
                samples.push(window.__ANIM_HUB__.getStats().drawCalls);
                if (now - start >= 600) resolve(samples);
                else requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
        })'''))
        peak = runtime_peak(page, demo)

        if demo == 'cyber-dash-juice':
            wait_simulation(page, 0.6)
            hub(page, 'triggerAction("strike")')
            wait_simulation(page, 0.13)
            hub(page, 'triggerAction("spring-burst")')
            wait_simulation(page, 0.06)
        elif demo == 'spring-easing-lab':
            hub(page, 'triggerAction("kick")')
            time.sleep(0.25)
        elif demo == 'spline-boids-lab':
            hub(page, 'setParam("mode", "spline")')
            time.sleep(0.65)

        if demo == 'anime-impact-frames':
            hub(page, 'triggerAction("strike")')
            hold_demo_frame(page, 'demo._phase === 3')
        elif demo == 'screen-transition-gallery':
            hub(page, 'setParam("manualScrub", false)')
            hub(page, 'triggerAction("play")')
            hold_demo_frame(page, 'demo._running && demo._t >= 0.44')
        elif demo == 'arcane-missile-barrage':
            hub(page, 'triggerAction("replay")')
            hold_demo_frame(page, 'demo._liveMissiles > 0 && demo._time >= 0.2')

        if demo == 'elemental-spell-vfx':
            diffs = {}
            for preset in ('fireworks', 'tesla-arcs', 'rain-storm'):
                hub(page, f'setParam("preset", "{preset}")')
                hub(page, 'triggerAction("cast-burst")')
                wait_simulation(page, 0.13)
                diffs[preset] = paused_pixels(page, f'{demo}-{preset}', shots)
        else:
            diffs = {demo: paused_pixels(page, demo, shots)}
        print(f'  audit {demo}: idle={idle} peak={peak} pause={max(diffs.values())}')
        if demo != 'shader-vfx-lab':
            limit = DEMO_DC_LIMITS.get(demo, MAX_DRAW_CALLS)
            check(0 < idle <= limit and 0 < peak <= limit,
                  f'{demo}: idle and stress draw calls <= {limit} ({idle}, {peak})')
        if demo in REQUIRED_PAUSE:
            for name, pixels in diffs.items():
                check(pixels <= 50, f'{name}: Pause diff <= 50 px ({pixels} px)')


BALATRO_FLIGHT_JS = """() => {
    const hub = window.__ANIM_HUB__;
    const host = window.cc.director.getScene().getChildByName('Canvas').getChildByName('StageRoot')
        .getChildByName('DemoHost');
    const card = host.children[0].getChildByName('CardLayer').getChildByName('Card_4');
    const initialAngle = card.angle;
    const initialScale = card.scale.x;
    const initialPosition = card.position.clone();
    const start = performance.now();
    hub.triggerAction('play-best');
    return new Promise(resolve => {
        function sample(now) {
            const moved = Math.hypot(card.position.x - initialPosition.x, card.position.y - initialPosition.y);
            const rotated = Math.abs(card.angle - initialAngle) > 0.05;
            const scaled = Math.abs(card.scale.x - initialScale) > 0.005;
            if (moved > 20 && rotated && scaled) {
                hub.setPaused(true);
                resolve(true);
            } else if (now - start > 750) {
                resolve(false);
            } else {
                requestAnimationFrame(sample);
            }
        }
        requestAnimationFrame(sample);
    });
}"""


def check_balatro_flight(page, shots):
    hub(page, 'setParam("autoPlay", false)')
    hub(page, 'triggerAction("deal")')
    time.sleep(0.85)
    flight = page.evaluate(BALATRO_FLIGHT_JS)
    check(flight, 'balatro-card-hand: Bezier flight also changes angle and scale')
    if flight and shots:
        page.locator('#stage').screenshot(path=os.path.join(shots, 'balatro-card-flight.png'))
    # Cancel the flight mid-air, before resuming the clock.
    hub(page, 'triggerAction("deal")')
    hub(page, 'setPaused(false)')
    time.sleep(1.25)
    redealt = page.evaluate("""() => {
        const cc = window.cc;
        const root = cc.director.getScene().getChildByName('Canvas').getChildByName('StageRoot')
            .getChildByName('DemoHost').children[0];
        const cards = root.getChildByName('CardLayer').children.filter(card => card.name.startsWith('Card_'));
        const formula = root.getComponentsInChildren(cc.Label).find(label => label.string.startsWith('CHIPS '));
        return cards.length === 5 && formula?.string === 'CHIPS 0  ×  MULT x1' &&
            cards.every(card => card.active && card.getComponent('cc.UIOpacity')?.opacity === 255);
    }""")
    check(redealt, 'balatro-card-hand: Deal cancels scoring and fading for an in-flight card')


ACTIVE_DEMO_JS = """() => window.cc.director.getScene().getChildByName('Canvas')
    .getComponent('HubController')._current"""


def check_balatro_score(page):
    result = page.evaluate("""async () => {
        const hub = window.__ANIM_HUB__;
        const demo = (ACTIVE_DEMO)();
        const read = () => Number(demo._scoreLabel.string.replace(/[^0-9]/g, ''));
        const nextFrame = () => new Promise(requestAnimationFrame);
        const clock = () => window.cc.director.root.cumulativeTime;
        const scores = [];
        hub.replay();
        const start = clock();
        const deadline = performance.now() + 6000;
        hub.triggerAction('score-slam');
        while (clock() - start < 0.075 && performance.now() < deadline) {
            await nextFrame();
            scores.push(read());
        }
        const beforeSecond = read();
        hub.triggerAction('score-slam');
        do {
            await nextFrame();
            scores.push(read());
        } while (read() !== 200 && performance.now() < deadline);
        return { beforeSecond, final: read(), monotonic: scores.every((score, i) => i === 0 || score >= scores[i - 1]) };
    }""".replace('ACTIVE_DEMO', ACTIVE_DEMO_JS))
    check(0 < result['beforeSecond'] < 100 and result['final'] == 200 and result['monotonic'],
          f'balatro-card-hand: overlapping score slams roll monotonically to 200 ({result})')


def check_tesla_attachment(page, shots):
    hub(page, 'setParam("preset", "tesla-arcs")')
    wait_simulation(page, 0.12)
    hub(page, 'setPaused(true)')
    try:
        result = page.evaluate(f"""() => {{
            const demo = ({ACTIVE_DEMO_JS})();
            const gfx = demo._fxGfx;
            const lineTo = gfx.lineTo;
            const stroke = gfx.stroke;
            const endpoints = [];
            let last;
            gfx.lineTo = function (x, y) {{
                last = [x, y];
                lineTo.call(this, x, y);
            }};
            gfx.stroke = function () {{
                if (last) endpoints.push(last);
                last = undefined;
                stroke.call(this);
            }};
            try {{
                demo._orbX += 190;
                demo._orbY -= 50;
                demo._arcRefreshTimer = 0.045;
                demo.onUpdate(1 / 60);
                const orb = [demo._orbX, demo._orbY];
                return endpoints.slice(-4).map(([x, y]) => Math.hypot(x - orb[0], y - orb[1]));
            }} finally {{
                gfx.lineTo = lineTo;
                gfx.stroke = stroke;
            }}
        }}""")
        check(len(result) == 4 and max(result) < 1,
              f'elemental-spell-vfx: both Tesla arcs end at the moved orb ({[round(x, 2) for x in result]} px)')
        if shots:
            page.locator('#stage').screenshot(path=os.path.join(shots, 'elemental-tesla-attachment.png'))
    finally:
        hub(page, 'setPaused(false)')


def check_gacha_ssr(page, shots):
    hub(page, 'setParam("autoPull", false)')
    result = page.evaluate(f"""() => new Promise(resolve => {{
        const hub = window.__ANIM_HUB__;
        const demo = ({ACTIVE_DEMO_JS})();
        const deadline = performance.now() + 12000;
        hub.setParam('rarity', 'SSR');
        hub.triggerAction('pull-10');
        let peak = 0;
        function sample(now) {{
            const dc = hub.getStats().drawCalls;
            peak = Math.max(peak, dc);
            const revealed = demo._cards.filter(card => card.state === 'revealed' && card.rank === 2);
            if (revealed.length === 10 || now >= deadline) {{
                const materials = new Set(revealed.map(card => card.face.customMaterial));
                const sheen = materials.size === 1 && !materials.has(null);
                resolve({{ revealed: revealed.length, dc, peak, sheen }});
            }} else requestAnimationFrame(sample);
        }}
        requestAnimationFrame(sample);
    }})""")
    check(result['revealed'] == 10 and result['sheen'], 'gacha-card-reveal: all 10 SSR cards share the sheen material')
    check(0 < result['dc'] <= 8 and 0 < result['peak'] <= 8,
          f'gacha-card-reveal: SSR x10 draw calls <= 8 ({result["dc"]} revealed, {result["peak"]} peak)')
    if shots:
        wait_simulation(page, 0.3)
        page.screenshot(path=os.path.join(shots, 'gacha-10.png'))


TRANSITIONS = ('iris', 'diamond-grid', 'venetian-blinds', 'clock-wipe',
               'ink-blot', 'curtain', 'zelda-scroll', 'whip-pan')
FOREST_COLORS = {(129, 192, 179), (107, 157, 136), (72, 134, 110), (39, 94, 83)}
CITY_COLORS = {(32, 29, 75), (40, 32, 61), (48, 39, 90), (65, 48, 102)}


def hold_demo_frame(page, condition):
    page.wait_for_function(f"""() => {{
        const demo = ({ACTIVE_DEMO_JS})();
        if (!({condition})) return false;
        window.__ANIM_HUB__.setPaused(true);
        return true;
    }}""", timeout=10000)


def check_anime_impact(page, shots):
    select_demo(page, 'anime-impact-frames', via_ui=False)
    hub(page, 'setParam("invertStyle", "bw-invert")')
    hub(page, 'setParam("impactHold", 4)')
    hub(page, 'triggerAction("strike")')
    hold_demo_frame(page, 'demo._phase === 3')
    try:
        image = Image.open(io.BytesIO(page.locator('#GameCanvas').screenshot())).convert('RGB')
        total = image.width * image.height
        monochrome = sum(n for n, color in image.getcolors(total) if max(color) < 30 or min(color) > 230) / total
        check(monochrome > 0.6, f'anime-impact-frames: impact is {monochrome:.1%} near-black or near-white')
        if shots:
            image.save(os.path.join(shots, 'anime-impact-stress.png'))
    finally:
        hub(page, 'setPaused(false)')


def viewport_has_no_black_edge(image):
    width, height = image.size
    for x in range(2, width - 2, 4):
        if max(image.getpixel((x, 2))) < 5 or max(image.getpixel((x, height - 3))) < 5:
            return False
    for y in range(2, height - 2, 4):
        if max(image.getpixel((2, y))) < 5 or max(image.getpixel((width - 3, y))) < 5:
            return False
    return True


def scene_palette_ratios(image):
    total = image.width * image.height
    colors = image.getcolors(total)
    forest = sum(n for n, color in colors if color in FOREST_COLORS) / total
    city = sum(n for n, color in colors if color in CITY_COLORS) / total
    return forest, city


def check_transition_gallery(page, shots):
    select_demo(page, 'screen-transition-gallery', via_ui=False)
    for transition in TRANSITIONS:
        hub(page, f'setParam("transition", "{transition}")')
        hub(page, 'setParam("manualScrub", true)')
        hub(page, 'replay()')
        images = []
        dc = 0
        for progress in (0, 0.5, 1):
            hub(page, f'setParam("scrub", {progress})')
            canvas = page.locator('#GameCanvas').screenshot()
            image = Image.open(io.BytesIO(canvas)).convert('RGB')
            images.append(image)
            if progress == 0.5:
                dc = hub(page, 'getStats()')['drawCalls']
            if shots:
                image.save(os.path.join(shots, f'transition-{transition}-{progress:g}.png'))
        first_forest, first_city = scene_palette_ratios(images[0])
        last_forest, last_city = scene_palette_ratios(images[2])
        check(first_forest > 0.5 and first_city < 0.01 and last_city > 0.5 and last_forest < 0.01,
              f'{transition}: scrub endpoints move from forest to city')
        if transition != 'whip-pan':
            forest, city = scene_palette_ratios(images[1])
            check(forest > 0.01 and city > 0.01,
                  f'{transition}: midpoint shows both scenes ({forest:.1%} forest, {city:.1%} city)')
        check(0 < dc <= 20 and all(viewport_has_no_black_edge(image) for image in images),
              f'{transition}: midpoint draws {dc} calls and all frames cover the viewport')
    hub(page, 'setParam("manualScrub", false)')


def check_arcane_barrage(page, shots):
    select_demo(page, 'arcane-missile-barrage', via_ui=False)
    hub(page, 'setParam("missileCount", 24)')
    hub(page, 'triggerAction("barrage")')
    result = page.evaluate(f"""() => new Promise(resolve => {{
        const hub = window.__ANIM_HUB__;
        const demo = ({ACTIVE_DEMO_JS})();
        const deadline = performance.now() + 12000;
        const start = demo._time;
        let peak = 0;
        function sample(now) {{
            peak = Math.max(peak, hub.getStats().drawCalls);
            const saturated = demo._liveShards > 200 && demo._liveMissiles >= 24 && demo._bounceCount > 0;
            if (saturated || demo._time - start >= 4.6 || now >= deadline) {{
                hub.setPaused(true);
                resolve({{ peak, saturated, shards: demo._liveShards, peakShards: demo._peakShards, missiles: demo._liveMissiles,
                          hits: demo._hitCount, bounces: demo._bounceCount }});
            }} else requestAnimationFrame(sample);
        }}
        requestAnimationFrame(sample);
    }})""")
    try:
        check(0 < result['peak'] <= 10 and result['saturated'] and result['hits'] > 0,
              f'arcane-missile-barrage: hits, bouncing shards and <= 10 DC under load ({result})')
        if shots:
            page.locator('#stage').screenshot(path=os.path.join(shots, 'arcane-missile-stress.png'))
    finally:
        hub(page, 'setPaused(false)')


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
        check(ids == DEMOS, f'registry has {len(DEMOS)} demos {ids}')
        check(page.locator('.demo-item').count() == len(DEMOS), f'sidebar lists {len(DEMOS)} demos')
        check(page.locator('#pills button:disabled').count() == 0, 'all 8 category pills are enabled')
        check(f'{len(DEMOS)} demos · 8 categories' in page.locator('#demoCount').inner_text(), 'demoCount is dynamic')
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

        check_runtime(page, shots)

        # UI micro draw calls
        select_demo(page, 'ui-microinteractions')
        time.sleep(1.0)
        samples = []
        for _ in range(5):
            samples.append(hub(page, 'getStats()')['drawCalls'])
            time.sleep(0.3)
        samples.sort()
        dc = samples[len(samples) // 2]
        check(0 < dc <= MAX_DRAW_CALLS, f'ui-microinteractions draw calls {dc} <= {MAX_DRAW_CALLS} (samples {samples})')
        page.evaluate('window.__ANIM_HUB__.triggerAction("collect")')
        time.sleep(0.6)
        dc_coins = hub(page, 'getStats()')['drawCalls']
        check(dc_coins <= MAX_DRAW_CALLS, f'ui-microinteractions draw calls with coins flying {dc_coins} <= {MAX_DRAW_CALLS}')

        # Shader lab: mọi shader trong dropdown (50 + none), material load lười → chờ effect khớp
        select_demo(page, 'shader-vfx-lab')
        time.sleep(1.5)
        shader_ids = page.evaluate("() => Array.from(document.querySelector('#inspectorBody select').options).map((o) => o.value)")
        check(len(shader_ids) >= 51, f'shader-vfx-lab lists {len(shader_ids)} options (50 shaders + none)')
        bad = []
        for sh in shader_ids:
            page.locator('#inspectorBody select').first.select_option(sh)
            eff = None
            ok = False
            for _ in range(30):
                time.sleep(0.1)
                eff = page.evaluate(CARD_EFFECT_JS)
                ok = eff is None if sh == 'none' else (eff or '').endswith(sh)
                if ok:
                    break
            page.evaluate('window.__ANIM_HUB__.triggerAction("play-fx")')
            time.sleep(0.25)
            if not ok:
                bad.append(f'{sh}->{eff}')
            if shots:
                page.screenshot(path=os.path.join(shots, f'shader-{sh}.png'))
        check(not bad, f'shader-vfx-lab: every shader applies its effect ({len(shader_ids)} options, bad: {bad[:5]})')

        check_shader_lab_padding(page, shots)

        # Balatro Card Hand interactive + DC check
        select_demo(page, 'balatro-card-hand')
        page.evaluate('window.__ANIM_HUB__.triggerAction("deal")')
        time.sleep(0.5)
        page.evaluate('window.__ANIM_HUB__.triggerAction("play-best")')
        time.sleep(0.6)
        balatro_dc = hub(page, 'getStats()')['drawCalls']
        check(0 < balatro_dc <= MAX_DRAW_CALLS, f'balatro-card-hand draw calls {balatro_dc} <= {MAX_DRAW_CALLS}')
        check_balatro_flight(page, shots)
        check_balatro_score(page)

        # Spider Foot Stepper interactive check
        select_demo(page, 'spider-foot-stepper')
        page.evaluate('window.__ANIM_HUB__.setParam("legPairs", 4); window.__ANIM_HUB__.triggerAction("hop")')
        time.sleep(0.5)
        check(hub(page, 'getParamValues()')['legPairs'] == 4, 'spider-foot-stepper legPairs=4 applied')

        # New demo checks: Camera Director, Elemental Spellbook, Match-3, Spline & Boids
        select_demo(page, 'camera-director-lab')
        page.evaluate('window.__ANIM_HUB__.setParam("mode", "multi-target"); window.__ANIM_HUB__.triggerAction("recoil-kick"); window.__ANIM_HUB__.triggerAction("trigger-wipe")')
        time.sleep(0.45)
        cam_dc = hub(page, 'getStats()')['drawCalls']
        check(0 < cam_dc <= MAX_DRAW_CALLS and hub(page, 'getParamValues()')['mode'] == 'multi-target',
              f'camera-director-lab interactive + draw calls {cam_dc} <= {MAX_DRAW_CALLS}')

        select_demo(page, 'elemental-spell-vfx')
        page.evaluate('window.__ANIM_HUB__.setParam("preset", "portal-summon"); window.__ANIM_HUB__.triggerAction("cast-burst")')
        time.sleep(0.45)
        vfx_dc = hub(page, 'getStats()')['drawCalls']
        if shots:
            page.screenshot(path=os.path.join(shots, 'elemental-portal-summon.png'))
            for preset in ('rain-storm', 'campfire', 'fireworks', 'tesla-arcs'):
                page.evaluate(f'window.__ANIM_HUB__.setParam("preset", "{preset}"); window.__ANIM_HUB__.triggerAction("cast-burst")')
                time.sleep(1.2)
                page.screenshot(path=os.path.join(shots, f'elemental-{preset}.png'))
            page.evaluate('window.__ANIM_HUB__.setParam("preset", "portal-summon")')
        check(0 < vfx_dc <= MAX_DRAW_CALLS and hub(page, 'getParamValues()')['preset'] == 'portal-summon',
              f'elemental-spell-vfx interactive + draw calls {vfx_dc} <= {MAX_DRAW_CALLS}')

        check_tesla_attachment(page, shots)

        select_demo(page, 'match3-cascade-juice')
        page.evaluate('window.__ANIM_HUB__.triggerAction("auto-move")')
        time.sleep(0.45)
        page.evaluate('window.__ANIM_HUB__.triggerAction("bomb-blast")')
        time.sleep(0.45)
        m3_dc = hub(page, 'getStats()')['drawCalls']
        check(0 < m3_dc <= MAX_DRAW_CALLS, f'match3-cascade-juice interactive + draw calls {m3_dc} <= {MAX_DRAW_CALLS}')
        # Bomb bấm lúc board đang bận phải được xếp hàng và nổ → điểm > 0 (không bị nuốt)
        page.evaluate('window.__ANIM_HUB__.setParam("autoPlay", false); window.__ANIM_HUB__.triggerAction("shuffle"); window.__ANIM_HUB__.triggerAction("bomb-blast")')
        time.sleep(2.2)
        m3_score = page.evaluate("""() => {
            const root = window.cc.director.getScene().getChildByName('Canvas').getChildByName('StageRoot')
                .getChildByName('DemoHost').children[0];
            const labels = root.getComponentsInChildren(window.cc.Label).map((l) => l.string);
            const i = labels.indexOf('SCORE');
            return i >= 0 ? parseInt(String(labels[i + 1]).replace(/,/g, ''), 10) : -1;
        }""")
        check(m3_score > 0, f'match3-cascade-juice: queued bomb-blast scores points ({m3_score})')
        if shots:
            page.screenshot(path=os.path.join(shots, 'match3-bomb.png'))

        select_demo(page, 'spline-boids-lab')
        page.evaluate('window.__ANIM_HUB__.setParam("mode", "boids"); window.__ANIM_HUB__.setParam("boidCount", 110); window.__ANIM_HUB__.triggerAction("randomize")')
        time.sleep(0.45)
        boids_dc = hub(page, 'getStats()')['drawCalls']
        check(0 < boids_dc <= MAX_DRAW_CALLS and hub(page, 'getParamValues()')['mode'] == 'boids',
              f'spline-boids-lab interactive + draw calls {boids_dc} <= {MAX_DRAW_CALLS}')

        # Damage Numbers / Parry / Gacha: tương tác + draw call
        select_demo(page, 'damage-number-styles')
        page.evaluate('window.__ANIM_HUB__.setParam("style", "stack"); window.__ANIM_HUB__.triggerAction("flurry"); window.__ANIM_HUB__.triggerAction("crit-burst")')
        time.sleep(0.9)
        dn = hub(page, 'getStats()')['drawCalls']
        live = page.evaluate("""() => window.cc.director.getScene().getChildByName('Canvas').getChildByName('StageRoot')
            .getChildByName('DemoHost').children[0].getChildByName('NumberLayer').children.filter((n) => n.name === 'Dmg' && n.active).length""")
        check(0 < dn <= MAX_DRAW_CALLS and live > 3, f'damage-number-styles: {live} pooled numbers live, draw calls {dn} <= {MAX_DRAW_CALLS}')
        if shots:
            page.screenshot(path=os.path.join(shots, 'damage-numbers.png'))
        page.evaluate('window.__ANIM_HUB__.setParam("style", "sum"); window.__ANIM_HUB__.triggerAction("flurry")')
        time.sleep(1.0)
        if shots:
            page.screenshot(path=os.path.join(shots, 'damage-numbers-sum.png'))

        select_demo(page, 'parry-perfect-timing')
        page.evaluate('window.__ANIM_HUB__.setParam("botSkill", 1); window.__ANIM_HUB__.setParam("tempo", 2)')
        time.sleep(4.0)
        stats = page.evaluate("""() => window.cc.director.getScene().getChildByName('Canvas').getChildByName('StageRoot')
            .getChildByName('DemoHost').children[0].getChildByName('LabelLayer').children.map((n) => n.getComponent(window.cc.Label))
            .filter((l) => l && l.string.indexOf('PERFECT ') === 0).map((l) => l.string)[0] || ''""")
        pd = hub(page, 'getStats()')['drawCalls']
        resolved = sum(int(x) for x in __import__('re').findall(r'(?:PERFECT|BLOCK|MISS) (\d+)', stats))
        check(resolved >= 2 and 0 < pd <= MAX_DRAW_CALLS, f'parry-perfect-timing: bot resolved {resolved} attacks ({stats[:60]}), draw calls {pd}')
        if shots:
            page.screenshot(path=os.path.join(shots, 'parry.png'))

        select_demo(page, 'gacha-card-reveal')
        page.evaluate('window.__ANIM_HUB__.setParam("rarity", "UR"); window.__ANIM_HUB__.triggerAction("pull-1")')
        time.sleep(2.4)
        if shots:
            page.screenshot(path=os.path.join(shots, 'gacha-ur.png'))
        check_gacha_ssr(page, shots)

        check_anime_impact(page, shots)
        check_transition_gallery(page, shots)
        check_arcane_barrage(page, shots)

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

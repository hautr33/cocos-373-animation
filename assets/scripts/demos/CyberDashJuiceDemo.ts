import { Color, Graphics, Label, math, Node, NodePool, Sprite, Tween, tween, UIOpacity, UITransform, Vec3 } from 'cc';
import { damp, SecondOrderDynamics1D, triggerHitStop, tweenNumber, tweenQuadraticBezier } from '../core/AnimationUtils';
import { playImpact, playPop, playSlash } from '../core/SoundSynth';
import { CanvasAtlas, cssColor, roundRectPath } from '../hub/CanvasAtlas';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { hexColor, makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

const RAD_TO_DEG = 180 / Math.PI;
const CAPE_POINTS = 9;
const MAX_SLASH = 40;
const MAX_SHOCKWAVES = 10;
const SLASH_LIFE = 0.22;
const GHOST_LIFE = 0.22;
const MAX_GHOSTS = 8;
const SPARK_COLORS = [PALETTE.yellow, PALETTE.cyan, PALETTE.pink];

const JUICE_KEYS = ['anticipation', 'bezierArc', 'hitStop', 'cameraShake', 'ghostTrail', 'sparks', 'verletCape'];
const JUICE_LABELS = ['ANTICIPATION', 'BEZIER ARC', 'HIT-STOP', 'CAM SHAKE', 'GHOST TRAIL', 'SPARKS', 'VERLET CAPE'];

export const CYBER_DASH_META: DemoMeta = {
    id: 'cyber-dash-juice',
    title: 'Cyber Dash — Juice Switch',
    category: 'combat-juice',
    description:
        'Bật/tắt từng lớp Game Feel: anticipation, cung Bezier, hit-stop thật (scale dt), trauma shake, ghost trail, sparks và áo choàng Verlet. Tắt hết để thấy chuyển động thô.',
    tags: ['Hit-Stop', 'Trauma Shake', 'Bezier', 'NodePool', 'Verlet', 'Squash & Stretch'],
    sourcePath: 'assets/scripts/demos/CyberDashJuiceDemo.ts',
    skillRef: '.agents/skills/cocos-373-tween-and-juice/SKILL.md',
    params: [
        { type: 'action', key: 'strike', label: 'Trigger Strike', style: 'primary', group: 'Actions' },
        { type: 'action', key: 'spring-burst', label: 'Spring Burst', group: 'Actions' },
        { type: 'action', key: 'juice-on', label: 'All Juice ON', group: 'Actions' },
        { type: 'action', key: 'juice-off', label: 'All Juice OFF', style: 'danger', group: 'Actions' },
        { type: 'toggle', key: 'anticipation', label: 'Anticipation + Squash/Stretch', value: true, group: 'Juice Layers' },
        { type: 'toggle', key: 'bezierArc', label: 'Bezier Arc + expoOut', value: true, group: 'Juice Layers' },
        { type: 'toggle', key: 'hitStop', label: 'Hit-Stop (45ms)', value: true, group: 'Juice Layers' },
        { type: 'toggle', key: 'cameraShake', label: 'Camera Shake + Zoom Punch', value: true, group: 'Juice Layers' },
        { type: 'toggle', key: 'ghostTrail', label: 'Ghost Trail + Slash Ribbon', value: true, group: 'Juice Layers' },
        { type: 'toggle', key: 'sparks', label: 'Sparks + Shockwave + Crit Text', value: true, group: 'Juice Layers' },
        { type: 'toggle', key: 'verletCape', label: 'Verlet Cape', value: true, group: 'Juice Layers' },
        { type: 'toggle', key: 'autoDemo', label: 'Auto Demo', value: true, group: 'Playback' },
    ],
};

interface VerletPoint {
    x: number;
    y: number;
    ox: number;
    oy: number;
}

interface SlashSample {
    x: number;
    y: number;
    age: number;
}

interface Shockwave {
    active: boolean;
    x: number;
    y: number;
    r0: number;
    r1: number;
    life: number;
    maxLife: number;
    color: Color;
}

interface Ghost {
    node: Node;
    opacity: UIOpacity;
    life: number;
}

interface Spark {
    node: Node;
    opacity: UIOpacity;
    vx: number;
    vy: number;
    spin: number;
    life: number;
    maxLife: number;
}

/**
 * Demo #1 — Combat Juice (nâng cấp từ FirstAnimationDemo).
 * Mỗi lớp juice là một toggle độc lập; toàn bộ update(dt) Zero-GC (ring buffer + biến tạm).
 */
export class CyberDashJuiceDemo extends BaseAnimationDemo {
    public readonly meta = CYBER_DASH_META;

    private _shockGfx!: Graphics;
    private _slashGfx!: Graphics;
    private _capeGfx!: Graphics;
    private _heroRoot!: Node;
    private _heroVisual!: Node;
    private _orb!: Node;
    private _comboLabel!: Label;
    private _chips: Label[] = [];

    private _atlas!: CanvasAtlas;
    private _ghostLayer!: Node;
    private _sparkLayer!: Node;
    private _ghosts: Ghost[] = [];
    private _ghostCount = 0;
    private _ghostPool!: NodePool;
    private _sparkPool!: NodePool;
    private _textPool!: NodePool;

    private _dashing = false;
    private _dir = 1;
    private _combo = 0;
    private _autoTimer = 0.8;
    private _elapsed = 0;
    private _ghostTimer = 0;

    // Squash/Stretch layers
    private _crouch = { v: 0 };
    private _sq = 0;
    private _sqV = 0;
    private _baseSX = 1;
    private _baseSY = 1;
    private _lean = 0;
    private _lastPos = new Vec3();

    private _orbX!: SecondOrderDynamics1D;
    private _orbY!: SecondOrderDynamics1D;

    private _capePrevDt = 0;
    private _cape: VerletPoint[] = [];
    private _slash: SlashSample[] = [];
    private _slashCount = 0;
    private _left: { x: number; y: number }[] = [];
    private _right: { x: number; y: number }[] = [];
    private _waves: Shockwave[] = [];
    private _sparks: Spark[] = [];

    private _tmp = new Vec3();
    private _tmpColor = new Color();
    private _start = new Vec3();
    private _ctrl = new Vec3();
    private _end = new Vec3();

    protected onEnter(ctx: DemoContext): void {
        const root = this.root;
        this._ghostPool = this.createPool();
        this._sparkPool = this.createPool();
        this._textPool = this.createPool();
        this._capePrevDt = 0;
        this._atlas = new CanvasAtlas([
            {
                name: 'ghost', w: 72, h: 72,
                draw: (c, w, h) => {
                    c.beginPath();
                    c.rect(0, 0, w, h);
                    c.clip();
                    c.translate(w / 2, h / 2);
                    c.fillStyle = cssColor('#46dcff', 48 / 255);
                    c.beginPath();
                    c.arc(0, 0, 34, 0, Math.PI * 2);
                    c.fill();
                    c.fillStyle = cssColor('#2378d2', 160 / 255);
                    c.strokeStyle = cssColor('#46dcff', 200 / 255);
                    c.lineWidth = 3;
                    roundRectPath(c, -18, -22, 36, 44, 14);
                    c.fill();
                    c.stroke();
                    c.fillStyle = c.strokeStyle;
                    roundRectPath(c, -8, -13, 22, 9, 4);
                    c.fill();
                },
            },
            {
                name: 'spark', w: 16, h: 7,
                draw: (c, w, h) => {
                    c.beginPath();
                    c.rect(0, 0, w, h);
                    c.clip();
                    c.fillStyle = '#fff';
                    roundRectPath(c, 1, 1, 14, 5, 2);
                    c.fill();
                },
            },
        ]);

        const arena = makeGfx('Arena', root);
        arena.strokeColor = hexColor('#38b9ff', 60);
        arena.lineWidth = 2;
        arena.circle(0, -10, 175);
        arena.stroke();
        arena.strokeColor = hexColor('#ff6ea5', 40);
        arena.circle(0, -10, 250);
        arena.stroke();

        this._shockGfx = makeGfx('Shockwaves', root);
        this._slashGfx = makeGfx('Slash', root);
        this._capeGfx = makeGfx('Cape', root);

        this._ghostLayer = makeNode('GhostLayer', root);
        for (let i = 0; i < MAX_GHOSTS; i++) {
            const node = this.makeParticle('Ghost', 'ghost', 72, 72);
            this._ghosts.push({ node, opacity: node.getComponent(UIOpacity)!, life: 0 });
            this._ghostPool.put(node);
        }

        this._heroRoot = makeNode('HeroRoot', root, -160, -20);
        this._heroVisual = makeNode('HeroVisual', this._heroRoot);
        drawHero(this._heroVisual.addComponent(Graphics), PALETTE.cyan, hexColor('#102a4c'));
        this._lastPos.set(this._heroRoot.position);

        this._orb = makeNode('Orb', root, -210, 30);
        const og = this._orb.addComponent(Graphics);
        og.fillColor = hexColor('#ffd24b', 70);
        og.circle(0, 0, 18);
        og.fill();
        og.fillColor = hexColor('#ffe882');
        og.circle(0, 0, 9);
        og.fill();
        this._orbX = new SecondOrderDynamics1D(3.2, 0.45, 0.2, -210);
        this._orbY = new SecondOrderDynamics1D(3.2, 0.45, 0.2, 30);

        this._sparkLayer = makeNode('SparkLayer', root);

        // HUD
        this._comboLabel = makeLabel(root, 'STRIKES: 0', 22, PALETTE.yellow, 0, 270, { bold: true, dynamic: true });
        makeLabel(root, 'Tap / click anywhere to Dash Strike', 15, PALETTE.textDim, 0, 240);
        const chipsY = -290;
        const spacing = 128;
        for (let i = 0; i < JUICE_KEYS.length; i++) {
            const x = (i - (JUICE_KEYS.length - 1) / 2) * spacing;
            this._chips.push(makeLabel(root, JUICE_LABELS[i], 13, PALETTE.textDim, x, chipsY, { bold: true }));
        }
        this.refreshChips();

        // Pre-allocate buffers (Zero-GC trong update)
        const p = this._heroRoot.position;
        for (let i = 0; i < CAPE_POINTS; i++) {
            this._cape.push({ x: p.x - i * 10, y: p.y - i * 4, ox: p.x - i * 10, oy: p.y - i * 4 });
        }
        for (let i = 0; i < MAX_SLASH; i++) {
            this._slash.push({ x: 0, y: 0, age: 0 });
            this._left.push({ x: 0, y: 0 });
            this._right.push({ x: 0, y: 0 });
        }
        for (let i = 0; i < MAX_SHOCKWAVES; i++) {
            this._waves.push({ active: false, x: 0, y: 0, r0: 0, r1: 0, life: 0, maxLife: 1, color: new Color() });
        }
        this.delay(0.5, () => this.strike(170, 30));
    }

    // ------------------------------------------------------------------ Params & actions

    protected onParamChanged(key: string, _value: DemoParamValue): void {
        if (JUICE_KEYS.indexOf(key) >= 0) this.refreshChips();
        if (key === 'verletCape' && !this.bool('verletCape')) this._capeGfx.clear();
        if (key === 'autoDemo') this._autoTimer = 0.8;
    }

    protected onAction(id: string): void {
        if (id === 'strike') {
            const tx = this._heroRoot.position.x > 0 ? -170 - Math.random() * 120 : 170 + Math.random() * 120;
            this.strike(tx, (Math.random() * 2 - 1) * 110);
        } else if (id === 'spring-burst') {
            this.springBurst();
        } else if (id === 'juice-on' || id === 'juice-off') {
            const on = id === 'juice-on';
            for (const k of JUICE_KEYS) this.setParamFromDemo(k, on);
        }
    }

    protected onReplay(): void {
        this._capePrevDt = 0;
        for (const p of this._cape) {
            p.ox = p.x;
            p.oy = p.y;
        }
        this._combo = 0;
        this._comboLabel.string = 'STRIKES: 0';
        this.strike(this._heroRoot.position.x > 0 ? -180 : 180, 20);
    }

    public getCodeSnippet(): string {
        const on = (k: string) => fmtValue(this.bool(k));
        return [
            `// Cyber Dash juice config — Cocos Creator 3.7.3 (${this.meta.sourcePath})`,
            `import { triggerHitStop, tweenQuadraticBezier } from '../core/AnimationUtils';`,
            '',
            'const JUICE = {',
            `    anticipation: ${on('anticipation')}, // crouch 0.09s quadIn + squash spring khi tiếp đất`,
            `    bezierArc: ${on('bezierArc')},    // tweenQuadraticBezier 0.25s 'expoOut' (tắt: 0.3s 'linear')`,
            `    hitStop: ${on('hitStop')},      // triggerHitStop(45, 0.05) — scale dt tại director.tick`,
            `    cameraShake: ${on('cameraShake')},  // addTrauma(0.52) + zoomPunch(18)`,
            `    ghostTrail: ${on('ghostTrail')},   // NodePool ghost + slash ribbon ring buffer`,
            `    sparks: ${on('sparks')},       // shockwave + sparks + crit text (pooled)`,
            `    verletCape: ${on('verletCape')},   // Verlet ${CAPE_POINTS} điểm, dt clamp 0.05`,
            '};',
            '',
            'onImpact(x: number, y: number) {',
            '    if (JUICE.hitStop) triggerHitStop(45, 0.05);',
            '    if (JUICE.cameraShake) { fx.addTrauma(0.52); fx.zoomPunch(18); }',
            '    if (JUICE.sparks) { spawnWave(x, y); emitSparks(x, y, 16); }',
            '}',
        ].join('\n');
    }

    public onPointerDown(x: number, y: number): void {
        this.strike(math.clamp(x, -400, 400), math.clamp(y, -220, 210));
    }

    private refreshChips() {
        for (let i = 0; i < JUICE_KEYS.length; i++) {
            const on = this.bool(JUICE_KEYS[i]);
            this._chips[i].color = on ? PALETTE.cyan : hexColor('#4a5878');
        }
    }

    // ------------------------------------------------------------------ Strike

    private strike(tx: number, ty: number) {
        if (this._dashing || !this.alive) return;
        this._dashing = true;
        this._autoTimer = 2.4;

        this._start.set(this._heroRoot.position);
        const dx = tx - this._start.x;
        const dy = ty - this._start.y;
        this._dir = dx >= 0 ? 1 : -1;
        this._end.set(tx, ty, 0);

        const arc = this.bool('bezierArc');
        if (arc) {
            // Disney Arc: điểm điều khiển nhô cao/thấp tạo đường cong
            const lift = (dy >= 0 ? 1 : -1) * 75 + (Math.random() > 0.5 ? 55 : -55);
            this._ctrl.set((this._start.x + tx) * 0.5, (this._start.y + ty) * 0.5 + lift, 0);
        } else {
            this._ctrl.set((this._start.x + tx) * 0.5, (this._start.y + ty) * 0.5, 0);
        }
        const p0 = this._start.clone();
        const p1 = this._ctrl.clone();
        const p2 = this._end.clone();

        const launch = () => {
            if (!this.alive) return;
            this._crouch.v = 0;
            playSlash();
            this.trackProxyOwner(this._heroRoot);
            tweenQuadraticBezier(this._heroRoot, arc ? 0.25 : 0.3, p0, p1, p2, arc ? 'expoOut' : 'linear').then(() => {
                if (!this.alive) return;
                this._dashing = false;
                this.onImpact(p2.x, p2.y);
            });
        };

        if (this.bool('anticipation')) {
            this._crouch.v = 0;
            this.proxyTween(this._crouch, this._crouch, (tw) => tw.to(0.09, { v: 1 }, { easing: 'quadIn' })).then(launch);
        } else {
            launch();
        }
    }

    private onImpact(x: number, y: number) {
        playImpact();
        if (this.bool('hitStop')) triggerHitStop(45, 0.05);
        if (this.bool('cameraShake')) {
            this.ctx.fx.addTrauma(0.52);
            this.ctx.fx.zoomPunch(18);
        }
        if (this.bool('anticipation')) {
            this._sq = -0.28; // squash khi tiếp đất
            this._sqV = 0;
        }
        if (this.bool('sparks')) {
            this.spawnWave(x, y, 14, 125, 0.38, PALETTE.cyan);
            this.emitSparks(x, y, 16);
            this.spawnText(x, y + 36, `CRIT ${180 + Math.floor(Math.random() * 240)}!`);
        }
        const prev = this._combo++;
        this.trackProxyOwner(this._comboLabel);
        tweenNumber(this._comboLabel, prev, this._combo, 0.28, (v) => `STRIKES: ${v}`);
    }

    private springBurst() {
        const p = this._heroRoot.position;
        this._sqV += 7.5; // xung vận tốc cho lò xo squash
        playPop();
        if (this.bool('cameraShake')) {
            this.ctx.fx.addTrauma(0.42);
            this.ctx.fx.zoomPunch(14);
        }
        if (this.bool('sparks')) {
            this.spawnWave(p.x, p.y, 16, 155, 0.45, PALETTE.pink);
            this.emitSparks(p.x, p.y, 22);
            this.spawnText(p.x, p.y + 42, 'SPRING BURST!');
        }
    }

    // ------------------------------------------------------------------ Pooled VFX

    private spawnWave(x: number, y: number, r0: number, r1: number, life: number, color: Color) {
        for (const w of this._waves) {
            if (w.active) continue;
            w.active = true;
            w.x = x;
            w.y = y;
            w.r0 = r0;
            w.r1 = r1;
            w.life = 0;
            w.maxLife = life;
            w.color.set(color);
            return;
        }
    }

    private makeParticle(name: string, frame: string, width: number, height: number): Node {
        const node = new Node(name);
        node.layer = this.root.layer;
        node.addComponent(UITransform).setContentSize(width, height);
        const sprite = node.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.spriteFrame = this._atlas.get(frame);
        node.addComponent(UIOpacity);
        return node;
    }

    private spawnGhost(x: number, y: number) {
        const node = this._ghostPool.get();
        if (!node) return;
        const ghost = this._ghosts[this._ghostCount++];
        ghost.node = node;
        ghost.opacity = node.getComponent(UIOpacity)!;
        ghost.opacity.opacity = 160;
        ghost.life = 0;
        node.setParent(this._ghostLayer);
        node.setPosition(x, y, 0);
        node.setScale(this._heroVisual.scale);
        node.angle = this._heroVisual.angle;
    }

    private updateGhosts(dt: number) {
        for (let i = this._ghostCount - 1; i >= 0; i--) {
            const ghost = this._ghosts[i];
            ghost.life += dt;
            if (ghost.life >= GHOST_LIFE) {
                this._ghostPool.put(ghost.node);
                this._ghosts[i] = this._ghosts[--this._ghostCount];
                this._ghosts[this._ghostCount] = ghost;
            } else {
                const remaining = 1 - ghost.life / GHOST_LIFE;
                ghost.opacity.opacity = 160 * remaining * remaining;
            }
        }
    }

    private emitSparks(x: number, y: number, count: number) {
        for (let i = 0; i < count; i++) {
            const node = this._sparkPool.get() || this.makeParticle('Spark', 'spark', 16, 7);
            node.getComponent(Sprite)!.color = SPARK_COLORS[i % SPARK_COLORS.length];
            const op = node.getComponent(UIOpacity)!;
            op.opacity = 255;
            node.setParent(this._sparkLayer);
            node.setPosition(x, y, 0);
            const a = Math.random() * Math.PI * 2;
            const speed = 220 + Math.random() * 340;
            node.angle = a * RAD_TO_DEG;
            this._sparks.push({
                node,
                opacity: op,
                vx: Math.cos(a) * speed,
                vy: Math.sin(a) * speed + 90,
                spin: (Math.random() * 2 - 1) * 480,
                life: 0,
                maxLife: 0.34 + Math.random() * 0.24,
            });
        }
    }

    private spawnText(x: number, y: number, text: string) {
        let node = this._textPool.get();
        if (!node) {
            node = new Node('FloatText');
            node.layer = this.root.layer;
            const lbl = node.addComponent(Label);
            lbl.fontSize = 22;
            lbl.lineHeight = 26;
            lbl.isBold = true;
            lbl.cacheMode = Label.CacheMode.CHAR;
            node.addComponent(UIOpacity);
        }
        const lbl = node.getComponent(Label)!;
        const op = node.getComponent(UIOpacity)!;
        Tween.stopAllByTarget(node);
        Tween.stopAllByTarget(op);
        lbl.string = text;
        lbl.color = PALETTE.yellow;
        op.opacity = 255;
        node.setParent(this.root);
        node.setPosition(x, y, 0);
        node.setScale(0.3, 0.3, 1);
        const n = node;
        tween(n)
            .to(0.14, { scale: new Vec3(1.15, 1.15, 1) }, { easing: 'backOut' })
            .to(0.45, { position: new Vec3(x, y + 54, 0), scale: new Vec3(1, 1, 1) }, { easing: 'cubicOut' })
            .start();
        tween(op)
            .delay(0.28)
            .to(0.3, { opacity: 0 })
            .call(() => {
                if (!this.alive || !n.isValid) return;
                n.removeFromParent();
                this._textPool.put(n);
            })
            .start();
    }

    // ------------------------------------------------------------------ Frame loop (Zero-GC)

    protected onUpdate(dt: number): void {
        this._elapsed += dt;

        if (dt > 0 && this.bool('autoDemo') && !this._dashing) {
            this._autoTimer -= dt;
            if (this._autoTimer <= 0) {
                const nx = this._heroRoot.position.x > 0 ? -170 - Math.random() * 110 : 170 + Math.random() * 110;
                this.strike(nx, (Math.random() * 2 - 1) * 110);
            }
        }

        const hp = this._heroRoot.position;
        const vx = dt > 1e-5 ? (hp.x - this._lastPos.x) / dt : 0;
        const vy = dt > 1e-5 ? (hp.y - this._lastPos.y) / dt : 0;
        this._lastPos.set(hp);

        const juicy = this.bool('anticipation');
        let targetSX = 1;
        let targetSY = 1;
        let targetLean = 0;
        if (this._dashing && juicy) {
            const stretch = math.clamp01(Math.sqrt(vx * vx + vy * vy) / 1200) * 0.26;
            targetSX = 1 + stretch;
            targetSY = 1 / (1 + stretch);
            targetLean = math.clamp((-vx / 1400) * 18, -18, 18);
        } else if (!this._dashing) {
            const breathe = 1 + Math.sin(this._elapsed * 3.5) * 0.035;
            targetSX = 1 / breathe;
            targetSY = breathe;
        }
        this._baseSX = damp(this._baseSX, targetSX, 22, dt);
        this._baseSY = damp(this._baseSY, targetSY, 22, dt);
        this._lean = damp(this._lean, targetLean, 18, dt);

        // Lò xo squash (semi-implicit Euler, ổn định với dt ≤ 0.05)
        this._sqV += (-420 * this._sq - 14 * this._sqV) * dt;
        this._sq += this._sqV * dt;

        const c = this._crouch.v;
        const sx = this._dir * this._baseSX * (1 + 0.18 * c) * (1 - this._sq);
        const sy = this._baseSY * (1 - 0.22 * c) * (1 + this._sq);
        this._tmp.set(sx, sy, 1);
        this._heroVisual.setScale(this._tmp);
        this._heroVisual.angle = this._lean;

        this.updateGhosts(dt);
        if (dt > 0 && this._dashing && this.bool('ghostTrail')) {
            this._ghostTimer += dt;
            if (this._ghostTimer >= 0.03) {
                this._ghostTimer = 0;
                this.spawnGhost(hp.x, hp.y);
            }
            this.pushSlash(hp.x, hp.y);
        }

        // Orb lò xo bậc 2 quay quanh hero
        const ox = this._orbX.update(dt, hp.x - this._dir * 52 + Math.cos(this._elapsed * 2.4) * 18);
        const oy = this._orbY.update(dt, hp.y + 42 + Math.sin(this._elapsed * 3.6) * 14);
        this._tmp.set(ox, oy, 0);
        this._orb.setPosition(this._tmp);

        if (this.bool('verletCape')) this.updateCape(dt, hp.x - this._dir * 12, hp.y + 4);
        this.updateSlash(dt);
        this.updateWaves(dt);
        this.updateSparks(dt);
    }

    private pushSlash(x: number, y: number) {
        if (this._slashCount >= MAX_SLASH) {
            // Dịch trái 1 phần tử (in-place, không cấp phát)
            const first = this._slash[0];
            for (let i = 1; i < MAX_SLASH; i++) this._slash[i - 1] = this._slash[i];
            this._slash[MAX_SLASH - 1] = first;
            this._slashCount = MAX_SLASH - 1;
        }
        const s = this._slash[this._slashCount++];
        s.x = x;
        s.y = y;
        s.age = 0;
    }

    private updateCape(dt: number, ax: number, ay: number) {
        const pts = this._cape;
        if (dt > 0) this.stepCape(dt, ax, ay);
        const g = this._capeGfx;
        g.clear();
        for (let i = 0; i < pts.length - 1; i++) {
            const ratio = 1 - i / pts.length;
            this._tmpColor.set(255, Math.round(70 + ratio * 75), Math.round(130 + ratio * 40), 235);
            g.strokeColor = this._tmpColor;
            g.lineWidth = 4 + ratio * 10;
            g.moveTo(pts[i].x, pts[i].y);
            g.lineTo(pts[i + 1].x, pts[i + 1].y);
            g.stroke();
        }
    }

    private stepCape(dt: number, ax: number, ay: number) {
        const pts = this._cape;
        dt = Math.min(dt, 0.05);
        const dtSq = dt * dt;
        const velocityScale = (dt / (this._capePrevDt || dt)) * Math.pow(0.96, dt * 60);
        this._capePrevDt = dt;
        const wind = -this._dir * 180 + Math.sin(this._elapsed * 5.2) * 90;
        for (let i = 1; i < pts.length; i++) {
            const p = pts[i];
            const vx = (p.x - p.ox) * velocityScale;
            const vy = (p.y - p.oy) * velocityScale;
            p.ox = p.x;
            p.oy = p.y;
            p.x += vx + wind * dtSq;
            p.y += vy - 680 * dtSq;
        }
        const seg = 9.5;
        for (let iter = 0; iter < 5; iter++) {
            pts[0].x = ax;
            pts[0].y = ay;
            for (let i = 0; i < pts.length - 1; i++) {
                const a = pts[i];
                const b = pts[i + 1];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
                const diff = (seg - dist) / dist;
                if (i === 0) {
                    b.x += dx * diff;
                    b.y += dy * diff;
                } else {
                    a.x -= dx * diff * 0.5;
                    a.y -= dy * diff * 0.5;
                    b.x += dx * diff * 0.5;
                    b.y += dy * diff * 0.5;
                }
            }
        }
    }

    private updateSlash(dt: number) {
        // Lão hóa + loại mẫu hết hạn (in-place compaction)
        let w = 0;
        for (let i = 0; i < this._slashCount; i++) {
            const s = this._slash[i];
            s.age += dt;
            if (s.age < SLASH_LIFE) {
                if (w !== i) {
                    const tmp = this._slash[w];
                    this._slash[w] = s;
                    this._slash[i] = tmp;
                }
                w++;
            }
        }
        this._slashCount = w;

        const g = this._slashGfx;
        g.clear();
        const n = this._slashCount;
        if (n < 2) return;
        for (let i = 0; i < n; i++) {
            const cur = this._slash[i];
            const prev = this._slash[Math.max(0, i - 1)];
            const next = this._slash[Math.min(n - 1, i + 1)];
            let dx = next.x - prev.x;
            let dy = next.y - prev.y;
            const len = Math.sqrt(dx * dx + dy * dy) || 1;
            dx /= len;
            dy /= len;
            const halfW = 16 * (1 - cur.age / SLASH_LIFE);
            this._left[i].x = cur.x - dy * halfW;
            this._left[i].y = cur.y + dx * halfW;
            this._right[i].x = cur.x + dy * halfW;
            this._right[i].y = cur.y - dx * halfW;
        }
        this._tmpColor.set(80, 235, 255, 165);
        g.fillColor = this._tmpColor;
        g.moveTo(this._left[0].x, this._left[0].y);
        for (let i = 1; i < n; i++) g.lineTo(this._left[i].x, this._left[i].y);
        for (let i = n - 1; i >= 0; i--) g.lineTo(this._right[i].x, this._right[i].y);
        g.close();
        g.fill();
    }

    private updateWaves(dt: number) {
        const g = this._shockGfx;
        g.clear();
        for (const s of this._waves) {
            if (!s.active) continue;
            s.life += dt;
            if (s.life >= s.maxLife) {
                s.active = false;
                continue;
            }
            const t = s.life / s.maxLife;
            const eased = 1 - (1 - t) * (1 - t);
            this._tmpColor.set(s.color.r, s.color.g, s.color.b, Math.round(230 * (1 - t)));
            g.strokeColor = this._tmpColor;
            g.lineWidth = Math.max(1.5, 6 * (1 - t));
            g.circle(s.x, s.y, math.lerp(s.r0, s.r1, eased));
            g.stroke();
        }
    }

    private updateSparks(dt: number) {
        for (let i = this._sparks.length - 1; i >= 0; i--) {
            const s = this._sparks[i];
            s.life += dt;
            if (s.life >= s.maxLife || !s.node.isValid) {
                if (s.node.isValid) {
                    s.node.removeFromParent();
                    this._sparkPool.put(s.node);
                }
                // swap-remove: không cấp phát
                this._sparks[i] = this._sparks[this._sparks.length - 1];
                this._sparks.length--;
                continue;
            }
            s.vy -= 720 * dt;
            const p = s.node.position;
            this._tmp.set(p.x + s.vx * dt, p.y + s.vy * dt, 0);
            s.node.setPosition(this._tmp);
            s.node.angle += s.spin * dt;
            const t = s.life / s.maxLife;
            s.opacity.opacity = Math.round(255 * (1 - t * t));
        }
    }

    protected onExit(): void {
        // Node spark đang bay nằm trong root → hủy cùng root; chỉ cần xóa tham chiếu.
        this._sparks.length = 0;
        this._ghosts.length = 0;
        this._atlas.destroy();
        this._chips.length = 0;
    }
}

function drawHero(g: Graphics, glow: Color, body: Color) {
    g.clear();
    g.fillColor = new Color(glow.r, glow.g, glow.b, 48);
    g.circle(0, 0, 34);
    g.fill();
    g.fillColor = body;
    g.strokeColor = glow;
    g.lineWidth = 3;
    g.roundRect(-18, -22, 36, 44, 14);
    g.fill();
    g.stroke();
    g.fillColor = glow;
    g.roundRect(-8, 4, 22, 9, 4);
    g.fill();
}

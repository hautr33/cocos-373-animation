import { Color, Graphics, Label, Mask, Node, Sprite, UITransform, math } from 'cc';
import { SecondOrderDynamics1D } from '../core/AnimationUtils';
import { playPop, playWhoosh } from '../core/SoundSynth';
import { BaseAnimationDemo } from '../hub/BaseAnimationDemo';
import { CanvasAtlas } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta } from '../hub/DemoTypes';
import { hexColor, makeAtlasSprite, makeGfx, makeLabel, makeNode } from '../hub/StageKit';

const TRANSITIONS = [
    { value: 'iris', label: 'Iris' },
    { value: 'diamond-grid', label: 'Diamond Grid' },
    { value: 'venetian-blinds', label: 'Venetian Blinds' },
    { value: 'clock-wipe', label: 'Clock Wipe' },
    { value: 'ink-blot', label: 'Ink Blot' },
    { value: 'curtain', label: 'Curtain' },
    { value: 'zelda-scroll', label: 'Zelda Scroll' },
    { value: 'whip-pan', label: 'Whip Pan' },
];

export const SCREEN_TRANSITION_META: DemoMeta = {
    id: 'screen-transition-gallery',
    title: 'Screen Transition Gallery',
    category: 'camera-transitions',
    description: 'Chuyển cảnh giữa rừng ban ngày và thành phố neon. Chạy tự động hoặc kéo thanh tiến trình để xem từng khung.',
    tags: ['Graphics Stencil', 'Scrub', 'Iris', 'Camera Pan'],
    sourcePath: 'assets/scripts/demos/ScreenTransitionGalleryDemo.ts',
    skillRef: '.agents/skills/cocos-373-tween-and-juice/SKILL.md',
    params: [
        { type: 'action', key: 'play', label: 'Play Transition', style: 'primary', group: 'Gallery' },
        { type: 'action', key: 'next', label: 'Next Transition', group: 'Gallery' },
        { type: 'action', key: 'replay', label: 'Replay', group: 'Gallery' },
        { type: 'select', key: 'transition', label: 'Transition', value: 'iris', options: TRANSITIONS, group: 'Gallery' },
        { type: 'select', key: 'easing', label: 'Easing', value: 'quadInOut', options: [
            { value: 'linear', label: 'Linear' }, { value: 'quadInOut', label: 'Quad In/Out' },
            { value: 'expoInOut', label: 'Expo In/Out' }, { value: 'backOut', label: 'Back Out' },
        ], group: 'Timing' },
        { type: 'slider', key: 'duration', label: 'Duration', min: 0.3, max: 2.5, step: 0.05, value: 1.25, unit: 's', group: 'Timing' },
        { type: 'toggle', key: 'manualScrub', label: 'Manual Scrub', value: false, group: 'Timing' },
        { type: 'slider', key: 'scrub', label: 'Scrub', min: 0, max: 1, step: 0.01, value: 0, group: 'Timing',
            visibleWhen: { key: 'manualScrub', values: [true] } },
        { type: 'toggle', key: 'autoCycle', label: 'Cycle Transitions', value: false, group: 'Timing' },
    ],
};

const HALF_W = 1300;
const HALF_H = 900;
const TAU = Math.PI * 2;
const DAY_SKY = hexColor('#81c0b3');
const NIGHT_SKY = hexColor('#201d4b');
const CURTAIN_EDGE = hexColor('#e19872');
const CURTAIN_COLORS = [hexColor('#a33747'), hexColor('#631e3a'), hexColor('#86263c')];
const CREAM = hexColor('#fff1d1');
const STREAK = hexColor('#deedff');
const STREAK_COUNT = 24;

export class ScreenTransitionGalleryDemo extends BaseAnimationDemo {
    public readonly meta = SCREEN_TRANSITION_META;
    private _atlas!: CanvasAtlas;
    private _base!: Node;
    private _stencilNode!: Node;
    private _stencil!: Mask;
    private _maskGfx!: Graphics;
    private _unmasked!: Node;
    private _overlay!: Graphics;
    private _streakLayer!: Node;
    private readonly _scenes: Node[] = [];
    private readonly _clouds: Sprite[] = [];
    private readonly _streaks: Sprite[] = [];
    private _train!: Sprite;
    private _label!: Label;
    private _current = 0;
    private _running = false;
    private _t = 0;
    private _sceneTime = 0;
    private _autoClock = 0;
    private _centerX = 0;
    private _centerY = 0;
    private _curtainSpring = new SecondOrderDynamics1D(3.5, 0.38, 0.25);
    private _hem = 0;
    private _labelClock = 0;
    private _labelDirty = false;
    private readonly _tint = new Color();

    protected onEnter(_ctx: DemoContext): void {
        this._atlas = new CanvasAtlas([
            { name: 'cloud', w: 194, h: 56, draw: (c, w, h) => {
                c.beginPath(); c.rect(0, 0, w, h); c.clip();
                c.fillStyle = '#fff4d6';
                c.beginPath(); c.ellipse(95, 38, 92, 15, 0, 0, TAU);
                c.ellipse(84, 21, 42, 18, 0, 0, TAU); c.ellipse(139, 30, 31, 17, 0, 0, TAU); c.fill();
            } },
            { name: 'train', w: 192, h: 28, draw: (c, w, h) => {
                c.beginPath(); c.rect(0, 0, w, h); c.clip();
                c.fillStyle = '#e184ac'; c.fillRect(0, 0, w, h);
                c.fillStyle = '#292448'; c.fillRect(0, 21, w, 7);
                c.fillStyle = '#ffe3a1';
                for (let x = 8; x < w - 6; x += 24) c.fillRect(x, 5, 16, 10);
            } },
            { name: 'streak', w: 120, h: 8, draw: (c, w, h) => {
                c.beginPath(); c.rect(0, 0, w, h); c.clip();
                const gradient = c.createLinearGradient(0, 0, w, 0);
                gradient.addColorStop(0, 'rgba(255,255,255,0)');
                gradient.addColorStop(0.6, '#fff');
                gradient.addColorStop(1, 'rgba(255,255,255,0)');
                c.fillStyle = gradient; c.fillRect(0, 0, w, h);
            } },
        ]);
        this._base = makeNode('BaseScene', this.root);
        this._stencilNode = makeNode('GraphicsStencil', this.root);
        this._stencilNode.addComponent(UITransform).setContentSize(HALF_W * 2, HALF_H * 2);
        this._stencil = this._stencilNode.addComponent(Mask);
        this._stencil.type = Mask.Type.GRAPHICS_STENCIL;
        this._maskGfx = this._stencilNode.getComponent(Graphics)!;
        this._unmasked = makeNode('PanScene', this.root);
        this._scenes.push(this.makeForest(), this.makeCity());
        this._overlay = makeGfx('TransitionOverlay', this.root);
        this._streakLayer = makeNode('WhipStreaks', this.root);
        for (let i = 0; i < STREAK_COUNT; i++) {
            this._streaks.push(makeAtlasSprite('Streak', this._streakLayer, this._atlas.get('streak'), 770, 7));
        }
        const labels = makeNode('TransitionLabels', this.root);
        this._label = makeLabel(labels, '', 17, CREAM, 0, 265, { bold: true, dynamic: true });
        this.placeScenes();
        this.render();
        this.refreshLabel();
    }

    private makeForest(): Node {
        const scene = makeNode('DaylightForest', this._base);
        const g = makeGfx('ForestArt', scene);
        g.fillColor = DAY_SKY;
        g.rect(-HALF_W, -HALF_H, HALF_W * 2, HALF_H * 2); g.fill();
        g.fillColor = hexColor('#fff3b0');
        g.circle(-130, 144, 103); g.fill();
        for (let layer = 0; layer < 3; layer++) {
            g.fillColor = hexColor(layer === 0 ? '#6b9d88' : layer === 1 ? '#48866e' : '#275e53');
            g.moveTo(-HALF_W, -HALF_H);
            for (let x = -HALF_W; x <= HALF_W; x += 50) {
                g.lineTo(x, -40 - layer * 65 + Math.sin(x * 0.005 + layer * 1.8) * (75 - layer * 10));
            }
            g.lineTo(HALF_W, -HALF_H); g.close(); g.fill();
        }
        const trunks = hexColor('#354f48');
        const leaves = hexColor('#28574a');
        const highlights = hexColor('#427767');
        for (let i = 0; i < 26; i++) {
            const x = -1250 + i * 100;
            const y = -220 + Math.sin(i * 2.38) * 50;
            const h = 85 + Math.cos(i * 2.86) * 39;
            g.fillColor = trunks;
            g.rect(x - 5, y - 23, 10, h); g.fill();
            g.fillColor = leaves;
            for (let j = 0; j < 3; j++) {
                const b = y + 5 + j * h * 0.24;
                const w = h * (0.48 - j * 0.08);
                g.moveTo(x - w, b); g.lineTo(x + w, b); g.lineTo(x, b + h * 0.58); g.close();
            }
            g.fill();
            g.fillColor = highlights;
            g.moveTo(x, y + 12); g.lineTo(x + h * 0.43, y + 12); g.lineTo(x, y + h * 0.63); g.close(); g.fill();
        }
        for (let i = 0; i < 6; i++) {
            const cloud = makeAtlasSprite('Cloud', scene, this._atlas.get('cloud'), 155 + i * 12, 46, -1050 + i * 425, 187 + i % 2 * 45);
            cloud.color = hexColor('#fff7df', 155);
            this._clouds.push(cloud);
        }
        return scene;
    }

    private makeCity(): Node {
        const scene = makeNode('NeonCity', this._base);
        const g = makeGfx('CityArt', scene);
        g.fillColor = NIGHT_SKY;
        g.rect(-HALF_W, -HALF_H, HALF_W * 2, HALF_H * 2); g.fill();
        g.fillColor = hexColor('#fbabdb');
        g.circle(140, 145, 87); g.fill();
        g.fillColor = hexColor('#afa2ee');
        for (let i = 0; i < 65; i++) {
            g.circle(-1270 + i * 39, 112 + 195 * (0.5 + 0.5 * Math.sin(i * 9.47)), 1 + i % 3 * 0.5);
        }
        g.fill();
        const wall = hexColor('#30275a');
        const side = hexColor('#413066');
        const windows = hexColor('#fcb580');
        const neon = hexColor('#55dbdf');
        for (let i = 0; i < 36; i++) {
            const x = -1295 + i * 72;
            const h = 98 + 171 * (0.5 + 0.5 * Math.cos(i * 1.85));
            g.fillColor = wall;
            g.rect(x, -197, 64, h); g.fill();
            g.fillColor = side;
            g.rect(x, -197, 14, h); g.fill();
            g.fillColor = i % 3 ? windows : neon;
            for (let y = -170; y < -215 + h; y += 20) {
                for (let j = 0; j < 3; j++) {
                    if ((Math.round(y) + i + j) % 4 !== 0) g.rect(x + 25 + j * 11, y, 5, 7);
                }
            }
            g.fill();
            g.fillColor = neon;
            g.rect(x + 15, h - 199, 49, 2); g.fill();
        }
        g.fillColor = hexColor('#28203d');
        g.rect(-HALF_W, -HALF_H, HALF_W * 2, 714); g.fill();
        g.fillColor = hexColor('#654269');
        g.rect(-HALF_W, -145, HALF_W * 2, 8); g.fill();
        this._train = makeAtlasSprite('Train', scene, this._atlas.get('train'), 192, 28, -650, -125);
        return scene;
    }

    protected onAction(id: string): void {
        if (id === 'play') this.play();
        else if (id === 'next') { this.next(); this.play(); }
        else if (id === 'replay') this.onReplay();
    }

    public onPointerDown(x: number, y: number): void {
        this.onPointerMove(x, y, true);
        if (!this.bool('manualScrub')) this.play();
    }

    public onPointerMove(x: number, y: number, down: boolean): void {
        if (down && this.str('transition') === 'iris') {
            this._centerX = math.clamp(x, -480, 480);
            this._centerY = math.clamp(y, -320, 320);
        }
    }

    public onPointerUp(): void {}

    protected onParamChanged(key: string): void {
        if (key === 'manualScrub') {
            this._running = false;
            this._t = this.bool('manualScrub') ? this.num('scrub') : 0;
        }
        if (key === 'scrub' && this.bool('manualScrub')) this._t = this.num('scrub');
        if (key === 'transition') this.placeScenes();
        this.render();
        this.refreshLabel();
    }

    protected onReplay(): void {
        this._current = 0;
        this._sceneTime = this._autoClock = this._labelClock = 0;
        this._centerX = this._centerY = this._hem = 0;
        this._curtainSpring.reset(0);
        if (this.bool('manualScrub')) {
            this.setParamFromDemo('scrub', 0);
            this.placeScenes();
            this.render();
        } else this.play();
    }

    private next(): void {
        const selected = this.str('transition');
        for (let i = 0; i < TRANSITIONS.length; i++) {
            if (TRANSITIONS[i].value !== selected) continue;
            this.setParamFromDemo('transition', TRANSITIONS[(i + 1) % TRANSITIONS.length].value);
            break;
        }
    }

    private play(): void {
        if (this.bool('manualScrub')) this.setParamFromDemo('manualScrub', false);
        this._t = 0;
        this._running = true;
        this._autoClock = 0;
        this._curtainSpring.reset(0);
        this._hem = 0;
        this.placeScenes();
        this.refreshLabel();
        playWhoosh();
    }

    private placeScenes(): void {
        const mode = this.str('transition');
        const pan = mode === 'zelda-scroll' || mode === 'whip-pan';
        this._scenes[this._current].setParent(this._base);
        this._scenes[this._current].active = true;
        this._scenes[1 - this._current].setParent(pan ? this._unmasked : this._stencilNode);
        this._scenes[1 - this._current].active = true;
        this._stencil.inverted = mode === 'iris';
    }

    protected onUpdate(dt: number): void {
        if (dt > 0) {
            dt = Math.min(dt, 0.05);
            if (!this.bool('manualScrub')) {
                this._sceneTime += dt;
                this.updateScenery();
                if (this.bool('autoCycle')) this._autoClock += dt;
                if (this._running) this.advanceTransition(dt);
                if (this._autoClock >= 2.5 && !this._running) {
                    this.next();
                    this.play();
                }
            }
            this._labelClock += dt;
            if (this._labelClock >= 0.1 && this._labelDirty) this.refreshLabel();
        }
        this.render();
    }

    private updateScenery(): void {
        for (let i = 0; i < this._clouds.length; i++) {
            this._clouds[i].node.setPosition((-1050 + i * 425 + this._sceneTime * (15 + i % 3 * 4) + 1200) % 2400 - 1200, 187 + i % 2 * 45, 0);
        }
        this._train.node.setPosition((450 + this._sceneTime * 116) % 2200 - 1100, -125, 0);
    }

    private advanceTransition(dt: number): void {
        this._t = Math.min(1, this._t + dt / this.num('duration'));
        this._labelDirty = true;
        if (this.str('transition') === 'curtain') {
            this._hem = this._curtainSpring.update(dt, Math.sin(this._t * Math.PI) * 46);
        }
        if (this._t >= 1) {
            this._current = 1 - this._current;
            this._running = false;
            this._t = 0;
            this.placeScenes();
            this.refreshLabel(1);
            playPop();
        }
    }

    private refreshLabel(progress = this._t): void {
        this._labelClock = 0;
        this._labelDirty = false;
        const key = this.str('transition');
        let label = key;
        for (let i = 0; i < TRANSITIONS.length; i++) {
            if (TRANSITIONS[i].value === key) { label = TRANSITIONS[i].label; break; }
        }
        this._label.string = `${label}   /   ${this.str('easing')}   /   ${Math.round(progress * 100)}%`;
    }

    private render(): void {
        const mode = this.str('transition');
        const pan = mode === 'zelda-scroll' || mode === 'whip-pan';
        const p = this._t;
        const from = this._scenes[this._current];
        const to = this._scenes[1 - this._current];
        from.active = mode !== 'whip-pan' || p < 0.5;
        to.active = mode !== 'whip-pan' || p >= 0.5;
        from.setPosition(0, 0, 0);
        to.setPosition(0, 0, 0);
        this._base.active = p < 1;
        this._unmasked.active = pan && p > 0;
        this._stencilNode.active = !pan && p > 0;
        this._streakLayer.active = mode === 'whip-pan' && p > 0 && p < 1;
        this._overlay.clear();
        if (p <= 0) return;

        if (pan) {
            this.renderPan(mode, p, from, to);
            return;
        }
        const g = this._maskGfx;
        g.clear();
        if (p >= 1) {
            if (mode !== 'iris') {
                g.rect(-HALF_W, -HALF_H, HALF_W * 2, HALF_H * 2);
                g.fill();
            } else {
                // An inverted stencil still needs a submitted path.
                g.circle(-HALF_W + 2, -HALF_H + 2, 0.5);
                g.fill();
            }
            return;
        }

        // The two eased halves meet at 50% coverage, including when scrubbed backwards.
        const phase = p < 0.5 ? p * 2 : (1 - p) * 2;
        const eased = math.clamp01(ease(this.str('easing'), phase));
        const coverage = p < 0.5 ? eased * 0.5 : 1 - eased * 0.5;
        if (mode === 'iris') {
            const maxR = Math.hypot(HALF_W + Math.abs(this._centerX), HALF_H + Math.abs(this._centerY));
            const r = maxR * (1 - coverage) ** 2.6;
            g.circle(this._centerX, this._centerY, Math.max(1, r));
            this._overlay.strokeColor = CREAM;
            this._overlay.lineWidth = 2;
            this._overlay.circle(this._centerX, this._centerY, r);
            this._overlay.stroke();
        } else if (mode === 'diamond-grid') {
            this.drawDiamonds(g, coverage);
        } else if (mode === 'venetian-blinds') {
            for (let i = 0; i < 10; i++) {
                const y = -HALF_H + i * 180;
                g.rect(-HALF_W, y, HALF_W * 2, 180 * coverage);
            }
        } else if (mode === 'clock-wipe') {
            const a = Math.PI * 0.5;
            const n = Math.max(2, Math.ceil(coverage * 96));
            g.moveTo(0, 0);
            for (let i = 0; i <= n; i++) {
                const theta = a - i / n * TAU * coverage;
                g.lineTo(Math.cos(theta) * 1700, Math.sin(theta) * 1700);
            }
            g.close();
        } else if (mode === 'ink-blot') {
            this.drawInk(g, coverage);
        } else {
            const open = HALF_W * coverage ** 2.6;
            g.rect(-open, -HALF_H, open * 2, HALF_H * 2);
            this.drawCurtains(open, p);
        }
        g.fill();
    }

    private drawDiamonds(g: Graphics, coverage: number): void {
        for (let y = -HALF_H; y <= HALF_H + 120; y += 145) {
            for (let x = -HALF_W; x <= HALF_W + 120; x += 145) {
                const lag = ((x + HALF_W) / (HALF_W * 2) + (y + HALF_H) / (HALF_H * 2)) * 0.16;
                const size = 146 * math.clamp01((coverage - lag) / 0.68);
                if (size <= 0) continue;
                g.moveTo(x, y + size); g.lineTo(x + size, y);
                g.lineTo(x, y - size); g.lineTo(x - size, y); g.close();
                g.fill();
            }
        }
    }

    private drawInk(g: Graphics, coverage: number): void {
        for (let i = 0; i < 16; i++) {
            const x = (i % 4 - 1.5) * 442 + Math.sin(i * 7.1) * 65;
            const y = (Math.floor(i / 4) - 1.5) * 305 + Math.cos(i * 8.4) * 60;
            const r = math.clamp01((coverage - (i % 6) * 0.023) / 0.87) ** 2 * 775;
            if (r <= 0) continue;
            for (let j = 0; j < 22; j++) {
                const a = j * TAU / 22;
                const edge = r * (1 + 0.12 * Math.sin(a * 3 + i * 7) + 0.08 * Math.cos(a * 7 - i * 4));
                const px = x + Math.cos(a) * edge;
                const py = y + Math.sin(a) * edge;
                if (!j) g.moveTo(px, py); else g.lineTo(px, py);
            }
            g.close();
            g.fill();
        }
    }

    private drawCurtains(open: number, progress: number): void {
        const g = this._overlay;
        const width = HALF_W - open;
        const bounce = this.bool('manualScrub') ? Math.sin(progress * Math.PI) * 33 : this._hem;
        for (let side = -1; side <= 1; side += 2) {
            for (let i = 0; i < 10; i++) {
                const x0 = side * (open + i / 10 * width);
                const x1 = side * (open + (i + 1) / 10 * width);
                const y0 = -200 - Math.sin(i * 0.58) * 29 + bounce;
                const y1 = -200 - Math.sin((i + 1) * 0.58) * 29 + bounce;
                g.fillColor = CURTAIN_COLORS[i % CURTAIN_COLORS.length];
                g.moveTo(x0, HALF_H); g.lineTo(x0, y0);
                g.quadraticCurveTo((x0 + x1) * 0.5, Math.min(y0, y1) - 18, x1, y1);
                g.lineTo(x1, HALF_H); g.close(); g.fill();
            }
            g.strokeColor = CURTAIN_EDGE;
            g.lineWidth = 4;
            g.moveTo(side * open, HALF_H); g.lineTo(side * open, -200 + bounce); g.stroke();
        }
    }

    private renderPan(mode: string, p: number, from: Node, to: Node): void {
        if (mode === 'zelda-scroll') {
            const slide = ease('quadInOut', p) * HALF_W * 2;
            from.setPosition(-slide, 0, 0);
            to.setPosition(HALF_W * 2 - slide, 0, 0);
            return;
        }
        const amount = Math.sin(p * Math.PI) ** 3;
        from.setPosition(-amount * 630, 0, 0);
        to.setPosition(amount * 630, 0, 0);
        for (let i = 0; i < STREAK_COUNT; i++) {
            const line = this._streaks[i];
            const x = ((i * 471 + p * 6200) % 2400) - 1200;
            line.node.setPosition(x, (i - 11.5) * 32, 0);
            line.node.setScale(1 + 2 * amount, 1 + (i % 3) * 0.55, 1);
            line.color = this._tint.set(STREAK.r, STREAK.g, STREAK.b, amount * (85 + (i % 4) * 40));
        }
    }

    protected onExit(): void {
        this._atlas.destroy();
        this._scenes.length = this._clouds.length = this._streaks.length = 0;
    }

    public getCodeSnippet(): string {
        return [
            super.getCodeSnippet(),
            '',
            'mask.type = Mask.Type.GRAPHICS_STENCIL;',
            'const graphics = mask.node.getComponent(Graphics)!;',
            'if (dt > 0 && !params.manualScrub) t = Math.min(1, t + Math.min(dt, 0.05) / params.duration);',
            'const progress = params.manualScrub ? params.scrub : t;',
            'graphics.clear();',
            'drawTransitionStencil(graphics, params.transition, progress, params.easing);',
        ].join('\n');
    }
}

function ease(mode: string, t: number): number {
    if (t <= 0 || t >= 1) return t;
    if (mode === 'quadInOut') return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 * 0.5;
    if (mode === 'expoInOut') return t < 0.5 ? 2 ** (20 * t - 10) * 0.5 : (2 - 2 ** (-20 * t + 10)) * 0.5;
    if (mode === 'backOut') return 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
    return t;
}

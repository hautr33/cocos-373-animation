import { Color, Graphics, Label, math } from 'cc';
import { SecondOrderDynamics1D } from '../core/AnimationUtils';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { drawPanel, hexColor, makeGfx, makeLabel, PALETTE } from '../hub/StageKit';

const TRAIL_LEN = 120;
const TRAIL_STEP = 1 / 60;
const GRAPH_SAMPLES = 240;
const GRAPH_SECONDS = 2;

// Vùng Spring (nửa trên)
const AREA_X0 = -460;
const AREA_X1 = 150;
const AREA_Y0 = 20;
const AREA_Y1 = 300;

// Đồ thị step response
const GX = 180;
const GY = 40;
const GW = 280;
const GH = 220;

// Easing Racer (nửa dưới)
const LANE_TOP = -58;
const LANE_GAP = 44;
const TRACK_X0 = -300;
const TRACK_X1 = 330;

type EaseFn = (k: number) => number;

const EASINGS: { name: string; fn: EaseFn; color: Color }[] = [
    { name: 'linear', fn: (k) => k, color: hexColor('#8ea3c8') },
    { name: 'quadOut', fn: (k) => k * (2 - k), color: hexColor('#2ee6ff') },
    { name: 'cubicInOut', fn: (k) => (k < 0.5 ? 4 * k * k * k : (k - 1) * (2 * k - 2) * (2 * k - 2) + 1), color: hexColor('#9b7bff') },
    {
        name: 'backOut',
        fn: (k) => {
            const s = 1.70158;
            const t = k - 1;
            return t * t * ((s + 1) * t + s) + 1;
        },
        color: hexColor('#ffd65c'),
    },
    {
        name: 'elasticOut',
        fn: (k) => {
            if (k === 0) return 0;
            if (k === 1) return 1;
            const p = 0.4;
            return Math.pow(2, -10 * k) * Math.sin(((k - p / 4) * (2 * Math.PI)) / p) + 1;
        },
        color: hexColor('#ff5c9a'),
    },
    { name: 'bounceOut', fn: bounceOut, color: hexColor('#4be39a') },
];

function bounceOut(k: number): number {
    if (k < 1 / 2.75) return 7.5625 * k * k;
    if (k < 2 / 2.75) {
        k -= 1.5 / 2.75;
        return 7.5625 * k * k + 0.75;
    }
    if (k < 2.5 / 2.75) {
        k -= 2.25 / 2.75;
        return 7.5625 * k * k + 0.9375;
    }
    k -= 2.625 / 2.75;
    return 7.5625 * k * k + 0.984375;
}

const PRESETS: Record<string, [number, number, number]> = {
    'bouncy-ui': [4.5, 0.45, 0.5],
    'smooth-camera': [2.2, 1.0, 0.2],
    anticipation: [3.5, 0.6, -1.5],
    'heavy-follow': [1.2, 1.4, 0],
};

export const SPRING_EASING_META: DemoMeta = {
    id: 'spring-easing-lab',
    title: 'Spring & Easing Lab',
    category: 'procedural',
    description:
        'Nửa trên: Second-Order Spring (f, z, r) bám theo con trỏ kèm vệt quỹ đạo và đồ thị step response. Nửa dưới: Easing Racer — 6 easing chuẩn 3.7.3 chạy đua song song.',
    tags: ['Second-Order Dynamics', 'f/z/r', 'Easing', 'Frame-rate Independent'],
    sourcePath: 'assets/scripts/demos/SpringEasingLabDemo.ts',
    skillRef: '.agents/skills/cocos-373-procedural-motion/references/springs-and-damping.md',
    params: [
        {
            type: 'select',
            key: 'preset',
            label: 'Preset',
            value: 'bouncy-ui',
            group: 'Spring',
            options: [
                { value: 'bouncy-ui', label: 'Bouncy UI' },
                { value: 'smooth-camera', label: 'Smooth Camera' },
                { value: 'anticipation', label: 'Anticipation' },
                { value: 'heavy-follow', label: 'Heavy Follow' },
                { value: 'custom', label: 'Custom' },
            ],
        },
        { type: 'slider', key: 'f', label: 'f — Frequency', min: 0.5, max: 8, step: 0.1, value: 4.5, unit: 'Hz', group: 'Spring' },
        { type: 'slider', key: 'z', label: 'z — Damping', min: 0.05, max: 2, step: 0.01, value: 0.45, group: 'Spring' },
        { type: 'slider', key: 'r', label: 'r — Response', min: -2, max: 2, step: 0.05, value: 0.5, group: 'Spring' },
        { type: 'action', key: 'kick', label: 'Kick Target', group: 'Spring' },
        { type: 'slider', key: 'raceDuration', label: 'Race Duration', min: 0.4, max: 3, step: 0.1, value: 1.4, unit: 's', group: 'Easing Racer' },
        { type: 'toggle', key: 'loopRace', label: 'Loop Race', value: true, group: 'Easing Racer' },
        { type: 'action', key: 'race', label: 'Replay Race', style: 'primary', group: 'Easing Racer' },
    ],
};

/**
 * Demo #2 — Second-Order Spring playground + Easing Racer.
 * Trail dùng ring buffer Float32Array; đồ thị chỉ vẽ lại khi tham số đổi.
 */
export class SpringEasingLabDemo extends BaseAnimationDemo {
    public readonly meta = SPRING_EASING_META;

    private _springGfx!: Graphics;
    private _graphGfx!: Graphics;
    private _raceGfx!: Graphics;
    private _paramLabel!: Label;
    private _raceLabel!: Label;

    private _sx!: SecondOrderDynamics1D;
    private _sy!: SecondOrderDynamics1D;
    private _targetX = -150;
    private _targetY = 160;
    private _followX = -150;
    private _followY = 160;
    private _idle = 0;
    private _autoTimer = 0;

    private _trail = new Float32Array(TRAIL_LEN * 2);
    private _trailHead = 0;
    private _trailCount = 0;
    private _trailAccum = 0;

    private _raceT = 0;
    private _hold = 0;
    private _tmpColor = new Color();
    private _applyingPreset = false;

    protected onEnter(_ctx: DemoContext): void {
        const root = this.root;
        const statics = makeGfx('Statics', root);
        drawPanel(statics, AREA_X0, AREA_Y0, AREA_X1 - AREA_X0, AREA_Y1 - AREA_Y0, 16);
        drawPanel(statics, -470, -310, 940, 300, 16);
        makeLabel(root, 'SECOND-ORDER SPRING — move / drag inside', 14, PALETTE.textDim, (AREA_X0 + AREA_X1) / 2, AREA_Y1 - 16, { bold: true });
        makeLabel(root, 'EASING RACER', 14, PALETTE.textDim, -400, -24, { bold: true });
        this._raceLabel = makeLabel(root, '', 13, PALETTE.textDim, 380, -24, { dynamic: true });

        // Track tĩnh + preview curve từng easing
        statics.lineWidth = 2;
        for (let i = 0; i < EASINGS.length; i++) {
            const y = LANE_TOP - i * LANE_GAP;
            makeLabel(root, EASINGS[i].name, 15, EASINGS[i].color, -385, y, { bold: true });
            statics.strokeColor = hexColor('#2a3658');
            statics.moveTo(TRACK_X0, y);
            statics.lineTo(TRACK_X1, y);
            statics.stroke();
            statics.strokeColor = hexColor('#4a5878');
            statics.moveTo(TRACK_X1, y - 12);
            statics.lineTo(TRACK_X1, y + 12);
            statics.stroke();
            // mini curve
            const px = 380;
            const pw = 70;
            const ph = 30;
            statics.strokeColor = EASINGS[i].color;
            statics.lineWidth = 1.5;
            for (let s = 0; s <= 30; s++) {
                const k = s / 30;
                const vx = px + k * pw;
                const vy = y - ph / 2 + EASINGS[i].fn(k) * ph;
                if (s === 0) statics.moveTo(vx, vy);
                else statics.lineTo(vx, vy);
            }
            statics.stroke();
            statics.lineWidth = 2;
        }

        this._springGfx = makeGfx('Spring', root);
        this._graphGfx = makeGfx('Graph', root);
        this._raceGfx = makeGfx('Race', root);
        makeLabel(root, 'STEP RESPONSE', 13, PALETTE.textDim, GX + GW / 2, GY + GH + 18, { bold: true });
        this._paramLabel = makeLabel(root, '', 13, PALETTE.cyan, GX + GW / 2, GY - 16, { dynamic: true });

        this._sx = new SecondOrderDynamics1D(this.num('f'), this.num('z'), this.num('r'), this._followX);
        this._sy = new SecondOrderDynamics1D(this.num('f'), this.num('z'), this.num('r'), this._followY);
        this.applyPreset(this.str('preset'));
        this.redrawGraph();
        this.restartRace();
    }

    protected onParamChanged(key: string, value: DemoParamValue): void {
        if (key === 'preset') {
            this.applyPreset(String(value));
        } else if (key === 'f' || key === 'z' || key === 'r') {
            if (!this._applyingPreset && !this.isResettingParams && this.str('preset') !== 'custom') this.setParamFromDemo('preset', 'custom');
            this.updateSpringParams();
        } else if (key === 'raceDuration') {
            this.restartRace();
        }
    }

    protected onAction(id: string): void {
        if (id === 'race') this.restartRace();
        else if (id === 'kick') this.kickTarget();
    }

    public getCodeSnippet(): string {
        const f = this.num('f').toFixed(2);
        const z = this.num('z').toFixed(2);
        const r = this.num('r').toFixed(2);
        return [
            `// Second-Order Dynamics (preset: ${this.str('preset')}) — Cocos Creator 3.7.3`,
            `import { SecondOrderDynamics1D } from '../core/AnimationUtils';`,
            '',
            '// f = tần số (Hz), z = damping (0 = rung mãi, 1 = critical), r = response (<0 anticipation)',
            `private _sx = new SecondOrderDynamics1D(${f}, ${z}, ${r}, this.node.position.x);`,
            `private _sy = new SecondOrderDynamics1D(${f}, ${z}, ${r}, this.node.position.y);`,
            'private _tmp = new Vec3();',
            '',
            'update(dt: number) {',
            '    dt = Math.min(dt, 0.05); // chống nổ tích phân',
            '    this._tmp.set(this._sx.update(dt, target.x), this._sy.update(dt, target.y), 0);',
            '    this.node.setPosition(this._tmp); // Zero-GC',
            '}',
            '',
            `// Easing Racer: raceDuration = ${fmtValue(this.num('raceDuration'))}s, loop = ${fmtValue(this.bool('loopRace'))}`,
        ].join('\n');
    }

    protected onReplay(): void {
        this.restartRace();
        this.kickTarget();
    }

    public onPointerMove(x: number, y: number, _down: boolean): void {
        if (y < AREA_Y0 - 10) return;
        this._targetX = math.clamp(x, AREA_X0 + 20, AREA_X1 - 20);
        this._targetY = math.clamp(y, AREA_Y0 + 20, AREA_Y1 - 30);
        this._idle = 0;
    }

    public onPointerDown(x: number, y: number): void {
        this.onPointerMove(x, y, true);
    }

    private applyPreset(name: string) {
        const p = PRESETS[name];
        if (p) {
            this._applyingPreset = true;
            this.setParamFromDemo('f', p[0]);
            this.setParamFromDemo('z', p[1]);
            this.setParamFromDemo('r', p[2]);
            this._applyingPreset = false;
        }
        this.updateSpringParams();
    }

    private updateSpringParams() {
        const f = this.num('f');
        const z = this.num('z');
        const r = this.num('r');
        this._sx.setParams(f, z, r);
        this._sy.setParams(f, z, r);
        this._paramLabel.string = `f=${f.toFixed(1)}  z=${z.toFixed(2)}  r=${r.toFixed(2)}`;
        this.redrawGraph();
    }

    private kickTarget() {
        this._targetX = math.lerp(AREA_X0 + 40, AREA_X1 - 40, Math.random());
        this._targetY = math.lerp(AREA_Y0 + 40, AREA_Y1 - 50, Math.random());
        this._idle = 2.5; // để auto-target tiếp tục chạy
        this._autoTimer = 1.4;
    }

    private restartRace() {
        this._raceT = 0;
        this._hold = 0;
        if (this._raceLabel) this._raceLabel.string = 'racing…';
    }

    /** Mô phỏng step response 0 → 1 trong 2 giây (chỉ khi param đổi). */
    private redrawGraph() {
        const g = this._graphGfx;
        if (!g) return;
        g.clear();
        drawPanel(g, GX, GY, GW, GH, 12);
        const yMin = -0.6;
        const yMax = 1.8;
        const mapY = (v: number) => GY + ((math.clamp(v, yMin, yMax) - yMin) / (yMax - yMin)) * GH;
        // trục 0 và 1
        g.lineWidth = 1;
        g.strokeColor = hexColor('#4a5878');
        g.moveTo(GX + 8, mapY(0));
        g.lineTo(GX + GW - 8, mapY(0));
        g.stroke();
        g.strokeColor = hexColor('#4be39a', 160);
        for (let x = GX + 8; x < GX + GW - 8; x += 12) {
            g.moveTo(x, mapY(1));
            g.lineTo(Math.min(x + 6, GX + GW - 8), mapY(1));
        }
        g.stroke();

        const sim = new SecondOrderDynamics1D(this.num('f'), this.num('z'), this.num('r'), 0);
        const dt = GRAPH_SECONDS / GRAPH_SAMPLES;
        g.lineWidth = 2.5;
        g.strokeColor = PALETTE.cyan;
        for (let i = 0; i <= GRAPH_SAMPLES; i++) {
            const v = i === 0 ? 0 : sim.update(dt, 1);
            const x = GX + 8 + (i / GRAPH_SAMPLES) * (GW - 16);
            if (i === 0) g.moveTo(x, mapY(v));
            else g.lineTo(x, mapY(v));
        }
        g.stroke();
    }

    protected onUpdate(dt: number): void {
        // ---- Spring
        this._idle += dt;
        if (this._idle > 2.2) {
            this._autoTimer -= dt;
            if (this._autoTimer <= 0) {
                this._autoTimer = 1.4;
                this._targetX = math.lerp(AREA_X0 + 40, AREA_X1 - 40, Math.random());
                this._targetY = math.lerp(AREA_Y0 + 40, AREA_Y1 - 50, Math.random());
            }
        }
        const previousX = this._followX;
        const previousY = this._followY;
        this._followX = this._sx.update(dt, this._targetX);
        this._followY = this._sy.update(dt, this._targetY);

        if (dt > 0) {
            this._trailAccum += dt;
            while (this._trailAccum >= TRAIL_STEP) {
                this._trailAccum -= TRAIL_STEP;
                const fraction = 1 - this._trailAccum / dt;
                this._trail[this._trailHead * 2] = math.lerp(previousX, this._followX, fraction);
                this._trail[this._trailHead * 2 + 1] = math.lerp(previousY, this._followY, fraction);
                this._trailHead = (this._trailHead + 1) % TRAIL_LEN;
                if (this._trailCount < TRAIL_LEN) this._trailCount++;
            }
        }

        const g = this._springGfx;
        g.clear();
        // Vệt quỹ đạo: 6 dải alpha (6 lần stroke thay vì 120)
        const bands = 6;
        const perBand = Math.ceil(this._trailCount / bands);
        g.lineWidth = 3;
        for (let b = 0; b < bands; b++) {
            const from = b * perBand;
            const to = Math.min(this._trailCount - 1, from + perBand);
            if (to - from < 1) continue;
            this._tmpColor.set(46, 230, 255, Math.round(30 + (225 * (b + 1)) / bands));
            g.strokeColor = this._tmpColor;
            for (let i = from; i <= to; i++) {
                // i = 0 là điểm cũ nhất
                const idx = (this._trailHead - this._trailCount + i + TRAIL_LEN * 2) % TRAIL_LEN;
                const x = this._trail[idx * 2];
                const y = this._trail[idx * 2 + 1];
                if (i === from) g.moveTo(x, y);
                else g.lineTo(x, y);
            }
            g.stroke();
        }
        // lò xo nối target ↔ follower
        this._tmpColor.set(255, 214, 92, 120);
        g.strokeColor = this._tmpColor;
        g.lineWidth = 1.5;
        g.moveTo(this._targetX, this._targetY);
        g.lineTo(this._followX, this._followY);
        g.stroke();
        // target crosshair
        g.strokeColor = PALETTE.yellow;
        g.lineWidth = 2;
        g.circle(this._targetX, this._targetY, 10);
        g.moveTo(this._targetX - 16, this._targetY);
        g.lineTo(this._targetX + 16, this._targetY);
        g.moveTo(this._targetX, this._targetY - 16);
        g.lineTo(this._targetX, this._targetY + 16);
        g.stroke();
        // follower
        g.fillColor = PALETTE.cyan;
        g.circle(this._followX, this._followY, 16);
        g.fill();
        this._tmpColor.set(255, 255, 255, 220);
        g.fillColor = this._tmpColor;
        g.circle(this._followX - 5, this._followY + 5, 5);
        g.fill();

        // ---- Easing Racer
        const dur = this.num('raceDuration');
        if (this._raceT < dur) {
            this._raceT = Math.min(dur, this._raceT + dt);
            if (this._raceT >= dur) this._raceLabel.string = `finished in ${dur.toFixed(1)}s`;
        } else {
            this._hold += dt;
            if (this._hold > 0.9 && this.bool('loopRace')) this.restartRace();
        }
        const k = this._raceT / dur;
        const rg = this._raceGfx;
        rg.clear();
        for (let i = 0; i < EASINGS.length; i++) {
            const e = EASINGS[i];
            const y = LANE_TOP - i * LANE_GAP;
            // ghost dots phía sau
            for (let j = 5; j >= 1; j--) {
                const kk = Math.max(0, k - j * 0.035);
                const gx = TRACK_X0 + e.fn(kk) * (TRACK_X1 - TRACK_X0);
                this._tmpColor.set(e.color.r, e.color.g, e.color.b, Math.round(150 - j * 25));
                rg.fillColor = this._tmpColor;
                rg.circle(gx, y, 9 - j);
                rg.fill();
            }
            const x = TRACK_X0 + e.fn(k) * (TRACK_X1 - TRACK_X0);
            rg.fillColor = e.color;
            rg.circle(x, y, 11);
            rg.fill();
        }
    }
}

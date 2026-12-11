import { Color, Graphics, math } from 'cc';
import { damp, SecondOrderDynamics1D } from '../core/AnimationUtils';
import { playPop } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { makeGfx, makeLabel, PALETTE } from '../hub/StageKit';

export const SPIDER_FOOT_STEPPER_META: DemoMeta = {
    id: 'spider-foot-stepper',
    title: 'Procedural Spider-Bot (IK Gait)',
    category: 'procedural',
    description:
        'Robot nhiều chân bước tự động không dùng keyframe: mỗi chân kiểm tra ngưỡng stepThreshold, bước luân phiên theo nhịp đối xứng với quỹ đạo nâng parabol + Two-Bone Analytical IK + dust puff.',
    tags: ['Procedural Gait', 'Two-Bone IK', 'Foot Stepper', 'Spring Body', 'Zero-GC'],
    sourcePath: 'assets/scripts/demos/SpiderFootStepperDemo.ts',
    skillRef: '.agents/skills/cocos-373-procedural-motion/references/verlet-and-ik-2d.md',
    params: [
        { type: 'slider', key: 'legPairs', label: 'Leg Pairs', min: 2, max: 4, step: 1, value: 3, group: 'Rig & Gait', hint: '2 = 4 chân · 3 = 6 chân · 4 = 8 chân' },
        { type: 'slider', key: 'stepThreshold', label: 'Step Threshold', min: 30, max: 100, step: 2, value: 58, unit: 'px', group: 'Rig & Gait' },
        { type: 'slider', key: 'stepHeight', label: 'Step Lift', min: 10, max: 60, step: 2, value: 30, unit: 'px', group: 'Rig & Gait' },
        { type: 'slider', key: 'moveSpeed', label: 'Move Speed', min: 120, max: 420, step: 10, value: 240, unit: 'px/s', group: 'Movement' },
        { type: 'toggle', key: 'showGuides', label: 'Show Gait Targets', value: true, group: 'Display' },
        { type: 'toggle', key: 'autoWalk', label: 'Auto Patrol', value: true, group: 'Movement' },
        { type: 'action', key: 'hop', label: 'Body Hop', style: 'primary', group: 'Movement' },
    ],
};

const MAX_LEGS = 8;
const DUST_COUNT = 36;
const FEMUR = 68;
const TIBIA = 74;

/**
 * Demo #8 — Procedural Spider-Bot Gait (Two-Bone IK + Alternating Stepper).
 * Zero-GC trong update(dt): toàn bộ trạng thái chân & hạt bụi dùng TypedArray.
 */
export class SpiderFootStepperDemo extends BaseAnimationDemo {
    public readonly meta = SPIDER_FOOT_STEPPER_META;

    private _bgGfx!: Graphics;
    private _botGfx!: Graphics;

    private _bodyX = 0;
    private _bodyY = 0;
    private _heading = 0;
    private _targetX = 0;
    private _targetY = 0;
    private _pointerActive = false;
    private _idle = 3.0;
    private _time = 0;
    private _bodyBob = new SecondOrderDynamics1D(4.8, 0.45, 0.2, 0);
    private _bobTarget = 0;

    // Trạng thái tối đa 8 chân (TypedArray, Zero-GC)
    private _footX = new Float32Array(MAX_LEGS);
    private _footY = new Float32Array(MAX_LEGS);
    private _startX = new Float32Array(MAX_LEGS);
    private _startY = new Float32Array(MAX_LEGS);
    private _destX = new Float32Array(MAX_LEGS);
    private _destY = new Float32Array(MAX_LEGS);
    private _stepT = new Float32Array(MAX_LEGS);
    private _stepping = new Uint8Array(MAX_LEGS);
    private _idealX = new Float32Array(MAX_LEGS);
    private _idealY = new Float32Array(MAX_LEGS);
    private _hipX = new Float32Array(MAX_LEGS);
    private _hipY = new Float32Array(MAX_LEGS);

    // Dust puffs pool
    private _dx = new Float32Array(DUST_COUNT);
    private _dy = new Float32Array(DUST_COUNT);
    private _dr = new Float32Array(DUST_COUNT);
    private _dl = new Float32Array(DUST_COUNT);
    private _dustHead = 0;
    private _tmpColor = new Color();

    protected onEnter(_ctx: DemoContext): void {
        const root = this.root;
        this._bgGfx = makeGfx('Guides', root);
        this._botGfx = makeGfx('SpiderBot', root);
        makeLabel(root, 'Move pointer to steer spider-bot · alternating tripod gait + 2-Bone IK', 13, PALETTE.textDim, 0, -278, { dynamic: true });
        this.resetRig();
    }

    private resetRig() {
        this._bodyX = 0;
        this._bodyY = 0;
        this._heading = 0;
        this._targetX = 0;
        this._targetY = 0;
        this._bodyBob.reset(0);
        this._bobTarget = 0;
        this.computeIdealAnchors(0, 0);
        for (let i = 0; i < MAX_LEGS; i++) {
            this._footX[i] = this._idealX[i];
            this._footY[i] = this._idealY[i];
            this._stepping[i] = 0;
            this._stepT[i] = 0;
        }
        for (let i = 0; i < DUST_COUNT; i++) this._dl[i] = 0;
    }

    private computeIdealAnchors(vx: number, vy: number) {
        const pairs = Math.round(this.num('legPairs'));
        const cosH = Math.cos(this._heading);
        const sinH = Math.sin(this._heading);
        const rx = -sinH;
        const ry = cosH;

        for (let p = 0; p < pairs; p++) {
            const norm = pairs === 1 ? 0 : p / (pairs - 1) - 0.5;
            const fwdBody = -norm * 56;
            const fwdFoot = -norm * 136;
            const spread = 88 - Math.abs(norm) * 14;

            for (let side = 0; side < 2; side++) {
                const idx = p * 2 + side;
                const sgn = side === 0 ? 1 : -1;

                this._hipX[idx] = this._bodyX + cosH * fwdBody + rx * sgn * 22;
                this._hipY[idx] = this._bodyY + sinH * fwdBody + ry * sgn * 22;
                this._idealX[idx] = this._bodyX + cosH * fwdFoot + rx * sgn * spread + vx * 0.11;
                this._idealY[idx] = this._bodyY + sinH * fwdFoot + ry * sgn * spread + vy * 0.11;
            }
        }
    }

    private canStep(idx: number, totalLegs: number, dist: number, thresh: number): boolean {
        if (dist > thresh * 1.9) return true; // emergency catch-up khi rẽ gắt
        const pair = idx >> 1;
        const side = idx & 1;
        // Chân đối diện không bước cùng lúc
        const opp = pair * 2 + (1 - side);
        if (opp < totalLegs && this._stepping[opp]) return false;
        // Chân kế bên cùng phía không bước cùng lúc
        const prevSame = (pair - 1) * 2 + side;
        const nextSame = (pair + 1) * 2 + side;
        if (prevSame >= 0 && this._stepping[prevSame]) return false;
        if (nextSame < totalLegs && this._stepping[nextSame]) return false;
        return true;
    }

    private spawnDust(x: number, y: number) {
        const k = this._dustHead;
        this._dustHead = (k + 1) % DUST_COUNT;
        this._dx[k] = x + (Math.random() - 0.5) * 8;
        this._dy[k] = y + (Math.random() - 0.5) * 8;
        this._dr[k] = 5 + Math.random() * 5;
        this._dl[k] = 1;
    }

    public onPointerDown(x: number, y: number): void {
        this._pointerActive = true;
        this._idle = 0;
        this._targetX = math.clamp(x, -410, 410);
        this._targetY = math.clamp(y, -230, 230);
    }

    public onPointerMove(x: number, y: number, isDown: boolean): void {
        if (isDown || Math.hypot(x - this._targetX, y - this._targetY) > 6) {
            this._idle = 0;
            this._targetX = math.clamp(x, -410, 410);
            this._targetY = math.clamp(y, -230, 230);
        }
    }

    public onPointerUp(): void {
        this._pointerActive = false;
    }

    protected onParamChanged(key: string, _v: DemoParamValue): void {
        if (key === 'legPairs') this.resetRig();
    }

    protected onAction(id: string): void {
        if (id === 'hop') {
            this._bobTarget = 22;
            playPop();
        }
    }

    protected onReplay(): void {
        this.resetRig();
    }

    protected onUpdate(dt: number): void {
        this._time += dt;
        if (!this._pointerActive) this._idle += dt;

        if (this.bool('autoWalk') && this._idle > 2.0) {
            this._targetX = Math.sin(this._time * 0.75) * 270;
            this._targetY = Math.sin(this._time * 1.5) * 125;
        }

        const speed = this.num('moveSpeed');
        const dx = this._targetX - this._bodyX;
        const dy = this._targetY - this._bodyY;
        const dist = Math.hypot(dx, dy);
        let vx = 0;
        let vy = 0;

        if (dist > 4) {
            const stepMove = Math.min(dist, speed * dt);
            vx = (dx / dist) * (stepMove / Math.max(1e-5, dt));
            vy = (dy / dist) * (stepMove / Math.max(1e-5, dt));
            this._bodyX += (dx / dist) * stepMove;
            this._bodyY += (dy / dist) * stepMove;

            const desiredAng = Math.atan2(dy, dx);
            const angDiff = Math.atan2(Math.sin(desiredAng - this._heading), Math.cos(desiredAng - this._heading));
            this._heading += angDiff * (1 - Math.exp(-8 * dt));
        }

        this._bobTarget = damp(this._bobTarget, 0, 12, dt);
        const bobOffset = this._bodyBob.update(dt, this._bobTarget);

        const pairs = Math.round(this.num('legPairs'));
        const totalLegs = pairs * 2;
        const thresh = this.num('stepThreshold');
        const liftH = this.num('stepHeight');

        this.computeIdealAnchors(vx, vy);

        for (let i = 0; i < totalLegs; i++) {
            if (this._stepping[i]) {
                this._stepT[i] = Math.min(1, this._stepT[i] + dt / 0.14);
                const t = this._stepT[i];
                const arc = Math.sin(t * Math.PI) * liftH;
                this._footX[i] = math.lerp(this._startX[i], this._destX[i], t);
                this._footY[i] = math.lerp(this._startY[i], this._destY[i], t) + arc;
                if (t >= 1) {
                    this._stepping[i] = 0;
                    this._footX[i] = this._destX[i];
                    this._footY[i] = this._destY[i];
                    this.spawnDust(this._footX[i], this._footY[i]);
                    this._bobTarget = -5;
                    playPop();
                }
            } else {
                const d = Math.hypot(this._idealX[i] - this._footX[i], this._idealY[i] - this._footY[i]);
                if (d > thresh && this.canStep(i, totalLegs, d, thresh)) {
                    this._stepping[i] = 1;
                    this._stepT[i] = 0;
                    this._startX[i] = this._footX[i];
                    this._startY[i] = this._footY[i];
                    this._destX[i] = this._idealX[i] + vx * 0.08;
                    this._destY[i] = this._idealY[i] + vy * 0.08;
                }
            }
        }

        this.renderScene(totalLegs, thresh, bobOffset, dt);
    }

    private renderScene(totalLegs: number, thresh: number, bobOffset: number, dt: number) {
        const bg = this._bgGfx;
        bg.clear();

        if (this.bool('showGuides')) {
            this._tmpColor.set(46, 230, 255, 45);
            bg.strokeColor = this._tmpColor;
            bg.lineWidth = 1.2;
            for (let i = 0; i < totalLegs; i++) {
                bg.circle(this._idealX[i], this._idealY[i], thresh);
            }
            bg.stroke();

            bg.strokeColor = PALETTE.yellow;
            bg.lineWidth = 1.5;
            bg.circle(this._targetX, this._targetY, 10);
            bg.moveTo(this._targetX - 16, this._targetY);
            bg.lineTo(this._targetX + 16, this._targetY);
            bg.moveTo(this._targetX, this._targetY - 16);
            bg.lineTo(this._targetX, this._targetY + 16);
            bg.stroke();
        }

        // Dust puffs
        for (let i = 0; i < DUST_COUNT; i++) {
            const l = this._dl[i];
            if (l <= 0) continue;
            this._dl[i] = Math.max(0, l - dt * 2.4);
            this._tmpColor.set(142, 163, 200, Math.round(130 * this._dl[i]));
            bg.fillColor = this._tmpColor;
            bg.circle(this._dx[i], this._dy[i], this._dr[i] * (1.5 - 0.5 * this._dl[i]));
            bg.fill();
        }

        const g = this._botGfx;
        g.clear();

        // Shadow dưới thân
        this._tmpColor.set(0, 0, 0, 95);
        g.fillColor = this._tmpColor;
        g.ellipse(this._bodyX, this._bodyY - 10, 32, 18);
        g.fill();

        const bx = this._bodyX;
        const by = this._bodyY + bobOffset;

        // Vẽ từng chân bằng Two-Bone Analytical IK
        for (let i = 0; i < totalLegs; i++) {
            const hx = this._hipX[i];
            const hy = this._hipY[i] + bobOffset;
            const fx = this._footX[i];
            const fy = this._footY[i];

            const dx = fx - hx;
            const dy = fy - hy;
            const rawD = Math.hypot(dx, dy);
            const d = math.clamp(rawD, Math.abs(FEMUR - TIBIA) + 1, FEMUR + TIBIA - 0.5);
            const base = Math.atan2(dy, dx);
            const cosA = math.clamp((FEMUR * FEMUR + d * d - TIBIA * TIBIA) / (2 * FEMUR * d), -1, 1);
            const side = i & 1 ? -1 : 1;
            const kneeAng = base + side * Math.acos(cosA);
            const kx = hx + Math.cos(kneeAng) * FEMUR;
            const ky = hy + Math.sin(kneeAng) * FEMUR;

            g.strokeColor = this._stepping[i] ? PALETTE.pink : PALETTE.cyan;
            g.lineWidth = 7;
            g.moveTo(hx, hy);
            g.lineTo(kx, ky);
            g.stroke();

            g.strokeColor = PALETTE.text;
            g.lineWidth = 4.5;
            g.moveTo(kx, ky);
            g.lineTo(fx, fy);
            g.stroke();

            // Khớp gối & bàn chân
            g.fillColor = PALETTE.bg;
            g.strokeColor = PALETTE.cyan;
            g.lineWidth = 2;
            g.circle(kx, ky, 5);
            g.fill();
            g.stroke();

            g.fillColor = this._stepping[i] ? PALETTE.yellow : PALETTE.cyan;
            g.circle(fx, fy, this._stepping[i] ? 6 : 4.5);
            g.fill();
        }

        // Thân Spider-Bot xoay theo heading
        const cosH = Math.cos(this._heading);
        const sinH = Math.sin(this._heading);
        g.fillColor = PALETTE.panel;
        g.strokeColor = PALETTE.cyan;
        g.lineWidth = 3;
        g.circle(bx, by, 26);
        g.fill();
        g.stroke();

        // Lõi năng lượng + mắt định hướng
        g.fillColor = PALETTE.pink;
        g.circle(bx - cosH * 6, by - sinH * 6, 8);
        g.fill();

        g.fillColor = PALETTE.yellow;
        const eyeFwd = 17;
        const eyeSide = 7;
        g.circle(bx + cosH * eyeFwd - sinH * eyeSide, by + sinH * eyeFwd + cosH * eyeSide, 4);
        g.circle(bx + cosH * eyeFwd + sinH * eyeSide, by + sinH * eyeFwd - cosH * eyeSide, 4);
        g.fill();
    }

    public getCodeSnippet(): string {
        return [
            `// Procedural Foot Stepper + Two-Bone IK — Cocos 3.7.3 (${this.meta.sourcePath})`,
            `const LEG_PAIRS = ${Math.round(this.num('legPairs'))};`,
            `const STEP_THRESHOLD = ${fmtValue(this.num('stepThreshold'))};`,
            `const STEP_HEIGHT = ${fmtValue(this.num('stepHeight'))};`,
            '',
            'const dist = Math.hypot(idealX[i] - footX[i], idealY[i] - footY[i]);',
            'if (dist > STEP_THRESHOLD && canStep(i)) {',
            '    stepping[i] = 1; stepT[i] = 0;',
            '    destX[i] = idealX[i] + vx * 0.08;',
            '    destY[i] = idealY[i] + vy * 0.08;',
            '}',
            'if (stepping[i]) {',
            '    stepT[i] = Math.min(1, stepT[i] + dt / 0.14);',
            '    const arc = Math.sin(stepT[i] * Math.PI) * STEP_HEIGHT;',
            '    footX[i] = lerp(startX[i], destX[i], stepT[i]);',
            '    footY[i] = lerp(startY[i], destY[i], stepT[i]) + arc;',
            '}',
        ].join('\n');
    }
}

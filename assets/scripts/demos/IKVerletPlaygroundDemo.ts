import { Color, Graphics, Label, math } from 'cc';
import { damp } from '../core/AnimationUtils';
import { BaseAnimationDemo } from '../hub/BaseAnimationDemo';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { hexColor, makeGfx, makeLabel, PALETTE } from '../hub/StageKit';

const MAX_FABRIK = 25;
const MAX_SNAKE = 60;
const MAX_ROPE = 50;
const DEG_TO_RAD = Math.PI / 180;

export const IK_VERLET_META: DemoMeta = {
    id: 'ik-verlet-playground',
    title: 'IK & Verlet Playground',
    category: 'procedural',
    description:
        'Procedural kinematics thuần toán: Two-Bone IK (định lý cosin) & FABRIK đa khớp với theo chuột, rắn FollowChain giới hạn góc gập, và dây/áo choàng Verlet kéo thả có trọng lực + gió.',
    tags: ['Two-Bone IK', 'FABRIK', 'Follow Chain', 'Verlet', 'Zero-GC'],
    sourcePath: 'assets/scripts/demos/IKVerletPlaygroundDemo.ts',
    skillRef: '.agents/skills/cocos-373-procedural-motion/references/verlet-and-ik-2d.md',
    params: [
        {
            type: 'select',
            key: 'mode',
            label: 'Mode',
            value: 'ik-arm',
            group: 'Mode',
            options: [
                { value: 'ik-arm', label: 'Two-Bone IK & FABRIK Arm' },
                { value: 'snake', label: 'FollowChain Snake' },
                { value: 'verlet', label: 'Verlet Cape / Rope' },
            ],
        },
        { type: 'slider', key: 'segments', label: 'Segments', min: 3, max: 24, step: 1, value: 8, group: 'Chain' },
        { type: 'slider', key: 'maxBendDeg', label: 'Max Bend', min: 5, max: 90, step: 1, value: 28, unit: '°', group: 'Chain', visibleWhen: { key: 'mode', values: ['snake'] } },
        { type: 'slider', key: 'gravity', label: 'Gravity', min: 0, max: 2000, step: 10, value: 900, group: 'Physics', visibleWhen: { key: 'mode', values: ['verlet'] } },
        { type: 'slider', key: 'wind', label: 'Wind', min: -800, max: 800, step: 10, value: 160, group: 'Physics', visibleWhen: { key: 'mode', values: ['verlet'] } },
        { type: 'toggle', key: 'showJoints', label: 'Show Joints', value: true, group: 'Display' },
        { type: 'action', key: 'reset', label: 'Reset Chain', group: 'Display' },
    ],
};

/**
 * Demo #3 — Procedural Kinematics. Mọi buffer cấp phát trước với kích thước tối đa,
 * update(dt) không tạo object mới.
 */
export class IKVerletPlaygroundDemo extends BaseAnimationDemo {
    public readonly meta = IK_VERLET_META;

    private _g!: Graphics;
    private _labels: Label[] = [];
    private _modeLabel!: Label;

    private _pointerX = 0;
    private _pointerY = 0;
    private _targetX = 0;
    private _targetY = 0;
    private _idle = 10;
    private _time = 0;
    private _down = false;

    // FABRIK
    private _fx = new Float64Array(MAX_FABRIK);
    private _fy = new Float64Array(MAX_FABRIK);
    private _fCount = 0;
    private _fLen = 0;

    // Snake
    private _sx = new Float64Array(MAX_SNAKE);
    private _sy = new Float64Array(MAX_SNAKE);
    private _sCount = 0;
    private _heading = 0;

    // Verlet: cape (0) + rope (1)
    private _cx = new Float64Array(MAX_ROPE);
    private _cy = new Float64Array(MAX_ROPE);
    private _cox = new Float64Array(MAX_ROPE);
    private _coy = new Float64Array(MAX_ROPE);
    private _rx = new Float64Array(MAX_ROPE);
    private _ry = new Float64Array(MAX_ROPE);
    private _rox = new Float64Array(MAX_ROPE);
    private _roy = new Float64Array(MAX_ROPE);
    private _vCount = 0;
    private _verletPrevDt = 0;
    private _capeAX = -140;
    private _capeAY = 200;
    private _grabRope = -1;

    private _tmpColor = new Color();

    protected onEnter(_ctx: DemoContext): void {
        this._g = makeGfx('Kinematics', this.root);
        this._modeLabel = makeLabel(this.root, '', 15, PALETTE.textDim, 0, 290, { bold: true });
        this._labels.push(makeLabel(this.root, 'TWO-BONE IK', 14, PALETTE.cyan, -250, -270, { bold: true }));
        this._labels.push(makeLabel(this.root, 'FABRIK', 14, PALETTE.pink, 230, -270, { bold: true }));
        this.resetAll();
    }

    protected onParamChanged(key: string, _v: DemoParamValue): void {
        if (key === 'mode' || key === 'segments') this.resetAll();
    }

    protected onAction(id: string): void {
        if (id === 'reset') this.resetAll();
    }

    public getCodeSnippet(): string {
        const mode = this.str('mode');
        const seg = Math.round(this.num('segments'));
        const head = [`// ${this.meta.title} — mode '${mode}' — Cocos Creator 3.7.3 (${this.meta.sourcePath})`, `const SEGMENTS = ${seg};`];
        if (mode === 'verlet') {
            return head.concat([
                `const GRAVITY = ${Math.round(this.num('gravity'))}; // px/s²`,
                `const WIND = ${Math.round(this.num('wind'))};`,
                'const px = new Float64Array(SEGMENTS), py = new Float64Array(SEGMENTS);',
                'const ox = new Float64Array(SEGMENTS), oy = new Float64Array(SEGMENTS);',
                'let prevDt = 0; // reset khi vào demo hoặc replay',
                'update(dt: number) {',
                '    if (dt <= 0) { drawRope(); return; }',
                '    dt = Math.min(dt, 0.05); const dt2 = dt * dt;',
                '    const velocityScale = (dt / (prevDt || dt)) * Math.pow(0.99, dt * 60);',
                '    prevDt = dt;',
                '    for (let i = 1; i < SEGMENTS; i++) {',
                '        const vx = (px[i] - ox[i]) * velocityScale, vy = (py[i] - oy[i]) * velocityScale;',
                '        ox[i] = px[i]; oy[i] = py[i];',
                '        px[i] += vx + WIND * dt2; py[i] += vy - GRAVITY * dt2;',
                '    }',
                '    for (let k = 0; k < 10; k++) satisfyDistanceConstraints();',
                '    drawRope();',
                '}',
            ]).join('\n');
        }
        if (mode === 'snake') {
            return head.concat([
                `const MAX_BEND = ${Math.round(this.num('maxBendDeg'))} * Math.PI / 180;`,
                '// FollowChain: mỗi đốt bám đốt trước ở khoảng cách cố định, góc gập bị kẹp',
                'for (let i = 1; i < SEGMENTS; i++) {',
                '    let a = Math.atan2(y[i] - y[i - 1], x[i] - x[i - 1]);',
                '    const prev = i > 1 ? Math.atan2(y[i - 1] - y[i - 2], x[i - 1] - x[i - 2]) : a;',
                '    a = prev + clamp(wrapAngle(a - prev), -MAX_BEND, MAX_BEND);',
                '    x[i] = x[i - 1] + Math.cos(a) * LINK; y[i] = y[i - 1] + Math.sin(a) * LINK;',
                '}',
            ]).join('\n');
        }
        return head.concat([
            '// Two-bone IK (định lý cos) + FABRIK cho chuỗi nhiều đốt',
            'const d = clamp(dist(shoulder, target), 1e-3, L1 + L2 - 1e-3);',
            'const a1 = Math.atan2(ty - sy, tx - sx) + Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d));',
            'const elbowX = sx + Math.cos(a1) * L1, elbowY = sy + Math.sin(a1) * L1;',
            `// FABRIK: ${seg} đốt, lặp forward/backward tới khi sai số < 0.5px`,
        ]).join('\n');
    }

    protected onReplay(): void {
        this.resetAll();
    }

    public onPointerDown(x: number, y: number): void {
        this._down = true;
        this.onPointerMove(x, y, true);
        if (this.str('mode') === 'verlet') {
            // Gần điểm dây nào thì nắm điểm đó, nếu không thì kéo neo áo choàng
            let best = -1;
            let bestD = 40 * 40;
            for (let i = 1; i < this._vCount; i++) {
                const dx = this._rx[i] - x;
                const dy = this._ry[i] - y;
                const d = dx * dx + dy * dy;
                if (d < bestD) {
                    bestD = d;
                    best = i;
                }
            }
            this._grabRope = best;
        }
    }

    public onPointerMove(x: number, y: number, _isDown: boolean): void {
        this._pointerX = x;
        this._pointerY = y;
        this._idle = 0;
    }

    public onPointerUp(): void {
        this._down = false;
        this._grabRope = -1;
    }

    private resetAll() {
        this._verletPrevDt = 0;
        const mode = this.str('mode');
        const seg = Math.round(this.num('segments'));
        this._labels[0].node.active = mode === 'ik-arm';
        this._labels[1].node.active = mode === 'ik-arm';
        this._modeLabel.string =
            mode === 'ik-arm'
                ? 'Move the pointer — both arms reach the same target'
                : mode === 'snake'
                ? 'The snake chases your pointer (angle-limited FollowChain)'
                : 'Drag the cape anchor or grab the rope — gravity & wind in Inspector';

        // FABRIK: thẳng đứng
        this._fCount = Math.min(MAX_FABRIK, seg + 1);
        this._fLen = 360 / seg;
        for (let i = 0; i < this._fCount; i++) {
            this._fx[i] = 230;
            this._fy[i] = -220 + i * this._fLen;
        }

        // Snake
        this._sCount = Math.min(MAX_SNAKE, seg * 2 + 6);
        this._heading = 0;
        for (let i = 0; i < this._sCount; i++) {
            this._sx[i] = -i * 16;
            this._sy[i] = 0;
        }

        // Verlet
        this._vCount = Math.min(MAX_ROPE, seg * 2);
        this._capeAX = -140;
        this._capeAY = 200;
        for (let i = 0; i < this._vCount; i++) {
            this._cx[i] = this._cox[i] = this._capeAX;
            this._cy[i] = this._coy[i] = this._capeAY - i * 14;
            this._rx[i] = this._rox[i] = 220 + i * 8;
            this._ry[i] = this._roy[i] = 260 - i * 6;
        }
        this._grabRope = -1;
    }

    protected onUpdate(dt: number): void {
        this._time += dt;
        this._idle += dt;
        if (this._idle > 2.5) {
            // Mục tiêu tự động (Lissajous) khi người dùng không tương tác
            this._pointerX = Math.sin(this._time * 0.9) * 260;
            this._pointerY = Math.sin(this._time * 1.3) * 140 + 20;
        }
        this._targetX = damp(this._targetX, this._pointerX, 14, dt);
        this._targetY = damp(this._targetY, this._pointerY, 14, dt);

        const g = this._g;
        g.clear();
        const mode = this.str('mode');
        if (mode === 'ik-arm') this.updateArms(g);
        else if (mode === 'snake') this.updateSnake(g, dt);
        else this.updateVerlet(g, dt);
    }

    // ------------------------------------------------------------------ IK

    private updateArms(g: Graphics) {
        const tx = this._targetX;
        const ty = this._targetY;
        const joints = this.bool('showJoints');

        // --- Two-Bone IK giải tích (định lý cosin)
        const rx = -250;
        const ry = -220;
        const l1 = 170;
        const l2 = 150;
        const dx = tx - rx;
        const dy = ty - ry;
        const dist = math.clamp(Math.sqrt(dx * dx + dy * dy), Math.abs(l1 - l2) + 0.001, l1 + l2 - 0.001);
        const base = Math.atan2(dy, dx);
        const cos1 = math.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
        const a1 = base + Math.acos(cos1);
        const jx = rx + Math.cos(a1) * l1;
        const jy = ry + Math.sin(a1) * l1;
        const ea = Math.atan2(ty - jy, tx - jx);
        const ex = jx + Math.cos(ea) * l2;
        const ey = jy + Math.sin(ea) * l2;

        this.drawBase(g, rx, ry);
        this.drawBone(g, rx, ry, jx, jy, 18, PALETTE.cyan);
        this.drawBone(g, jx, jy, ex, ey, 13, hexColorCache.tip);
        if (joints) {
            this.drawJoint(g, rx, ry, 11);
            this.drawJoint(g, jx, jy, 9);
        }
        this.drawClaw(g, ex, ey, ea, PALETTE.cyan);

        // --- FABRIK
        this.solveFabrik(tx, ty);
        this.drawBase(g, this._fx[0], this._fy[0]);
        const n = this._fCount;
        for (let i = 0; i < n - 1; i++) {
            const t = i / Math.max(1, n - 2);
            this._tmpColor.set(255, Math.round(92 + t * 100), Math.round(154 + t * 60), 255);
            this.drawBone(g, this._fx[i], this._fy[i], this._fx[i + 1], this._fy[i + 1], 16 - t * 9, this._tmpColor);
        }
        if (joints) for (let i = 0; i < n - 1; i++) this.drawJoint(g, this._fx[i], this._fy[i], 7 - (i / n) * 3);
        const la = Math.atan2(this._fy[n - 1] - this._fy[n - 2], this._fx[n - 1] - this._fx[n - 2]);
        this.drawClaw(g, this._fx[n - 1], this._fy[n - 1], la, PALETTE.pink);

        this.drawTarget(g, tx, ty);
    }

    private solveFabrik(tx: number, ty: number) {
        const n = this._fCount;
        const len = this._fLen;
        const rootX = 230;
        const rootY = -220;
        const total = len * (n - 1);
        const dRoot = Math.sqrt((tx - rootX) * (tx - rootX) + (ty - rootY) * (ty - rootY));
        if (dRoot >= total) {
            const ux = (tx - rootX) / dRoot;
            const uy = (ty - rootY) / dRoot;
            for (let i = 0; i < n; i++) {
                this._fx[i] = rootX + ux * len * i;
                this._fy[i] = rootY + uy * len * i;
            }
            return;
        }
        for (let iter = 0; iter < 8; iter++) {
            // Backward
            this._fx[n - 1] = tx;
            this._fy[n - 1] = ty;
            for (let i = n - 2; i >= 0; i--) {
                const dx = this._fx[i] - this._fx[i + 1];
                const dy = this._fy[i] - this._fy[i + 1];
                const r = Math.sqrt(dx * dx + dy * dy) || 1;
                this._fx[i] = this._fx[i + 1] + (dx / r) * len;
                this._fy[i] = this._fy[i + 1] + (dy / r) * len;
            }
            // Forward
            this._fx[0] = rootX;
            this._fy[0] = rootY;
            for (let i = 0; i < n - 1; i++) {
                const dx = this._fx[i + 1] - this._fx[i];
                const dy = this._fy[i + 1] - this._fy[i];
                const r = Math.sqrt(dx * dx + dy * dy) || 1;
                this._fx[i + 1] = this._fx[i] + (dx / r) * len;
                this._fy[i + 1] = this._fy[i] + (dy / r) * len;
            }
            const ex = this._fx[n - 1] - tx;
            const ey = this._fy[n - 1] - ty;
            if (ex * ex + ey * ey < 0.25) break;
        }
    }

    // ------------------------------------------------------------------ Snake

    private updateSnake(g: Graphics, dt: number) {
        const hx = this._sx[0];
        const hy = this._sy[0];
        const dx = this._targetX - hx;
        const dy = this._targetY - hy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 4) {
            // Lái đầu rắn với tốc độ quay giới hạn
            const desired = Math.atan2(dy, dx);
            let diff = Math.atan2(Math.sin(desired - this._heading), Math.cos(desired - this._heading));
            const maxTurn = 5.5 * dt;
            diff = math.clamp(diff, -maxTurn, maxTurn);
            this._heading += diff;
            const speed = Math.min(340, dist * 3.2);
            // Uốn lượn hình sin theo phương vuông góc
            const wiggle = Math.sin(this._time * 9) * 0.35 * Math.min(1, speed / 200);
            this._sx[0] = hx + Math.cos(this._heading + wiggle) * speed * dt;
            this._sy[0] = hy + Math.sin(this._heading + wiggle) * speed * dt;
        }

        const spacing = 16;
        const maxBend = this.num('maxBendDeg') * DEG_TO_RAD;
        const n = this._sCount;
        for (let i = 1; i < n; i++) {
            let angle = Math.atan2(this._sy[i] - this._sy[i - 1], this._sx[i] - this._sx[i - 1]);
            if (i >= 2) {
                const baseA = Math.atan2(this._sy[i - 1] - this._sy[i - 2], this._sx[i - 1] - this._sx[i - 2]);
                let d = Math.atan2(Math.sin(angle - baseA), Math.cos(angle - baseA));
                d = math.clamp(d, -maxBend, maxBend);
                angle = baseA + d;
            } else {
                // đốt 1: giới hạn theo hướng ngược heading
                const baseA = this._heading + Math.PI;
                let d = Math.atan2(Math.sin(angle - baseA), Math.cos(angle - baseA));
                d = math.clamp(d, -maxBend, maxBend);
                angle = baseA + d;
            }
            this._sx[i] = this._sx[i - 1] + Math.cos(angle) * spacing;
            this._sy[i] = this._sy[i - 1] + Math.sin(angle) * spacing;
        }

        // Vẽ từ đuôi lên đầu để đầu nằm trên
        const joints = this.bool('showJoints');
        for (let i = n - 1; i >= 0; i--) {
            const t = i / (n - 1);
            const r = 20 - t * 14;
            this._tmpColor.set(Math.round(75 + t * 40), Math.round(227 - t * 60), Math.round(154 + t * 100), 255);
            g.fillColor = this._tmpColor;
            g.circle(this._sx[i], this._sy[i], r);
            g.fill();
            if (joints && i % 2 === 0) {
                this._tmpColor.set(9, 13, 26, 140);
                g.fillColor = this._tmpColor;
                g.circle(this._sx[i], this._sy[i], r * 0.35);
                g.fill();
            }
        }
        // Mắt
        const ca = Math.cos(this._heading);
        const sa = Math.sin(this._heading);
        for (let s = -1; s <= 1; s += 2) {
            const ex = this._sx[0] + ca * 8 - sa * 8 * s;
            const ey = this._sy[0] + sa * 8 + ca * 8 * s;
            g.fillColor = PALETTE.text;
            g.circle(ex, ey, 5);
            g.fill();
            g.fillColor = PALETTE.bg;
            g.circle(ex + ca * 2, ey + sa * 2, 2.5);
            g.fill();
        }
        this.drawTarget(g, this._targetX, this._targetY);
    }

    // ------------------------------------------------------------------ Verlet

    private updateVerlet(g: Graphics, dt: number) {
        const n = this._vCount;
        if (dt > 0) this.stepVerlet(dt, n);

        // --- Áo choàng: ribbon thuôn
        this._tmpColor.set(255, 92, 154, 230);
        g.fillColor = this._tmpColor;
        for (let i = 0; i < n - 1; i++) {
            const t0 = i / (n - 1);
            const t1 = (i + 1) / (n - 1);
            const w0 = 30 - t0 * 18;
            const w1 = 30 - t1 * 18;
            const dx = this._cx[i + 1] - this._cx[i];
            const dy = this._cy[i + 1] - this._cy[i];
            const len = Math.sqrt(dx * dx + dy * dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            g.moveTo(this._cx[i] + nx * w0, this._cy[i] + ny * w0);
            g.lineTo(this._cx[i + 1] + nx * w1, this._cy[i + 1] + ny * w1);
            g.lineTo(this._cx[i + 1] - nx * w1, this._cy[i + 1] - ny * w1);
            g.lineTo(this._cx[i] - nx * w0, this._cy[i] - ny * w0);
            g.close();
        }
        g.fill();
        this._tmpColor.set(255, 180, 210, 255);
        g.strokeColor = this._tmpColor;
        g.lineWidth = 2;
        g.moveTo(this._cx[0], this._cy[0]);
        for (let i = 1; i < n; i++) g.lineTo(this._cx[i], this._cy[i]);
        g.stroke();
        this.drawJoint(g, this._capeAX, this._capeAY, 12);

        // --- Dây + quả nặng
        g.strokeColor = PALETTE.yellow;
        g.lineWidth = 4;
        g.moveTo(this._rx[0], this._ry[0]);
        for (let i = 1; i < n; i++) g.lineTo(this._rx[i], this._ry[i]);
        g.stroke();
        if (this.bool('showJoints')) {
            for (let i = 0; i < n; i++) {
                g.fillColor = i === this._grabRope ? PALETTE.cyan : PALETTE.yellow;
                g.circle(this._rx[i], this._ry[i], 4);
                g.fill();
            }
        }
        g.fillColor = PALETTE.orange;
        g.circle(this._rx[n - 1], this._ry[n - 1], 16);
        g.fill();
        this.drawBase(g, 220, 260);
        if (this._grabRope < 0) this.drawTarget(g, this._targetX, this._targetY);
    }

    // ------------------------------------------------------------------ Drawing helpers

    private stepVerlet(dt: number, n: number): void {
        const grav = this.num('gravity');
        const wind = this.num('wind') * (0.7 + 0.3 * Math.sin(this._time * 2.3) + 0.15 * Math.sin(this._time * 7.1));
        dt = Math.min(dt, 0.05);
        const dtSq = dt * dt;
        const ratio = dt / (this._verletPrevDt || dt);
        this._verletPrevDt = dt;

        if (this._down && this._grabRope < 0) {
            this._capeAX = damp(this._capeAX, this._targetX, 20, dt);
            this._capeAY = damp(this._capeAY, this._targetY, 20, dt);
        }

        integrate(this._cx, this._cy, this._cox, this._coy, n, wind * dtSq, -grav * dtSq, ratio * Math.pow(0.985, dt * 60));
        integrate(this._rx, this._ry, this._rox, this._roy, n, wind * 0.6 * dtSq, -grav * dtSq, ratio * Math.pow(0.99, dt * 60));

        for (let iter = 0; iter < 10; iter++) {
            this._cx[0] = this._capeAX;
            this._cy[0] = this._capeAY;
            this._rx[0] = 220;
            this._ry[0] = 260;
            if (this._grabRope > 0) {
                this._rx[this._grabRope] = this._pointerX;
                this._ry[this._grabRope] = this._pointerY;
            }
            constrain(this._cx, this._cy, n, 14);
            constrain(this._rx, this._ry, n, 12);
        }
        // Giữ trong Stage
        for (let i = 0; i < n; i++) {
            this._cy[i] = Math.max(-300, this._cy[i]);
            this._ry[i] = Math.max(-300, this._ry[i]);
        }
    }

    private drawBone(g: Graphics, x0: number, y0: number, x1: number, y1: number, w: number, c: Color) {
        g.strokeColor = c;
        g.lineWidth = w;
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
    }

    private drawJoint(g: Graphics, x: number, y: number, r: number) {
        g.fillColor = PALETTE.bg;
        g.strokeColor = PALETTE.text;
        g.lineWidth = 2;
        g.circle(x, y, r);
        g.fill();
        g.stroke();
    }

    private drawBase(g: Graphics, x: number, y: number) {
        g.fillColor = hexColorCache.base;
        g.roundRect(x - 34, y - 18, 68, 18, 6);
        g.fill();
    }

    private drawClaw(g: Graphics, x: number, y: number, a: number, c: Color) {
        g.strokeColor = c;
        g.lineWidth = 4;
        for (let s = -1; s <= 1; s += 2) {
            const aa = a + s * 0.6;
            g.moveTo(x, y);
            g.lineTo(x + Math.cos(aa) * 18, y + Math.sin(aa) * 18);
        }
        g.stroke();
    }

    private drawTarget(g: Graphics, x: number, y: number) {
        g.strokeColor = PALETTE.yellow;
        g.lineWidth = 2;
        g.circle(x, y, 12);
        g.stroke();
        g.moveTo(x - 18, y);
        g.lineTo(x + 18, y);
        g.moveTo(x, y - 18);
        g.lineTo(x, y + 18);
        g.stroke();
    }

    protected onExit(): void {
        this._labels.length = 0;
    }
}

const hexColorCache = { base: hexColor('#2a3658'), tip: hexColor('#7ff0ff') };

function integrate(
    x: Float64Array,
    y: Float64Array,
    ox: Float64Array,
    oy: Float64Array,
    n: number,
    ax: number,
    ay: number,
    velocityScale: number
) {
    for (let i = 1; i < n; i++) {
        const vx = (x[i] - ox[i]) * velocityScale;
        const vy = (y[i] - oy[i]) * velocityScale;
        ox[i] = x[i];
        oy[i] = y[i];
        x[i] += vx + ax;
        y[i] += vy + ay;
    }
}

function constrain(x: Float64Array, y: Float64Array, n: number, seg: number) {
    for (let i = 0; i < n - 1; i++) {
        const dx = x[i + 1] - x[i];
        const dy = y[i + 1] - y[i];
        const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
        const diff = (seg - dist) / dist;
        if (i === 0) {
            x[i + 1] += dx * diff;
            y[i + 1] += dy * diff;
        } else {
            x[i] -= dx * diff * 0.5;
            y[i] -= dy * diff * 0.5;
            x[i + 1] += dx * diff * 0.5;
            y[i + 1] += dy * diff * 0.5;
        }
    }
}

import { Color, Graphics, Label } from 'cc';
import { playImpact, playSlash, playWhoosh } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { drawPanel, makeGfx, makeLabel, PALETTE } from '../hub/StageKit';

export const STYLIZED_META: DemoMeta = {
    id: 'stylized-stepped-smear',
    title: 'Stepped 12fps vs 60fps & Smear Frame',
    category: 'stylized',
    description:
        'Hai kiếm sĩ vung cùng một đường cong thời gian: trái chạy mượt 60 FPS, phải lấy mẫu "on twos" theo targetFps (giữ pose, nhảy khung) trong khi nền, hạt và camera vẫn mượt. Bật Smear Frame để lấp khoảng hở của cú chém nhanh, Onion Skin để xem các pose trước.',
    tags: ['Stepped Animation', 'On Twos', 'Smear Frame', 'Onion Skin', 'Hit-Stop', 'Anticipation'],
    sourcePath: 'assets/scripts/demos/StylizedSteppedSmearDemo.ts',
    skillRef: '.agents/skills/cocos-373-clip-and-skeletal/SKILL.md',
    params: [
        { type: 'slider', key: 'targetFps', label: 'Stepped FPS', min: 6, max: 30, step: 1, value: 12, unit: 'fps', group: 'Stepped Timing', hint: '12 fps = giữ mỗi pose 5 frame ở 60 Hz' },
        { type: 'toggle', key: 'smearFrame', label: 'Smear Frame', value: true, group: 'Stylization' },
        { type: 'toggle', key: 'onionSkin', label: 'Onion Skin', value: false, group: 'Stylization' },
        { type: 'toggle', key: 'hitStop', label: 'Impact Hit-Stop', value: true, group: 'Stylization' },
        { type: 'toggle', key: 'autoSwing', label: 'Auto Swing', value: true, group: 'Playback' },
        { type: 'action', key: 'swing', label: 'Swing Slash', style: 'primary', group: 'Playback' },
    ],
};

// Timeline cú chém (giây, theo đồng hồ nhân vật)
const T_ANT = 0.38; // Anticipation: kéo kiếm ra sau, hạ trọng tâm
const T_SLASH = 0.11; // Fast Slash
const T_HOLD = 0.14; // Impact Hold
const T_FOLLOW = 0.55; // Follow-Through về idle
const T_IMPACT = T_ANT + T_SLASH;
const T_END = T_IMPACT + T_HOLD + T_FOLLOW;
const AUTO_GAP = 0.85; // nghỉ giữa các cú chém tự động
const HIT_STOP = 0.12;

const A_IDLE = 1.15; // góc kiếm (rad, 0 = phải, CCW dương)
const A_BACK = 2.75;
const A_HIT = -0.95;
const A_OVER = -1.15;

const SMOOTH_X = -235;
const STEPPED_X = 235;
const GROUND_Y = -150;
const ARM_LEN = 40;
const SWORD_LEN = 112;
const SMEAR_THRESHOLD = 0.32; // rad giữa 2 khung hiển thị → coi là "vung nhanh"

const TL_X = -300;
const TL_W = 600;
const TL_Y = -262;
const DUST = 42;
const SPARKS = 48;

interface Pose {
    lean: number;
    crouch: number;
    arm: number;
    sword: number;
    hipX: number;
    hipY: number;
    shX: number;
    shY: number;
    handX: number;
    handY: number;
    tipX: number;
    tipY: number;
}

function makePose(): Pose {
    return { lean: 0, crouch: 0, arm: 0, sword: 0, hipX: 0, hipY: 0, shX: 0, shY: 0, handX: 0, handY: 0, tipX: 0, tipY: 0 };
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

/**
 * Demo #6 — Stylized: Stepped (on twos) vs 60 FPS + Smear Frame.
 * Tham chiếu skill `cocos-373-clip-and-skeletal` (Spider-Verse / Guilty Gear stepped timing).
 *
 * Cả hai nhân vật dùng CHUNG một đồng hồ `_t` và cùng hàm pose `evalPose(t)`:
 *   - Smooth: hiển thị pose(t) mỗi frame.
 *   - Stepped: hiển thị pose(floor(t * fps) / fps) → giữ pose, nhảy khung.
 * Nền/hạt/camera shake vẫn cập nhật mỗi frame 60 FPS. Zero-GC: pose/particle là mảng cấp phát sẵn.
 */
export class StylizedSteppedSmearDemo extends BaseAnimationDemo {
    public readonly meta = STYLIZED_META;

    private _bg!: Graphics;
    private _fx!: Graphics;
    private _smooth!: Graphics;
    private _stepped!: Graphics;
    private _timeline!: Graphics;
    private _steppedTitle!: Label;
    private _phaseLabel!: Label;
    private _phaseIndex = -1;

    /** Đồng hồ nhân vật (giây kể từ đầu cú chém); > T_END = idle. */
    private _t = T_END + 1;
    private _idle = 0;
    private _freeze = 0;
    private _clock = 0;
    private _hitSmooth = false;
    private _hitStepped = false;
    private _slashFired = false;

    private _pose = makePose();
    private _ghost = makePose();
    private _prev = makePose();
    private _prev2 = makePose();
    private _c = new Color();

    // Dust (nền trôi mượt) & sparks (impact)
    private _dx = new Float32Array(DUST);
    private _dy = new Float32Array(DUST);
    private _dv = new Float32Array(DUST);
    private _ds = new Float32Array(DUST);
    private _sx = new Float32Array(SPARKS);
    private _sy = new Float32Array(SPARKS);
    private _svx = new Float32Array(SPARKS);
    private _svy = new Float32Array(SPARKS);
    private _sl = new Float32Array(SPARKS);
    private _sparkHead = 0;
    private _flash = new Float32Array(2);
    private _flashX = new Float32Array(2);
    private _flashY = new Float32Array(2);

    protected onEnter(_ctx: DemoContext): void {
        const root = this.root;
        this._bg = makeGfx('Backdrop', root);
        const panels = makeGfx('Panels', root);
        drawPanel(panels, SMOOTH_X - 215, -250, 430, 470, 18);
        drawPanel(panels, STEPPED_X - 215, -250, 430, 470, 18);
        this._smooth = makeGfx('SmoothFighter', root);
        this._stepped = makeGfx('SteppedFighter', root);
        this._fx = makeGfx('Fx', root);
        this._timeline = makeGfx('Timeline', root);

        makeLabel(root, 'SMOOTH · 60 FPS', 15, PALETTE.cyan, SMOOTH_X, 196, { bold: true, dynamic: true });
        this._steppedTitle = makeLabel(root, '', 15, PALETTE.pink, STEPPED_X, 196, { bold: true, dynamic: true });
        makeLabel(root, 'every frame = new pose', 12, PALETTE.textDim, SMOOTH_X, 174, { dynamic: true });
        makeLabel(root, 'hold pose · background stays 60 FPS', 12, PALETTE.textDim, STEPPED_X, 174, { dynamic: true });
        this._phaseLabel = makeLabel(root, 'IDLE', 13, PALETTE.text, 0, -282, { bold: true, dynamic: true });
        makeLabel(root, 'click the stage or press Swing Slash', 12, PALETTE.textDim, 0, 244, { dynamic: true });

        for (let i = 0; i < DUST; i++) {
            this._dx[i] = -480 + Math.random() * 960;
            this._dy[i] = -240 + Math.random() * 470;
            this._dv[i] = 14 + Math.random() * 40;
            this._ds[i] = 1 + Math.random() * 2.2;
        }
        this.refreshSteppedTitle();
        this.swing();
    }

    // ------------------------------------------------------------------ Pose

    /** Pose tại thời điểm t của timeline (giữ nguyên = hàm thuần, không cấp phát). */
    private evalPose(t: number, out: Pose, baseX: number): Pose {
        let sword = A_IDLE;
        let lean = 0;
        let crouch = 0;
        if (t < 0) {
            // trước cú chém: idle
        } else if (t < T_ANT) {
            const k = easeInOut(t / T_ANT);
            sword = lerp(A_IDLE, A_BACK, k);
            lean = lerp(0, 0.2, k);
            crouch = lerp(0, 16, k);
        } else if (t < T_IMPACT) {
            const k = easeOutCubic((t - T_ANT) / T_SLASH);
            sword = lerp(A_BACK, A_HIT, k);
            lean = lerp(0.2, -0.32, k);
            crouch = lerp(16, 8, k);
        } else if (t < T_IMPACT + T_HOLD) {
            const k = (t - T_IMPACT) / T_HOLD;
            sword = lerp(A_HIT, A_OVER, easeOutCubic(k));
            lean = -0.32;
            crouch = 8;
        } else if (t < T_END) {
            const k = (t - T_IMPACT - T_HOLD) / T_FOLLOW;
            const e = easeOutBack(clamp01(k));
            sword = lerp(A_OVER, A_IDLE, e);
            lean = lerp(-0.32, 0, easeInOut(k));
            crouch = lerp(8, 0, easeInOut(k));
        }
        // Thở nhẹ khi idle (dùng đồng hồ tổng để không bị "giật" khi stepped)
        const breathe = Math.sin(this._clock * 2.4) * 1.5;
        out.sword = sword;
        out.lean = lean;
        out.crouch = crouch;
        out.arm = sword + 0.55;
        out.hipX = baseX - 8;
        out.hipY = GROUND_Y + 70 - crouch + breathe * 0.4;
        const torso = 62;
        out.shX = out.hipX + Math.sin(-lean) * torso;
        out.shY = out.hipY + Math.cos(lean) * torso;
        out.handX = out.shX + Math.cos(out.arm) * ARM_LEN;
        out.handY = out.shY + Math.sin(out.arm) * ARM_LEN;
        out.tipX = out.handX + Math.cos(sword) * SWORD_LEN;
        out.tipY = out.handY + Math.sin(sword) * SWORD_LEN;
        return out;
    }

    private steppedTime(t: number): number {
        const fps = this.num('targetFps');
        return Math.floor(t * fps) / fps;
    }

    // ------------------------------------------------------------------ Drawing

    private setColor(src: Color, alpha: number): Color {
        this._c.set(src.r, src.g, src.b, Math.round(alpha));
        return this._c;
    }

    private drawFighter(g: Graphics, p: Pose, baseX: number, body: Color, blade: Color, alpha: number) {
        // Chân (2 đoạn, đầu gối đẩy ra ngoài khi crouch)
        g.lineWidth = 9;
        g.strokeColor = this.setColor(body, alpha);
        const footY = GROUND_Y + 2;
        const kneeOut = 10 + p.crouch * 0.9;
        g.moveTo(baseX - 34, footY);
        g.lineTo(p.hipX - 18 - kneeOut * 0.4, (footY + p.hipY) * 0.5 + 4);
        g.lineTo(p.hipX, p.hipY);
        g.moveTo(baseX + 26, footY);
        g.lineTo(p.hipX + 14 + kneeOut * 0.6, (footY + p.hipY) * 0.5 + 6);
        g.lineTo(p.hipX, p.hipY);
        // Thân
        g.lineWidth = 15;
        g.moveTo(p.hipX, p.hipY);
        g.lineTo(p.shX, p.shY);
        g.stroke();
        // Đầu + khăn
        g.fillColor = this.setColor(body, alpha);
        const hx = p.shX + Math.sin(-p.lean) * 22;
        const hy = p.shY + Math.cos(p.lean) * 22;
        g.circle(hx, hy, 15);
        g.fill();
        // Tay
        g.lineWidth = 8;
        g.moveTo(p.shX, p.shY);
        g.lineTo(p.handX, p.handY);
        g.stroke();
        // Kiếm: chuôi + lưỡi
        g.strokeColor = this.setColor(blade, alpha);
        g.lineWidth = 6;
        g.moveTo(p.handX - Math.cos(p.sword) * 14, p.handY - Math.sin(p.sword) * 14);
        g.lineTo(p.tipX, p.tipY);
        g.stroke();
        g.strokeColor = this.setColor(PALETTE.yellow, alpha);
        g.lineWidth = 4;
        const gx = -Math.sin(p.sword) * 11;
        const gy = Math.cos(p.sword) * 11;
        g.moveTo(p.handX + gx, p.handY + gy);
        g.lineTo(p.handX - gx, p.handY - gy);
        g.stroke();
    }

    /** Lưỡi liềm smear giữa 2 góc kiếm quanh vai (dày ở giữa, nhọn 2 đầu). */
    private drawSmear(g: Graphics, from: Pose, to: Pose, color: Color, alpha: number) {
        const a0 = from.sword;
        const a1 = to.sword;
        const cx = to.handX;
        const cy = to.handY;
        const steps = 16;
        const rOut = SWORD_LEN + 6;
        g.fillColor = this.setColor(color, alpha);
        for (let i = 0; i <= steps; i++) {
            const k = i / steps;
            const a = a0 + (a1 - a0) * k;
            const x = cx + Math.cos(a) * rOut;
            const y = cy + Math.sin(a) * rOut;
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
        }
        for (let i = steps; i >= 0; i--) {
            const k = i / steps;
            const a = a0 + (a1 - a0) * k;
            const w = Math.sin(k * Math.PI) * 64 + 4; // crescent
            const r = rOut - w;
            g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        g.close();
        g.fill();
    }

    private drawSide(g: Graphics, t: number, frameDt: number, baseX: number, body: Color, blade: Color, smearColor: Color) {
        g.clear();
        // Onion skin: 2 pose trước theo nhịp khung của chính bên đó
        if (this.bool('onionSkin')) {
            const step = 1 / this.num('targetFps');
            for (let k = 2; k >= 1; k--) {
                const tt = t - k * step;
                if (tt < 0 || tt > T_END) continue;
                this.evalPose(tt, this._ghost, baseX);
                this.drawFighter(g, this._ghost, baseX, PALETTE.violet, PALETTE.violet, k === 1 ? 80 : 40);
            }
        }
        const cur = this.evalPose(t, this._pose, baseX);
        // Smear: khung hiện tại & khung trước đó (kéo dài 2 khung) nếu vung nhanh
        if (this.bool('smearFrame') && t > T_ANT && t < T_IMPACT + T_HOLD + frameDt * 2) {
            const prev = this.evalPose(t - frameDt, this._prev, baseX);
            if (Math.abs(prev.sword - cur.sword) > SMEAR_THRESHOLD) {
                this.drawSmear(g, prev, cur, smearColor, 190);
            } else {
                const prev2 = this.evalPose(t - frameDt * 2, this._prev2, baseX);
                if (Math.abs(prev2.sword - prev.sword) > SMEAR_THRESHOLD) this.drawSmear(g, prev2, cur, smearColor, 95);
            }
        }
        this.drawFighter(g, cur, baseX, body, blade, 255);
    }

    private drawBackdrop(dt: number) {
        const g = this._bg;
        g.clear();
        // Bụi trôi mượt 60 FPS (kể cả bên stepped)
        g.fillColor = this.setColor(PALETTE.textDim, 60);
        for (let i = 0; i < DUST; i++) {
            let x = this._dx[i] - this._dv[i] * dt;
            if (x < -480) x += 960;
            this._dx[i] = x;
            g.circle(x, this._dy[i] + Math.sin(this._clock * 0.8 + i) * 6, this._ds[i]);
        }
        g.fill();
        // Mặt đất
        g.strokeColor = this.setColor(PALETTE.panelStroke, 255);
        g.lineWidth = 2;
        g.moveTo(SMOOTH_X - 190, GROUND_Y);
        g.lineTo(SMOOTH_X + 190, GROUND_Y);
        g.moveTo(STEPPED_X - 190, GROUND_Y);
        g.lineTo(STEPPED_X + 190, GROUND_Y);
        g.stroke();
        // Hình nộm mục tiêu
        g.fillColor = this.setColor(PALETTE.panelStroke, 255);
        g.roundRect(SMOOTH_X + 120, GROUND_Y, 18, 120, 6);
        g.roundRect(STEPPED_X + 120, GROUND_Y, 18, 120, 6);
        g.fill();
    }

    private drawFx(dt: number) {
        const g = this._fx;
        g.clear();
        // Flash tại điểm chạm
        for (let s = 0; s < 2; s++) {
            const f = this._flash[s];
            if (f <= 0) continue;
            this._flash[s] = Math.max(0, f - dt * 5);
            g.fillColor = this.setColor(PALETTE.yellow, 220 * f);
            g.circle(this._flashX[s], this._flashY[s], 18 + (1 - f) * 40);
            g.fill();
        }
        // Sparks (mượt 60 FPS ở cả 2 bên)
        g.strokeColor = this.setColor(PALETTE.yellow, 230);
        g.lineWidth = 3;
        for (let i = 0; i < SPARKS; i++) {
            const life = this._sl[i];
            if (life <= 0) continue;
            this._sl[i] = life - dt * 2.2;
            this._svy[i] -= 900 * dt;
            this._sx[i] += this._svx[i] * dt;
            this._sy[i] += this._svy[i] * dt;
            g.moveTo(this._sx[i], this._sy[i]);
            g.lineTo(this._sx[i] - this._svx[i] * 0.03, this._sy[i] - this._svy[i] * 0.03);
        }
        g.stroke();
    }

    private drawTimeline() {
        const g = this._timeline;
        g.clear();
        const x0 = TL_X;
        const w = TL_W;
        const y = TL_Y;
        this.timelineSeg(g, 0, T_ANT, PALETTE.violet);
        this.timelineSeg(g, T_ANT, T_IMPACT, PALETTE.pink);
        this.timelineSeg(g, T_IMPACT, T_IMPACT + T_HOLD, PALETTE.yellow);
        this.timelineSeg(g, T_IMPACT + T_HOLD, T_END, PALETTE.cyan);
        const t = Math.min(this._t, T_END);
        // Playhead mượt + playhead stepped
        g.fillColor = this.setColor(PALETTE.cyan, 255);
        g.rect(x0 + (t / T_END) * w - 1.5, y - 12, 3, 24);
        g.fill();
        g.fillColor = this.setColor(PALETTE.pink, 255);
        g.rect(x0 + (Math.min(this.steppedTime(this._t), T_END) / T_END) * w - 1.5, y - 12, 3, 24);
        g.fill();
    }

    private timelineSeg(g: Graphics, from: number, to: number, color: Color) {
        g.fillColor = this.setColor(color, 150);
        g.rect(TL_X + (from / T_END) * TL_W, TL_Y - 5, ((to - from) / T_END) * TL_W, 10);
        g.fill();
    }

    // ------------------------------------------------------------------ Events

    private emitSparks(x: number, y: number) {
        for (let i = 0; i < 12; i++) {
            const k = this._sparkHead;
            this._sparkHead = (k + 1) % SPARKS;
            const a = -0.6 + Math.random() * 2.2;
            const v = 220 + Math.random() * 360;
            this._sx[k] = x;
            this._sy[k] = y;
            this._svx[k] = Math.cos(a) * v;
            this._svy[k] = Math.sin(a) * v;
            this._sl[k] = 0.7 + Math.random() * 0.3;
        }
    }

    private impactAt(side: number, p: Pose) {
        this._flash[side] = 1;
        this._flashX[side] = p.tipX;
        this._flashY[side] = p.tipY;
        this.emitSparks(p.tipX, p.tipY);
    }

    private swing() {
        this._t = 0;
        this._idle = 0;
        this._freeze = 0;
        this._hitSmooth = false;
        this._hitStepped = false;
        this._slashFired = false;
        playWhoosh();
    }

    private refreshSteppedTitle() {
        const fps = Math.round(this.num('targetFps'));
        const hold = Math.max(1, Math.round(60 / fps));
        this._steppedTitle.string = `STEPPED · ${fps} FPS · hold ${hold}f`;
    }

    private updatePhaseLabel() {
        const t = this._t;
        const idx = t < T_ANT ? 0 : t < T_IMPACT ? 1 : t < T_IMPACT + T_HOLD ? 2 : t < T_END ? 3 : 4;
        if (idx === this._phaseIndex) return;
        this._phaseIndex = idx;
        this._phaseLabel.string = PHASES[idx];
    }

    public onPointerDown(_x: number, _y: number): void {
        this.swing();
    }

    protected onParamChanged(key: string, _value: DemoParamValue): void {
        if (key === 'targetFps') this.refreshSteppedTitle();
    }

    protected onAction(id: string): void {
        if (id === 'swing') this.swing();
    }

    protected onReplay(): void {
        for (let i = 0; i < SPARKS; i++) this._sl[i] = 0;
        this._flash[0] = this._flash[1] = 0;
        this.swing();
    }

    protected onUpdate(dt: number): void {
        this._clock += dt;
        // Hit-stop: chỉ đóng băng đồng hồ nhân vật; hạt/nền/camera vẫn chạy
        if (this._freeze > 0) {
            this._freeze -= dt;
        } else if (this._t <= T_END) {
            this._t += dt;
        } else if (this.bool('autoSwing')) {
            this._idle += dt;
            if (this._idle >= AUTO_GAP) this.swing();
        } else {
            this._t += dt; // tiếp tục idle (thở)
        }

        const t = this._t;
        const ts = this.steppedTime(t);
        if (!this._slashFired && t >= T_ANT) {
            this._slashFired = true;
            playSlash();
        }
        if (!this._hitSmooth && t >= T_IMPACT) {
            this._hitSmooth = true;
            this.impactAt(0, this.evalPose(t, this._pose, SMOOTH_X));
            this.ctx.fx.addTrauma(0.32);
            this.ctx.fx.zoomPunch(12); // px orthoHeight (StageFx)
            playImpact();
            if (this.bool('hitStop')) this._freeze = HIT_STOP;
        }
        if (!this._hitStepped && ts >= T_IMPACT) {
            this._hitStepped = true;
            this.impactAt(1, this.evalPose(ts, this._pose, STEPPED_X));
        }

        this.drawBackdrop(dt);
        this.drawSide(this._smooth, t, 1 / 60, SMOOTH_X, PALETTE.cyan, PALETTE.text, PALETTE.cyan);
        this.drawSide(this._stepped, ts, 1 / this.num('targetFps'), STEPPED_X, PALETTE.pink, PALETTE.text, PALETTE.pink);
        this.drawFx(dt);
        this.drawTimeline();
        this.updatePhaseLabel();
    }

    public getCodeSnippet(): string {
        const fps = Math.round(this.num('targetFps'));
        return [
            `// Stepped "on twos" sampling — Cocos Creator 3.7.3 (${this.meta.sourcePath})`,
            `const TARGET_FPS = ${fps}; // giữ mỗi pose ${Math.max(1, Math.round(60 / fps))} frame @60Hz`,
            `const SMEAR_FRAME = ${fmtValue(this.bool('smearFrame'))};`,
            `const ONION_SKIN = ${fmtValue(this.bool('onionSkin'))};`,
            `const HIT_STOP = ${this.bool('hitStop') ? HIT_STOP : 0}; // s, chỉ đóng băng đồng hồ nhân vật`,
            '',
            'update(dt: number) {',
            '    dt = Math.min(dt, 0.05);',
            '    if (this.freeze > 0) this.freeze -= dt; else this.t += dt;',
            '    // Nhân vật: lấy mẫu theo bậc → giữ pose, nhảy khung',
            '    const stepped = Math.floor(this.t * TARGET_FPS) / TARGET_FPS;',
            '    this.applyPose(evalPose(stepped));',
            '    // Nền, hạt, camera: vẫn tích phân bằng dt mượt 60 FPS',
            '    this.updateParticles(dt);',
            '    // Smear: nếu góc kiếm giữa 2 khung > ngưỡng → vẽ lưỡi liềm lấp khoảng hở',
            `    if (SMEAR_FRAME && Math.abs(evalPose(stepped).sword - evalPose(stepped - 1 / TARGET_FPS).sword) > ${SMEAR_THRESHOLD}) {`,
            '        this.drawSmear(/* from */ stepped - 1 / TARGET_FPS, /* to */ stepped);',
            '    }',
            '}',
        ].join('\n');
    }

    protected onExit(): void {
        this._sparkHead = 0;
    }
}

const PHASES = ['ANTICIPATION', 'FAST SLASH', 'IMPACT HOLD', 'FOLLOW-THROUGH', 'IDLE'];


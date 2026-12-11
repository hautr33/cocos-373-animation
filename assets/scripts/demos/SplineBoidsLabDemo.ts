import { Color, Graphics, Label, math, Node, Sprite, UITransform } from 'cc';
import { playFlip, playPop } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { CanvasAtlas } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

export const SPLINE_BOIDS_META: DemoMeta = {
    id: 'spline-boids-lab',
    title: 'Catmull-Rom Spline & Boids Flock',
    category: 'procedural',
    description:
        'So sánh đường cong Catmull-Rom chạy tốc độ đều theo Arc-Length LUT (kéo thả waypoint + ribbon trail) với tham số t thô, kèm mô phỏng bầy đàn Boids Flocking Zero-GC.',
    tags: ['Catmull-Rom', 'Arc-Length LUT', 'Boids Flock', 'Zero-GC', 'Ribbon Trail', 'Steering'],
    sourcePath: 'assets/scripts/demos/SplineBoidsLabDemo.ts',
    skillRef: '.agents/skills/cocos-373-procedural-motion/SKILL.md',
    params: [
        {
            type: 'select',
            key: 'mode',
            label: 'Algorithm',
            value: 'spline',
            group: 'Algorithm',
            options: [
                { value: 'spline', label: 'Catmull-Rom Spline LUT' },
                { value: 'boids', label: 'Boids Flocking Swarm' },
            ],
        },
        { type: 'action', key: 'randomize', label: 'Randomize / Scatter', style: 'primary', group: 'Algorithm' },
        {
            type: 'slider',
            key: 'speed',
            label: 'Travel Speed',
            min: 60,
            max: 420,
            step: 10,
            value: 210,
            unit: 'px/s',
            group: 'Spline LUT',
            visibleWhen: { key: 'mode', values: ['spline'] },
        },
        {
            type: 'slider',
            key: 'tension',
            label: 'Curve Tension',
            min: 0,
            max: 1,
            step: 0.05,
            value: 0.5,
            group: 'Spline LUT',
            visibleWhen: { key: 'mode', values: ['spline'] },
        },
        {
            type: 'toggle',
            key: 'closedLoop',
            label: 'Closed Loop',
            value: true,
            group: 'Spline LUT',
            visibleWhen: { key: 'mode', values: ['spline'] },
        },
        {
            type: 'toggle',
            key: 'showRawCompare',
            label: 'Compare Raw-t Speed',
            value: true,
            group: 'Spline LUT',
            visibleWhen: { key: 'mode', values: ['spline'] },
        },
        {
            type: 'slider',
            key: 'boidCount',
            label: 'Flock Size',
            min: 30,
            max: 140,
            step: 5,
            value: 90,
            group: 'Boids Rules',
            visibleWhen: { key: 'mode', values: ['boids'] },
        },
        {
            type: 'slider',
            key: 'separation',
            label: 'Separation',
            min: 0.2,
            max: 3.0,
            step: 0.1,
            value: 1.5,
            group: 'Boids Rules',
            visibleWhen: { key: 'mode', values: ['boids'] },
        },
        {
            type: 'slider',
            key: 'alignment',
            label: 'Alignment',
            min: 0.2,
            max: 3.0,
            step: 0.1,
            value: 1.1,
            group: 'Boids Rules',
            visibleWhen: { key: 'mode', values: ['boids'] },
        },
        {
            type: 'slider',
            key: 'cohesion',
            label: 'Cohesion',
            min: 0.2,
            max: 3.0,
            step: 0.1,
            value: 1.0,
            group: 'Boids Rules',
            visibleWhen: { key: 'mode', values: ['boids'] },
        },
        {
            type: 'select',
            key: 'cursorBehavior',
            label: 'Cursor Force',
            value: 'attract',
            group: 'Boids Rules',
            visibleWhen: { key: 'mode', values: ['boids'] },
            options: [
                { value: 'attract', label: 'Attract' },
                { value: 'repel', label: 'Repel / Predator' },
                { value: 'orbit', label: 'Auto Orbit' },
            ],
        },
    ],
};

const WAYPOINT_COUNT = 6;
const LUT_SAMPLES = 256;
const TRAIL_LEN = 32;
const TRAIL_STEP = 1 / 60;
const MAX_BOIDS = 140;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Demo #12 — Procedural: Catmull-Rom Arc-Length LUT vs Raw-t + Boids Flocking Swarm.
 */
export class SplineBoidsLabDemo extends BaseAnimationDemo {
    public readonly meta = SPLINE_BOIDS_META;

    private _atlas: CanvasAtlas | null = null;
    private _pathGfx!: Graphics;
    private _atlasLayer!: Node;
    private _hudLabel!: Label;

    // Spline state
    private _wpX = new Float32Array(WAYPOINT_COUNT);
    private _wpY = new Float32Array(WAYPOINT_COUNT);
    private _wpNodes: Node[] = [];
    private _rocketNode!: Node;
    private _ghostNode!: Node;
    private _dragWpIdx = -1;

    private _lutS = new Float32Array(LUT_SAMPLES + 1);
    private _lutX = new Float32Array(LUT_SAMPLES + 1);
    private _lutY = new Float32Array(LUT_SAMPLES + 1);
    private _totalLen = 1;
    private _dist = 0;
    private _rawU = 0;
    private _prevRocketX = 0;
    private _prevRocketY = 0;
    private _prevGhostX = 0;
    private _prevGhostY = 0;

    // Ribbon trail circular buffer
    private _trailX = new Float32Array(TRAIL_LEN);
    private _trailY = new Float32Array(TRAIL_LEN);
    private _trailHead = 0;
    private _trailCount = 0;
    private _trailAccum = 0;

    // Boids state (Zero-GC TypedArrays)
    private _bx = new Float32Array(MAX_BOIDS);
    private _by = new Float32Array(MAX_BOIDS);
    private _bvx = new Float32Array(MAX_BOIDS);
    private _bvy = new Float32Array(MAX_BOIDS);
    private _boidNodes: Node[] = [];
    private _boidSprites: Sprite[] = [];
    private _beaconNode!: Node;

    private _time = 0;
    private _ptrActive = false;
    private _ptrX = 0;
    private _ptrY = 0;
    private _hudAccum = 0;
    private _tmpColor = new Color();

    protected onEnter(_ctx: DemoContext): void {
        this.buildAtlas();

        this._pathGfx = makeGfx('SplineAndTrailGfx', this.root);
        this._atlasLayer = makeNode('AtlasSpriteLayer', this.root);

        // Waypoints + Crafts
        this._wpNodes.length = 0;
        for (let i = 0; i < WAYPOINT_COUNT; i++) {
            this._wpNodes.push(this.makeAtlasNode('waypoint', 30, 30));
        }
        this._ghostNode = this.makeAtlasNode('ghost_craft', 40, 28);
        this._rocketNode = this.makeAtlasNode('rocket', 44, 32);

        // Boids pool + beacon (tất cả dùng chung CanvasAtlas → 1 Draw Call)
        this._beaconNode = this.makeAtlasNode('cursor_beacon', 52, 52);
        this._boidNodes.length = 0;
        this._boidSprites.length = 0;
        const boidFrame = this._atlas!.get('boid');
        for (let i = 0; i < MAX_BOIDS; i++) {
            const n = makeNode('Boid', this._atlasLayer);
            n.addComponent(UITransform).setContentSize(24, 18);
            const sp = n.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.spriteFrame = boidFrame;
            n.active = false;
            this._boidNodes.push(n);
            this._boidSprites.push(sp);
        }

        this._hudLabel = makeLabel(
            this.root,
            'Spline LUT · Drag waypoints · Cyan = Constant Arc Speed · Pink = Naive Raw-t',
            13,
            PALETTE.textDim,
            0,
            -276,
            { dynamic: true }
        );

        this.resetDefaultWaypoints();
        this.initBoids();
        this.applyModeVisibility();
    }

    private makeAtlasNode(name: string, w: number, h: number): Node {
        const n = makeNode(name, this._atlasLayer);
        n.addComponent(UITransform).setContentSize(w, h);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = this._atlas!.get(name);
        return n;
    }

    private buildAtlas(): void {
        this._atlas = new CanvasAtlas([
            {
                name: 'rocket',
                w: 44,
                h: 32,
                draw(c, w, h) {
                    const cy = h * 0.5;
                    c.beginPath();
                    c.moveTo(w - 4, cy);
                    c.lineTo(8, 4);
                    c.lineTo(15, cy);
                    c.lineTo(8, h - 4);
                    c.closePath();
                    c.fillStyle = '#2ee6ff';
                    c.fill();
                    c.strokeStyle = '#ffffff';
                    c.lineWidth = 2;
                    c.stroke();
                },
            },
            {
                name: 'ghost_craft',
                w: 40,
                h: 28,
                draw(c, w, h) {
                    const cy = h * 0.5;
                    c.beginPath();
                    c.moveTo(w - 4, cy);
                    c.lineTo(7, 4);
                    c.lineTo(13, cy);
                    c.lineTo(7, h - 4);
                    c.closePath();
                    c.fillStyle = 'rgba(255,92,154,0.85)';
                    c.fill();
                    c.strokeStyle = '#ffd1e3';
                    c.lineWidth = 1.8;
                    c.stroke();
                },
            },
            {
                name: 'boid',
                w: 26,
                h: 20,
                draw(c, w, h) {
                    const cy = h * 0.5;
                    c.beginPath();
                    c.moveTo(w - 2, cy);
                    c.lineTo(4, 3);
                    c.lineTo(9, cy);
                    c.lineTo(4, h - 3);
                    c.closePath();
                    c.fillStyle = '#ffffff';
                    c.fill();
                },
            },
            {
                name: 'waypoint',
                w: 32,
                h: 32,
                draw(c, w, h) {
                    const cx = w * 0.5;
                    const cy = h * 0.5;
                    c.beginPath();
                    c.arc(cx, cy, 11, 0, Math.PI * 2);
                    c.fillStyle = '#142447';
                    c.fill();
                    c.strokeStyle = '#ffd65c';
                    c.lineWidth = 2.6;
                    c.stroke();
                    c.fillStyle = '#ffd65c';
                    c.beginPath();
                    c.arc(cx, cy, 4, 0, Math.PI * 2);
                    c.fill();
                },
            },
            {
                name: 'cursor_beacon',
                w: 56,
                h: 56,
                draw(c, w, h) {
                    const cx = w * 0.5;
                    const cy = h * 0.5;
                    c.setLineDash([6, 5]);
                    c.strokeStyle = 'rgba(46,230,255,0.75)';
                    c.lineWidth = 2.2;
                    c.beginPath();
                    c.arc(cx, cy, 22, 0, Math.PI * 2);
                    c.stroke();
                },
            },
        ]);
    }

    private resetDefaultWaypoints(): void {
        // Cố ý đặt các đoạn dài-ngắn xen kẽ để thấy rõ sự khác biệt LUT vs Raw-t
        const coords: [number, number][] = [
            [-355, -80],
            [-280, 145],
            [-175, 175], // đoạn ngắn
            [140, 165],  // đoạn rất dài
            [355, 25],
            [110, -175],
        ];
        for (let i = 0; i < WAYPOINT_COUNT; i++) {
            this._wpX[i] = coords[i][0];
            this._wpY[i] = coords[i][1];
            this._wpNodes[i].setPosition(coords[i][0], coords[i][1], 0);
        }
        this.rebuildSplineLut();
        this._dist = 0;
        this._rawU = 0;
        this._trailHead = 0;
        this._trailCount = 0;
        this._trailAccum = 0;
        this._prevRocketX = this._lutX[0];
        this._prevRocketY = this._lutY[0];
        this._prevGhostX = this._lutX[0];
        this._prevGhostY = this._lutY[0];
    }

    private initBoids(): void {
        for (let i = 0; i < MAX_BOIDS; i++) {
            this._bx[i] = (Math.random() - 0.5) * 680;
            this._by[i] = (Math.random() - 0.5) * 380;
            const a = Math.random() * Math.PI * 2;
            const spd = 130 + Math.random() * 90;
            this._bvx[i] = Math.cos(a) * spd;
            this._bvy[i] = Math.sin(a) * spd;
        }
    }

    private applyModeVisibility(): void {
        const mode = this.str('mode');
        const isSpline = mode === 'spline';
        for (let i = 0; i < WAYPOINT_COUNT; i++) this._wpNodes[i].active = isSpline;
        this._rocketNode.active = isSpline;
        this._ghostNode.active = isSpline && this.bool('showRawCompare');

        const bCount = Math.round(this.num('boidCount'));
        this._beaconNode.active = !isSpline;
        for (let i = 0; i < MAX_BOIDS; i++) {
            this._boidNodes[i].active = !isSpline && i < bCount;
        }
        if (!isSpline) this._pathGfx.clear();
    }

    protected onParamChanged(key: string, _value: DemoParamValue): void {
        if (key === 'mode' || key === 'boidCount' || key === 'showRawCompare') {
            this.applyModeVisibility();
            if (key === 'mode') playFlip();
        } else if (key === 'tension' || key === 'closedLoop') {
            this.rebuildSplineLut();
            this._trailCount = 0;
            this._trailAccum = 0;
        }
    }

    protected onAction(actionId: string): void {
        if (actionId === 'randomize') {
            if (this.str('mode') === 'spline') {
                for (let i = 0; i < WAYPOINT_COUNT; i++) {
                    const baseAngle = (i / WAYPOINT_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
                    const rx = 200 + Math.random() * 175;
                    const ry = 100 + Math.random() * 105;
                    this._wpX[i] = Math.cos(baseAngle) * rx;
                    this._wpY[i] = Math.sin(baseAngle) * ry;
                    this._wpNodes[i].setPosition(this._wpX[i], this._wpY[i], 0);
                }
                this.rebuildSplineLut();
                this._trailCount = 0;
                this._trailAccum = 0;
            } else {
                this.initBoids();
            }
            playPop();
        }
    }

    protected onReplay(): void {
        this.resetDefaultWaypoints();
        this.initBoids();
        this.applyModeVisibility();
        playFlip();
    }

    public onPointerDown(x: number, y: number): void {
        this._ptrActive = true;
        this._ptrX = x;
        this._ptrY = y;
        if (this.str('mode') === 'spline') {
            let best = -1;
            let bestD2 = 34 * 34;
            for (let i = 0; i < WAYPOINT_COUNT; i++) {
                const dx = x - this._wpX[i];
                const dy = y - this._wpY[i];
                const d2 = dx * dx + dy * dy;
                if (d2 < bestD2) {
                    bestD2 = d2;
                    best = i;
                }
            }
            this._dragWpIdx = best;
            if (best >= 0) playPop();
        }
    }

    public onPointerMove(x: number, y: number, isDown: boolean): void {
        this._ptrX = x;
        this._ptrY = y;
        this._ptrActive = isDown;
        if (this.str('mode') === 'spline' && isDown && this._dragWpIdx >= 0) {
            const cx = math.clamp(x, -420, 420);
            const cy = math.clamp(y, -230, 230);
            this._wpX[this._dragWpIdx] = cx;
            this._wpY[this._dragWpIdx] = cy;
            this._wpNodes[this._dragWpIdx].setPosition(cx, cy, 0);
            this.rebuildSplineLut();
        }
    }

    public onPointerUp(_x: number, _y: number): void {
        this._dragWpIdx = -1;
        this._ptrActive = false;
    }

    private evalCatmullRom(u: number, out: [number, number]): void {
        const n = WAYPOINT_COUNT;
        const closed = this.bool('closedLoop');
        const tau = this.num('tension');
        const segCount = closed ? n : n - 1;
        const clampedU = closed ? ((u % 1) + 1) % 1 : math.clamp01(u);
        const scaled = clampedU * segCount;
        let seg = Math.floor(scaled);
        if (seg >= segCount) seg = segCount - 1;
        const t = scaled - seg;

        const idx1 = seg % n;
        const idx2 = (seg + 1) % n;
        const idx0 = closed ? (seg - 1 + n) % n : Math.max(0, seg - 1);
        const idx3 = closed ? (seg + 2) % n : Math.min(n - 1, seg + 2);

        const p0x = this._wpX[idx0];
        const p0y = this._wpY[idx0];
        const p1x = this._wpX[idx1];
        const p1y = this._wpY[idx1];
        const p2x = this._wpX[idx2];
        const p2y = this._wpY[idx2];
        const p3x = this._wpX[idx3];
        const p3y = this._wpY[idx3];

        const m0x = tau * (p2x - p0x);
        const m0y = tau * (p2y - p0y);
        const m1x = tau * (p3x - p1x);
        const m1y = tau * (p3y - p1y);

        const t2 = t * t;
        const t3 = t2 * t;
        const h00 = 2 * t3 - 3 * t2 + 1;
        const h10 = t3 - 2 * t2 + t;
        const h01 = -2 * t3 + 3 * t2;
        const h11 = t3 - t2;

        out[0] = h00 * p1x + h10 * m0x + h01 * p2x + h11 * m1x;
        out[1] = h00 * p1y + h10 * m0y + h01 * p2y + h11 * m1y;
    }

    private _evalPair: [number, number] = [0, 0];

    private rebuildSplineLut(): void {
        let acc = 0;
        for (let i = 0; i <= LUT_SAMPLES; i++) {
            this.evalCatmullRom(i / LUT_SAMPLES, this._evalPair);
            this._lutX[i] = this._evalPair[0];
            this._lutY[i] = this._evalPair[1];
            if (i > 0) {
                acc += Math.hypot(this._lutX[i] - this._lutX[i - 1], this._lutY[i] - this._lutY[i - 1]);
            }
            this._lutS[i] = acc;
        }
        this._totalLen = Math.max(1, acc);
    }

    private sampleByArcLength(dist: number, out: [number, number]): void {
        const s = ((dist % this._totalLen) + this._totalLen) % this._totalLen;
        let lo = 0;
        let hi = LUT_SAMPLES;
        while (lo + 1 < hi) {
            const mid = (lo + hi) >> 1;
            if (this._lutS[mid] <= s) lo = mid;
            else hi = mid;
        }
        const s0 = this._lutS[lo];
        const s1 = this._lutS[hi];
        const f = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
        out[0] = math.lerp(this._lutX[lo], this._lutX[hi], f);
        out[1] = math.lerp(this._lutY[lo], this._lutY[hi], f);
    }

    protected onUpdate(dt: number): void {
        this._time += dt;
        const mode = this.str('mode');
        if (mode === 'spline') {
            this.updateSpline(dt);
        } else {
            this.updateBoids(dt);
        }
    }

    private updateSpline(dt: number): void {
        const speed = this.num('speed');
        const closed = this.bool('closedLoop');

        this._dist += speed * dt;
        if (this._dist >= this._totalLen) {
            this._dist -= this._totalLen;
            if (!closed) {
                this._trailCount = 0;
                this._trailAccum = 0;
            }
        }
        this._rawU += (speed / this._totalLen) * dt;
        if (this._rawU >= 1) this._rawU -= 1;

        this.sampleByArcLength(this._dist, this._evalPair);
        const rx = this._evalPair[0];
        const ry = this._evalPair[1];
        this._rocketNode.setPosition(rx, ry, 0);
        const rdx = rx - this._prevRocketX;
        const rdy = ry - this._prevRocketY;
        if (rdx * rdx + rdy * rdy > 0.04) {
            this._rocketNode.angle = Math.atan2(rdy, rdx) * RAD_TO_DEG;
        }
        this._prevRocketX = rx;
        this._prevRocketY = ry;

        if (dt > 0) {
            this._trailAccum += dt;
            while (this._trailAccum >= TRAIL_STEP) {
                this._trailAccum -= TRAIL_STEP;
                let distance = this._dist - speed * this._trailAccum;
                if (distance < 0) {
                    if (!closed) continue;
                    distance += this._totalLen;
                }
                this.sampleByArcLength(distance, this._evalPair);
                this._trailX[this._trailHead] = this._evalPair[0];
                this._trailY[this._trailHead] = this._evalPair[1];
                this._trailHead = (this._trailHead + 1) % TRAIL_LEN;
                if (this._trailCount < TRAIL_LEN) this._trailCount++;
            }
        }

        const showRaw = this.bool('showRawCompare');
        this._ghostNode.active = showRaw;
        if (showRaw) {
            this.evalCatmullRom(this._rawU, this._evalPair);
            const gx = this._evalPair[0];
            const gy = this._evalPair[1];
            this._ghostNode.setPosition(gx, gy, 0);
            const gdx = gx - this._prevGhostX;
            const gdy = gy - this._prevGhostY;
            if (gdx * gdx + gdy * gdy > 0.04) {
                this._ghostNode.angle = Math.atan2(gdy, gdx) * RAD_TO_DEG;
            }
            this._prevGhostX = gx;
            this._prevGhostY = gy;
        }

        // Vẽ đường cong + vạch chia đều khoảng cách LUT + ribbon trail
        const g = this._pathGfx;
        g.clear();
        g.strokeColor = this._tmpColor.set(64, 98, 165, 165);
        g.lineWidth = 2.5;
        g.moveTo(this._lutX[0], this._lutY[0]);
        for (let i = 1; i <= LUT_SAMPLES; i++) {
            g.lineTo(this._lutX[i], this._lutY[i]);
        }
        g.stroke();

        // Dấu chấm cách đều 55px chứng minh tốc độ LUT đồng nhất
        g.fillColor = this._tmpColor.set(46, 230, 255, 110);
        for (let s = 0; s < this._totalLen; s += 55) {
            this.sampleByArcLength(s, this._evalPair);
            g.circle(this._evalPair[0], this._evalPair[1], 2.5);
        }
        g.fill();

        // Ribbon trail mượt sau phi thuyền Cyan
        if (this._trailCount >= 2) {
            for (let k = 1; k < this._trailCount; k++) {
                const i0 = (this._trailHead - this._trailCount + k - 1 + TRAIL_LEN) % TRAIL_LEN;
                const i1 = (this._trailHead - this._trailCount + k + TRAIL_LEN) % TRAIL_LEN;
                const frac = k / this._trailCount;
                g.strokeColor = this._tmpColor.set(46, 230, 255, Math.round(frac * 210));
                g.lineWidth = 1.5 + frac * 7;
                g.moveTo(this._trailX[i0], this._trailY[i0]);
                g.lineTo(this._trailX[i1], this._trailY[i1]);
                g.stroke();
            }
        }

        this._hudAccum += dt;
        if (this._hudAccum >= 0.1) {
            this._hudAccum = 0;
            this._hudLabel.string = `LUT LEN ${Math.round(this._totalLen)}px · Drag gold waypoints · Cyan = Constant Speed · Pink = Raw-t`;
        }
    }

    private updateBoids(dt: number): void {
        const count = Math.round(this.num('boidCount'));
        const wSep = this.num('separation');
        const wAli = this.num('alignment');
        const wCoh = this.num('cohesion');
        const behavior = this.str('cursorBehavior');

        // Tâm dẫn hướng của bầy
        let targetX = this._ptrX;
        let targetY = this._ptrY;
        if (behavior === 'orbit' || !this._ptrActive) {
            targetX = Math.sin(this._time * 0.9) * 260;
            targetY = Math.cos(this._time * 1.45) * 145;
        }
        this._beaconNode.setPosition(targetX, targetY, 0);
        this._beaconNode.angle = this._time * 45;

        const sepDistSq = 36 * 36;
        const percDistSq = 84 * 84;
        const maxSpeed = 235;
        const minSpeed = 105;

        for (let i = 0; i < count; i++) {
            const x = this._bx[i];
            const y = this._by[i];
            let sepX = 0;
            let sepY = 0;
            let aliX = 0;
            let aliY = 0;
            let cohX = 0;
            let cohY = 0;
            let neighbors = 0;

            for (let j = 0; j < count; j++) {
                if (i === j) continue;
                const dx = this._bx[j] - x;
                const dy = this._by[j] - y;
                const d2 = dx * dx + dy * dy;
                if (d2 > percDistSq || d2 < 1e-4) continue;
                neighbors++;
                aliX += this._bvx[j];
                aliY += this._bvy[j];
                cohX += this._bx[j];
                cohY += this._by[j];
                if (d2 < sepDistSq) {
                    const invD = 1 / Math.sqrt(d2);
                    sepX -= dx * invD;
                    sepY -= dy * invD;
                }
            }

            let ax = sepX * 145 * wSep;
            let ay = sepY * 145 * wSep;
            if (neighbors > 0) {
                ax += (aliX / neighbors - this._bvx[i]) * 1.6 * wAli;
                ay += (aliY / neighbors - this._bvy[i]) * 1.6 * wAli;
                ax += (cohX / neighbors - x) * 1.4 * wCoh;
                ay += (cohY / neighbors - y) * 1.4 * wCoh;
            }

            // Lực con trỏ (Attract / Repel / Orbit)
            const tdx = targetX - x;
            const tdy = targetY - y;
            const td = Math.hypot(tdx, tdy) + 1;
            if (behavior === 'repel') {
                if (td < 190) {
                    ax -= (tdx / td) * 460;
                    ay -= (tdy / td) * 460;
                }
            } else {
                ax += (tdx / td) * 165;
                ay += (tdy / td) * 165;
            }

            // Soft arena boundary steering
            if (x < -410) ax += (-410 - x) * 5;
            else if (x > 410) ax -= (x - 410) * 5;
            if (y < -230) ay += (-230 - y) * 5;
            else if (y > 220) ay -= (y - 220) * 5;

            let vx = this._bvx[i] + ax * dt;
            let vy = this._bvy[i] + ay * dt;
            const spd = Math.hypot(vx, vy) || 1;
            const clamped = math.clamp(spd, minSpeed, maxSpeed);
            vx = (vx / spd) * clamped;
            vy = (vy / spd) * clamped;

            this._bvx[i] = vx;
            this._bvy[i] = vy;
            this._bx[i] = x + vx * dt;
            this._by[i] = y + vy * dt;

            const node = this._boidNodes[i];
            node.setPosition(this._bx[i], this._by[i], 0);
            node.angle = Math.atan2(vy, vx) * RAD_TO_DEG;

            // Nhuộm màu nhẹ theo tốc độ để thấy làn sóng chuyển động trong bầy
            const k = (clamped - minSpeed) / (maxSpeed - minSpeed);
            this._tmpColor.set(
                Math.round(46 + k * 200),
                Math.round(230 - k * 90),
                255,
                235
            );
            this._boidSprites[i].color = this._tmpColor;
        }

        this._hudAccum += dt;
        if (this._hudAccum >= 0.1) {
            this._hudAccum = 0;
            this._hudLabel.string = `BOIDS: ${count} agents (1 Draw Call) · Move pointer on stage (${behavior.toUpperCase()})`;
        }
    }

    public getCodeSnippet(): string {
        if (this.str('mode') === 'boids') {
            return [
                `// ${this.meta.title} — Zero-GC Boids Flocking (Cocos 3.7.3)`,
                `const separation = ${fmtValue(this.num('separation'))};`,
                `const alignment = ${fmtValue(this.num('alignment'))};`,
                `const cohesion = ${fmtValue(this.num('cohesion'))};`,
                ``,
                `ax += sepX * 145 * separation;`,
                `ax += (avgVx - vx[i]) * 1.6 * alignment;`,
                `ax += (avgX - px[i]) * 1.4 * cohesion;`,
                `node.angle = Math.atan2(vy[i], vx[i]) * (180 / Math.PI);`,
            ].join('\n');
        }
        return [
            `// ${this.meta.title} — Catmull-Rom Arc-Length LUT (Cocos 3.7.3)`,
            `const speed = ${fmtValue(this.num('speed'))}; // px/s không đổi`,
            `const tension = ${fmtValue(this.num('tension'))};`,
            ``,
            `// Binary search trên bảng lutS[] đã tích phân độ dài cung`,
            `dist = (dist + speed * dt) % totalLen;`,
            `const pos = sampleByArcLength(dist);`,
            `craft.setPosition(pos.x, pos.y, 0);`,
            `craft.angle = Math.atan2(pos.y - prevY, pos.x - prevX) * (180 / Math.PI);`,
        ].join('\n');
    }

    protected onExit(): void {
        this._wpNodes.length = 0;
        this._boidNodes.length = 0;
        this._boidSprites.length = 0;
        this._atlas?.destroy();
        this._atlas = null;
    }
}

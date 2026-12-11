import { Color, Graphics, Label, math, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { damp } from '../core/AnimationUtils';
import { playFlip, playImpact, playPop, playWhoosh } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { CanvasAtlas, roundRectPath } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

export const ELEMENTAL_SPELL_META: DemoMeta = {
    id: 'elemental-spell-vfx',
    title: 'Elemental Spellbook & Weather VFX',
    category: 'particles-vfx',
    description:
        'Engine particle Zero-GC dùng TypedArray + CanvasAtlas 1 Draw Call cho 200 hạt: Pháo hoa & Confetti, Lửa trại + Tàn lửa, Mưa giông & Gợn nước, Cổng dịch chuyển Magic Circle và Cột sét Tesla.',
    tags: ['Particles', 'CanvasAtlas', 'Zero-GC', 'Weather', 'Magic Circle', 'Lightning'],
    sourcePath: 'assets/scripts/demos/ElementalSpellVfxDemo.ts',
    skillRef: '.agents/skills/cocos-373-tween-and-juice/references/game-feel-and-juice.md',
    params: [
        {
            type: 'select',
            key: 'preset',
            label: 'Spell / Weather',
            value: 'fireworks',
            group: 'Spell / Weather',
            options: [
                { value: 'fireworks', label: 'Fireworks & Confetti' },
                { value: 'campfire', label: 'Campfire & Embers' },
                { value: 'rain-storm', label: 'Rain & Ripples' },
                { value: 'portal-summon', label: 'Portal & Magic Circle' },
                { value: 'tesla-arcs', label: 'Tesla Lightning Coils' },
            ],
        },
        { type: 'action', key: 'cast-burst', label: 'Cast Burst / Volley', style: 'primary', group: 'Spell / Weather' },
        { type: 'action', key: 'next-preset', label: 'Cycle Element', group: 'Spell / Weather' },
        { type: 'slider', key: 'emissionRate', label: 'Emission Rate', min: 0.3, max: 2.5, step: 0.1, value: 1.0, unit: 'x', group: 'Physics' },
        { type: 'slider', key: 'wind', label: 'Wind Force', min: -240, max: 240, step: 10, value: 20, group: 'Physics' },
        { type: 'slider', key: 'gravity', label: 'Gravity', min: 0, max: 650, step: 25, value: 280, group: 'Physics' },
        { type: 'slider', key: 'particleScale', label: 'Particle Scale', min: 0.5, max: 1.8, step: 0.05, value: 1.0, unit: 'x', group: 'Visuals' },
    ],
};

const MAX_PARTICLES = 200;
const MAX_ROCKETS = 8;
const PRESET_ORDER = ['fireworks', 'campfire', 'rain-storm', 'portal-summon', 'tesla-arcs'];
const ROCKET_TRAIL_RATE = 45;
const ARC_REFRESH_STEP = 0.05;
const RAD_TO_DEG = 180 / Math.PI;

const KIND_GLOW = 0;
const KIND_SPARK = 1;
const KIND_SHARD = 2;
const KIND_SMOKE = 3;
const KIND_RING = 4;
/** Kích thước gốc của frame atlas theo kind (glow, spark, shard, smoke, ring) → hạt không bị kéo méo. */
const KIND_SIZES = [
    [64, 64],
    [48, 14],
    [22, 14],
    [72, 72],
    [80, 80],
];
const FIREWORK_PALETTES = [
    [46, 230, 255],
    [255, 92, 154],
    [255, 214, 92],
    [75, 227, 154],
    [155, 123, 255],
];
/** Số điểm tối đa của một tia sét (segs + 1). */
const ARC_MAX_POINTS = 11;

/**
 * Demo #10 — Particles, Weather & Spell VFX.
 * Toàn bộ 200 sprite hạt + 2 vòng rune chia sẻ cùng 1 CanvasAtlas texture → batch thành 1 Draw Call.
 */
export class ElementalSpellVfxDemo extends BaseAnimationDemo {
    public readonly meta = ELEMENTAL_SPELL_META;

    private _atlas: CanvasAtlas | null = null;
    private _frames: (SpriteFrame | null)[] = [];
    private _fxGfx!: Graphics;
    private _visualLayer!: Node;
    private _runeOuter!: Node;
    private _runeInner!: Node;
    private _hudLabel!: Label;

    private _nodes: Node[] = [];
    private _sprites: Sprite[] = [];
    private _transforms: UITransform[] = [];
    private _campfireGlow!: Node;
    private _nodeKinds = new Int8Array(MAX_PARTICLES);
    private _freeHead = 0;

    // Flat TypedArray buffers (Zero-GC)
    private _active = new Uint8Array(MAX_PARTICLES);
    private _kind = new Uint8Array(MAX_PARTICLES);
    private _px = new Float32Array(MAX_PARTICLES);
    private _py = new Float32Array(MAX_PARTICLES);
    private _vx = new Float32Array(MAX_PARTICLES);
    private _vy = new Float32Array(MAX_PARTICLES);
    private _age = new Float32Array(MAX_PARTICLES);
    private _life = new Float32Array(MAX_PARTICLES);
    private _s0 = new Float32Array(MAX_PARTICLES);
    private _s1 = new Float32Array(MAX_PARTICLES);
    private _syMul = new Float32Array(MAX_PARTICLES);
    private _rot = new Float32Array(MAX_PARTICLES);
    private _vrot = new Float32Array(MAX_PARTICLES);
    private _r = new Uint8Array(MAX_PARTICLES);
    private _g = new Uint8Array(MAX_PARTICLES);
    private _b = new Uint8Array(MAX_PARTICLES);
    private _a0 = new Uint8Array(MAX_PARTICLES);
    private _drag = new Float32Array(MAX_PARTICLES);
    private _gravMul = new Float32Array(MAX_PARTICLES);
    private _orientVel = new Uint8Array(MAX_PARTICLES);

    // Firework rockets
    private _rkActive = new Uint8Array(MAX_ROCKETS);
    private _rkX = new Float32Array(MAX_ROCKETS);
    private _rkY = new Float32Array(MAX_ROCKETS);
    private _rkVx = new Float32Array(MAX_ROCKETS);
    private _rkVy = new Float32Array(MAX_ROCKETS);
    private _rkHue = new Uint8Array(MAX_ROCKETS);

    private _time = 0;
    private _emitAccum = 0;
    private _trailAccum = new Float32Array(MAX_ROCKETS);
    private _rocketTimer = 0.2;
    private _lightningFlash = 0;
    private _arcTimer = 0;
    private _arcRefreshTimer = 0;
    private _hudAccum = 0;
    private _activeCount = 0;

    private _pointerDown = false;
    private _ptrX = 0;
    private _ptrY = 40;
    private _orbX = 0;
    private _orbY = 40;

    private _tmpColor = new Color();
    private _arcX = new Float32Array(3 * ARC_MAX_POINTS);
    private _arcY = new Float32Array(3 * ARC_MAX_POINTS);
    private _arcOrbX = 0;
    private _arcOrbY = 0;

    protected onEnter(_ctx: DemoContext): void {
        this.buildAtlas();
        this._frames = [
            this._atlas!.get('glow'),
            this._atlas!.get('spark'),
            this._atlas!.get('shard'),
            this._atlas!.get('smoke'),
            this._atlas!.get('ring'),
        ];

        this._fxGfx = makeGfx('BackdropGfx', this.root);
        this._visualLayer = makeNode('VisualAtlasLayer', this.root);

        // Hai vòng tròn phép (dùng chung CanvasAtlas nên batch cùng 200 hạt)
        this._runeOuter = this.makeAtlasNode('rune_outer', 270, 270);
        this._runeInner = this.makeAtlasNode('rune_inner', 182, 182);
        this._runeOuter.setPosition(0, 10, 0);
        this._runeInner.setPosition(0, 10, 0);

        // Đĩa sáng mềm dưới đống lửa (frame glow, cùng atlas → batch chung với hạt)
        this._campfireGlow = this.makeAtlasNode('glow', 280, 180);
        this._campfireGlow.setPosition(0, -172, 0);
        this._campfireGlow.getComponent(Sprite)!.color = new Color(255, 110, 35, 90);

        this._nodes.length = 0;
        this._sprites.length = 0;
        this._transforms.length = 0;
        for (let i = 0; i < MAX_PARTICLES; i++) {
            const n = makeNode('P', this._visualLayer);
            const tr = n.addComponent(UITransform);
            tr.setContentSize(KIND_SIZES[0][0], KIND_SIZES[0][1]);
            this._transforms.push(tr);
            const sp = n.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.spriteFrame = this._frames[0];
            n.active = false;
            this._nodes.push(n);
            this._sprites.push(sp);
            this._nodeKinds[i] = 0;
        }

        this._hudLabel = makeLabel(
            this.root,
            'ACTIVE 0 / 200 · Click or drag stage to cast',
            13,
            PALETTE.textDim,
            0,
            -278,
            { dynamic: true }
        );

        this.setupPreset(this.str('preset'));
    }

    private makeAtlasNode(frameName: string, w: number, h: number): Node {
        const n = makeNode(frameName, this._visualLayer);
        n.addComponent(UITransform).setContentSize(w, h);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = this._atlas?.get(frameName) ?? null;
        n.active = false;
        return n;
    }

    private buildAtlas(): void {
        this._atlas = new CanvasAtlas([
            {
                name: 'glow',
                w: 64,
                h: 64,
                draw(c, w, h) {
                    const g = c.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, 30);
                    g.addColorStop(0, 'rgba(255,255,255,1)');
                    g.addColorStop(0.38, 'rgba(255,255,255,0.65)');
                    g.addColorStop(1, 'rgba(255,255,255,0)');
                    c.fillStyle = g;
                    c.fillRect(0, 0, w, h);
                },
            },
            {
                name: 'spark',
                w: 48,
                h: 14,
                draw(c, w, h) {
                    const g = c.createLinearGradient(0, 0, w, 0);
                    g.addColorStop(0, 'rgba(255,255,255,0)');
                    g.addColorStop(0.6, 'rgba(255,255,255,0.85)');
                    g.addColorStop(1, 'rgba(255,255,255,1)');
                    c.fillStyle = g;
                    c.beginPath();
                    c.ellipse(w * 0.5, h * 0.5, w * 0.48, h * 0.36, 0, 0, Math.PI * 2);
                    c.fill();
                },
            },
            {
                name: 'shard',
                w: 22,
                h: 14,
                draw(c, w, h) {
                    roundRectPath(c, 2, 2, w - 4, h - 4, 3);
                    c.fillStyle = '#ffffff';
                    c.fill();
                },
            },
            {
                name: 'smoke',
                w: 72,
                h: 72,
                draw(c, w, h) {
                    const blobs = [
                        [36, 36, 26], [26, 32, 18], [46, 34, 18], [36, 45, 19],
                    ];
                    for (const [bx, by, br] of blobs) {
                        const g = c.createRadialGradient(bx, by, 2, bx, by, br);
                        g.addColorStop(0, 'rgba(255,255,255,0.42)');
                        g.addColorStop(1, 'rgba(255,255,255,0)');
                        c.fillStyle = g;
                        c.beginPath();
                        c.arc(bx, by, br, 0, Math.PI * 2);
                        c.fill();
                    }
                },
            },
            {
                name: 'ring',
                w: 80,
                h: 80,
                draw(c, w, h) {
                    c.strokeStyle = 'rgba(255,255,255,0.9)';
                    c.lineWidth = 4;
                    c.beginPath();
                    c.arc(w * 0.5, h * 0.5, 34, 0, Math.PI * 2);
                    c.stroke();
                },
            },
            {
                name: 'rune_outer',
                w: 260,
                h: 260,
                draw(c, w, h) {
                    const cx = w * 0.5;
                    const cy = h * 0.5;
                    c.strokeStyle = 'rgba(155,123,255,0.9)';
                    c.lineWidth = 3;
                    c.beginPath();
                    c.arc(cx, cy, 120, 0, Math.PI * 2);
                    c.stroke();
                    c.strokeStyle = 'rgba(46,230,255,0.85)';
                    c.lineWidth = 1.8;
                    c.beginPath();
                    c.arc(cx, cy, 104, 0, Math.PI * 2);
                    c.stroke();
                    // Hexagram 2 tam giác lồng nhau
                    for (let t = 0; t < 2; t++) {
                        c.beginPath();
                        for (let i = 0; i < 3; i++) {
                            const a = (i * Math.PI * 2) / 3 + t * Math.PI;
                            const px = cx + Math.cos(a) * 102;
                            const py = cy + Math.sin(a) * 102;
                            if (i === 0) c.moveTo(px, py);
                            else c.lineTo(px, py);
                        }
                        c.closePath();
                        c.strokeStyle = t === 0 ? 'rgba(46,230,255,0.75)' : 'rgba(255,92,154,0.75)';
                        c.lineWidth = 2;
                        c.stroke();
                    }
                    // 12 vạch rune xung quanh viền
                    c.strokeStyle = 'rgba(255,214,92,0.85)';
                    c.lineWidth = 2;
                    for (let i = 0; i < 12; i++) {
                        const a = (i * Math.PI * 2) / 12;
                        c.beginPath();
                        c.moveTo(cx + Math.cos(a) * 106, cy + Math.sin(a) * 106);
                        c.lineTo(cx + Math.cos(a) * 118, cy + Math.sin(a) * 118);
                        c.stroke();
                    }
                },
            },
            {
                name: 'rune_inner',
                w: 170,
                h: 170,
                draw(c, w, h) {
                    const cx = w * 0.5;
                    const cy = h * 0.5;
                    c.strokeStyle = 'rgba(46,230,255,0.9)';
                    c.lineWidth = 2.4;
                    c.beginPath();
                    c.arc(cx, cy, 74, 0, Math.PI * 2);
                    c.stroke();
                    c.beginPath();
                    for (let i = 0; i < 4; i++) {
                        const a = (i * Math.PI) / 2;
                        const px = cx + Math.cos(a) * 72;
                        const py = cy + Math.sin(a) * 72;
                        if (i === 0) c.moveTo(px, py);
                        else c.lineTo(px, py);
                    }
                    c.closePath();
                    c.strokeStyle = 'rgba(255,214,92,0.85)';
                    c.lineWidth = 2;
                    c.stroke();
                    const g = c.createRadialGradient(cx, cy, 2, cx, cy, 50);
                    g.addColorStop(0, 'rgba(46,230,255,0.35)');
                    g.addColorStop(1, 'rgba(46,230,255,0)');
                    c.fillStyle = g;
                    c.beginPath();
                    c.arc(cx, cy, 50, 0, Math.PI * 2);
                    c.fill();
                },
            },
        ]);
    }

    private clearAllParticles(): void {
        for (let i = 0; i < MAX_PARTICLES; i++) {
            this._active[i] = 0;
            this._nodes[i].active = false;
        }
        for (let i = 0; i < MAX_ROCKETS; i++) this._rkActive[i] = 0;
        this._activeCount = 0;
        this._freeHead = 0;
    }

    private setupPreset(preset: string): void {
        this.clearAllParticles();
        this._fxGfx.clear();
        this._runeOuter.active = preset === 'portal-summon';
        this._runeInner.active = preset === 'portal-summon';
        this._campfireGlow.active = preset === 'campfire';
        this._emitAccum = 0;
        this._rocketTimer = 0.05;
        this._arcTimer = 0;
        this._arcRefreshTimer = 0;
        this._lightningFlash = 0;

        if (preset === 'fireworks') {
            this.detonateFirework(-110, 95, 0);
            this.detonateFirework(125, 115, 2);
            this.launchRocket();
            this._rkY[0] = -40;
        } else if (preset === 'campfire') {
            for (let i = 0; i < 28; i++) this.spawnCampfireParticle(true);
        } else if (preset === 'rain-storm') {
            for (let i = 0; i < 42; i++) {
                this.spawnRainDrop(-420 + Math.random() * 840, -180 + Math.random() * 440);
            }
        } else if (preset === 'portal-summon') {
            for (let i = 0; i < 36; i++) this.spawnPortalParticle();
        } else if (preset === 'tesla-arcs') {
            this.sampleTeslaArcs(0);
            this.spawnTeslaSparks(-245, 70, 8);
            this.spawnTeslaSparks(245, 70, 8);
        }
    }

    protected onParamChanged(key: string, _value: DemoParamValue): void {
        if (key === 'preset') {
            this.setupPreset(this.str('preset'));
            playWhoosh();
        }
    }

    protected onAction(actionId: string): void {
        if (actionId === 'cast-burst') {
            this.triggerBurst(0, 60);
        } else if (actionId === 'next-preset') {
            const cur = this.str('preset');
            const idx = (PRESET_ORDER.indexOf(cur) + 1) % PRESET_ORDER.length;
            this.setParamFromDemo('preset', PRESET_ORDER[idx]);
        }
    }

    protected onReplay(): void {
        this.setupPreset(this.str('preset'));
        playWhoosh();
    }

    public onPointerDown(x: number, y: number): void {
        this._pointerDown = true;
        this._ptrX = x;
        this._ptrY = y;
        this.triggerBurst(x, y);
    }

    public onPointerMove(x: number, y: number, isDown: boolean): void {
        this._pointerDown = isDown;
        this._ptrX = x;
        this._ptrY = y;
    }

    public onPointerUp(_x: number, _y: number): void {
        this._pointerDown = false;
    }

    private triggerBurst(x: number, y: number): void {
        const preset = this.str('preset');
        if (preset === 'fireworks') {
            this.detonateFirework(x, math.clamp(y, -40, 220), Math.floor(Math.random() * 5));
            playPop();
        } else if (preset === 'campfire') {
            for (let i = 0; i < 24; i++) {
                this.spawnParticle(
                    KIND_SHARD,
                    (Math.random() - 0.5) * 40,
                    -165,
                    (Math.random() - 0.5) * 190 + this.num('wind') * 0.4,
                    180 + Math.random() * 240,
                    0.9 + Math.random() * 0.6,
                    0.45,
                    0.08,
                    1,
                    255,
                    160 + Math.floor(Math.random() * 80),
                    60,
                    240,
                    1.2,
                    0.25,
                    false
                );
            }
            playWhoosh();
        } else if (preset === 'rain-storm') {
            this._lightningFlash = 1.0;
            this._arcRefreshTimer = 0;
            this.sampleLightningArc(0, 0, 270, this._ptrX, -195, 0);
            this.ctx.fx.addTrauma(0.28);
            this.spawnTeslaSparks(x, -195, 16);
            playImpact();
        } else if (preset === 'portal-summon') {
            this.spawnParticle(KIND_RING, 0, 10, 0, 0, 0.55, 0.6, 4.4, 1, 46, 230, 255, 220, 0, 0, false);
            for (let i = 0; i < 26; i++) this.spawnPortalParticle();
            playFlip();
        } else if (preset === 'tesla-arcs') {
            this.spawnTeslaSparks(x, y, 18);
            playPop();
        }
    }

    private allocSlot(): number {
        for (let k = 0; k < MAX_PARTICLES; k++) {
            const idx = (this._freeHead + k) % MAX_PARTICLES;
            if (this._active[idx] === 0) {
                this._freeHead = (idx + 1) % MAX_PARTICLES;
                return idx;
            }
        }
        // Tái sử dụng slot cũ nhất nếu đã đầy 200 hạt
        const victim = this._freeHead;
        this._freeHead = (this._freeHead + 1) % MAX_PARTICLES;
        return victim;
    }

    private spawnParticle(
        kind: number,
        x: number,
        y: number,
        vx: number,
        vy: number,
        life: number,
        s0: number,
        s1: number,
        syMul: number,
        r: number,
        g: number,
        b: number,
        a0: number,
        drag: number,
        gravMul: number,
        orientVel: boolean,
        rot = 0,
        vrot = 0
    ): void {
        const i = this.allocSlot();
        this._active[i] = 1;
        this._kind[i] = kind;
        this._px[i] = x;
        this._py[i] = y;
        this._vx[i] = vx;
        this._vy[i] = vy;
        this._age[i] = 0;
        this._life[i] = Math.max(0.05, life);
        this._s0[i] = s0;
        this._s1[i] = s1;
        this._syMul[i] = syMul;
        this._rot[i] = rot;
        this._vrot[i] = vrot;
        this._r[i] = r;
        this._g[i] = g;
        this._b[i] = b;
        this._a0[i] = a0;
        this._drag[i] = drag;
        this._gravMul[i] = gravMul;
        this._orientVel[i] = orientVel ? 1 : 0;

        const n = this._nodes[i];
        if (this._nodeKinds[i] !== kind) {
            this._nodeKinds[i] = kind;
            this._sprites[i].spriteFrame = this._frames[kind];
            this._transforms[i].setContentSize(KIND_SIZES[kind][0], KIND_SIZES[kind][1]);
        }
        n.active = true;
    }

    private launchRocket(): void {
        for (let i = 0; i < MAX_ROCKETS; i++) {
            if (this._rkActive[i] === 0) {
                this._rkActive[i] = 1;
                this._trailAccum[i] = 0;
                this._rkX[i] = (Math.random() - 0.5) * 440;
                this._rkY[i] = -235;
                this._rkVx[i] = (Math.random() - 0.5) * 90;
                this._rkVy[i] = 430 + Math.random() * 140;
                this._rkHue[i] = Math.floor(Math.random() * 5);
                return;
            }
        }
    }

    private detonateFirework(x: number, y: number, paletteIdx: number): void {
        const palettes = FIREWORK_PALETTES;
        const col = palettes[paletteIdx % palettes.length];
        // Vòng shock ring tâm vụ nổ
        this.spawnParticle(KIND_RING, x, y, 0, 0, 0.42, 0.2, 1.7, 1, col[0], col[1], col[2], 220, 0, 0, false);
        // 30 tia pháo hoa
        for (let k = 0; k < 30; k++) {
            const a = (k / 30) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
            const spd = 140 + Math.random() * 210;
            this.spawnParticle(
                KIND_SPARK,
                x,
                y,
                Math.cos(a) * spd,
                Math.sin(a) * spd,
                0.65 + Math.random() * 0.45,
                1.6,
                0.4,
                1.2,
                col[0],
                col[1],
                col[2],
                255,
                2.2,
                0.75,
                true
            );
        }
        // Confetti lượn sóng
        for (let k = 0; k < 10; k++) {
            const c2 = palettes[(paletteIdx + k) % palettes.length];
            const a = Math.random() * Math.PI * 2;
            const spd = 60 + Math.random() * 140;
            this.spawnParticle(
                KIND_SHARD,
                x,
                y,
                Math.cos(a) * spd,
                Math.sin(a) * spd + 50,
                1.0 + Math.random() * 0.6,
                0.75,
                0.45,
                1,
                c2[0],
                c2[1],
                c2[2],
                240,
                1.8,
                0.55,
                false,
                Math.random() * 360,
                (Math.random() - 0.5) * 420
            );
        }
    }

    private spawnCampfireParticle(prewarm = false): void {
        const yOff = prewarm ? Math.random() * 140 : 0;
        const life = 0.55 + Math.random() * 0.45;
        // Lõi lửa sáng
        const roll = Math.random();
        if (roll < 0.62) {
            const isCore = Math.random() < 0.38;
            this.spawnParticle(
                KIND_GLOW,
                (Math.random() - 0.5) * 46,
                -175 + yOff,
                (Math.random() - 0.5) * 34,
                115 + Math.random() * 110,
                life,
                isCore ? 0.65 : 0.95,
                0.15,
                1.25,
                255,
                isCore ? 235 : 120 + Math.floor(Math.random() * 75),
                isCore ? 150 : 35,
                225,
                0.8,
                -0.18,
                false
            );
        } else if (roll < 0.85) {
            // Tàn lửa bay xoắn
            this.spawnParticle(
                KIND_SHARD,
                (Math.random() - 0.5) * 52,
                -165 + yOff,
                (Math.random() - 0.5) * 70,
                150 + Math.random() * 120,
                1.1 + Math.random() * 0.7,
                0.35,
                0.08,
                1,
                255,
                185,
                70,
                245,
                0.5,
                -0.1,
                false,
                Math.random() * 360,
                180
            );
        } else {
            // Khói mềm phía trên
            this.spawnParticle(
                KIND_SMOKE,
                (Math.random() - 0.5) * 40,
                -70 + yOff * 0.6,
                (Math.random() - 0.5) * 26,
                65 + Math.random() * 45,
                1.4 + Math.random() * 0.6,
                0.55,
                1.7,
                1,
                140,
                155,
                185,
                95,
                0.4,
                -0.06,
                false,
                Math.random() * 360,
                25
            );
        }
    }

    private spawnRainDrop(x: number, y: number): void {
        const w = this.num('wind');
        const speed = 520 + Math.random() * 180;
        this.spawnParticle(
            KIND_SPARK,
            x,
            y,
            w * 0.9,
            -speed,
            1.1,
            0.85,
            0.85,
            1.0,
            125,
            210,
            255,
            195,
            0,
            0.35,
            true
        );
    }

    private spawnPortalParticle(): void {
        const angle = Math.random() * Math.PI * 2;
        const rad = 115 + Math.random() * 48;
        const cx = 0;
        const cy = 10;
        // Vận tốc tiếp tuyến xoáy vào tâm
        const tx = -Math.sin(angle);
        const ty = Math.cos(angle);
        const rx = -Math.cos(angle);
        const ry = -Math.sin(angle);
        const tangSpeed = 165;
        const radSpeed = 120;
        const isCyan = Math.random() < 0.55;
        this.spawnParticle(
            KIND_SPARK,
            cx + Math.cos(angle) * rad,
            cy + Math.sin(angle) * rad,
            tx * tangSpeed + rx * radSpeed,
            ty * tangSpeed + ry * radSpeed,
            0.75 + Math.random() * 0.35,
            0.68,
            0.12,
            1,
            isCyan ? 46 : 180,
            isCyan ? 230 : 120,
            255,
            235,
            0.5,
            0,
            true
        );
    }

    private spawnTeslaSparks(x: number, y: number, count: number): void {
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const spd = 90 + Math.random() * 180;
            this.spawnParticle(
                KIND_SPARK,
                x,
                y,
                Math.cos(a) * spd,
                Math.sin(a) * spd,
                0.22 + Math.random() * 0.18,
                0.65,
                0.1,
                0.85,
                165,
                245,
                255,
                255,
                3.5,
                0.2,
                true
            );
        }
    }

    protected onUpdate(dt: number): void {
        this._time += dt;
        const preset = this.str('preset');
        const rate = this.num('emissionRate');
        const wind = this.num('wind');
        const grav = this.num('gravity');
        const pScale = this.num('particleScale');

        // 1. Emission theo preset
        if (dt > 0) this.stepEmission(preset, dt, rate, wind, grav);

        // 2. Integrate tất cả particle đang sống (Zero-GC)
        let aliveCount = 0;
        const groundY = -195;
        for (let i = 0; i < MAX_PARTICLES; i++) {
            if (this._active[i] === 0) continue;
            const age = (this._age[i] += dt);
            const life = this._life[i];
            if (age >= life) {
                this._active[i] = 0;
                this._nodes[i].active = false;
                continue;
            }

            const t = age / life;
            const drag = this._drag[i];
            if (drag > 0) {
                const factor = Math.exp(-drag * dt);
                this._vx[i] *= factor;
                this._vy[i] *= factor;
            }
            this._vx[i] += wind * 0.45 * dt;
            this._vy[i] -= grav * this._gravMul[i] * dt;

            // Portal xoáy hướng tâm
            if (preset === 'portal-summon' && this._kind[i] === KIND_SPARK) {
                const dx = -this._px[i];
                const dy = 10 - this._py[i];
                const dist = Math.hypot(dx, dy) + 1;
                this._vx[i] += (dx / dist) * 420 * dt;
                this._vy[i] += (dy / dist) * 420 * dt;
            }

            this._px[i] += this._vx[i] * dt;
            this._py[i] += this._vy[i] * dt;
            this._rot[i] += this._vrot[i] * dt;

            // Giọt mưa chạm mặt vũng nước → vỡ ripple
            if (dt > 0 && preset === 'rain-storm' && this._kind[i] === KIND_SPARK && this._py[i] <= groundY) {
                const hitX = this._px[i];
                this._active[i] = 0;
                this._nodes[i].active = false;
                this.spawnParticle(KIND_RING, hitX, groundY, 0, 0, 0.36, 0.1, 0.68, 0.32, 130, 220, 255, 190, 0, 0, false);
                continue;
            }

            aliveCount++;
            const node = this._nodes[i];
            node.setPosition(this._px[i], this._py[i], 0);
            const sc = math.lerp(this._s0[i], this._s1[i], t) * pScale;
            node.setScale(sc, sc * this._syMul[i], 1);
            if (this._orientVel[i] === 1) {
                node.angle = Math.atan2(this._vy[i], this._vx[i]) * RAD_TO_DEG;
            } else {
                node.angle = this._rot[i];
            }

            const fade = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
            this._tmpColor.set(this._r[i], this._g[i], this._b[i], Math.round(this._a0[i] * math.clamp01(fade)));
            this._sprites[i].color = this._tmpColor;
        }
        this._activeCount = aliveCount;

        // 3. Vẽ Graphics nền / điện giật theo preset
        this.drawSceneGfx(preset);

        this._hudAccum += dt;
        if (this._hudAccum >= 0.09) {
            this._hudAccum = 0;
            this._hudLabel.string = `PRESET: ${preset.toUpperCase()} · ACTIVE ${this._activeCount} / ${MAX_PARTICLES} · Click or drag stage to cast`;
        }
    }

    private stepEmission(preset: string, dt: number, rate: number, wind: number, grav: number): void {
        if (preset === 'fireworks') {
            this._rocketTimer -= dt * rate;
            if (this._rocketTimer <= 0) {
                this._rocketTimer = 0.48 + Math.random() * 0.35;
                this.launchRocket();
            }
            for (let i = 0; i < MAX_ROCKETS; i++) {
                if (this._rkActive[i] === 0) continue;
                this._rkVx[i] += wind * 0.2 * dt;
                this._rkVy[i] -= grav * 0.85 * dt;
                this._rkX[i] += this._rkVx[i] * dt;
                this._rkY[i] += this._rkVy[i] * dt;
                this._trailAccum[i] += dt * ROCKET_TRAIL_RATE;
                while (this._trailAccum[i] >= 1) {
                    this._trailAccum[i] -= 1;
                    this.spawnParticle(
                        KIND_GLOW,
                        this._rkX[i],
                        this._rkY[i],
                        (Math.random() - 0.5) * 30,
                        -50,
                        0.28,
                        0.34,
                        0.05,
                        1,
                        255,
                        214,
                        120,
                        210,
                        1,
                        0.1,
                        false
                    );
                }
                if (this._rkVy[i] <= 45) {
                    this._rkActive[i] = 0;
                    this.detonateFirework(this._rkX[i], this._rkY[i], this._rkHue[i]);
                    playPop();
                }
            }
        } else if (preset === 'campfire') {
            this._emitAccum += dt * 42 * rate;
            while (this._emitAccum >= 1) {
                this._emitAccum -= 1;
                this.spawnCampfireParticle(false);
            }
        } else if (preset === 'rain-storm') {
            this._emitAccum += dt * 78 * rate;
            while (this._emitAccum >= 1) {
                this._emitAccum -= 1;
                this.spawnRainDrop(-480 + Math.random() * 960, 275 + Math.random() * 40);
            }
            this._lightningFlash = Math.max(0, this._lightningFlash - dt * 2.8);
        } else if (preset === 'portal-summon') {
            this._runeOuter.angle = (this._runeOuter.angle + 32 * dt) % 360;
            this._runeInner.angle = (this._runeInner.angle - 58 * dt) % 360;
            this._emitAccum += dt * 48 * rate;
            while (this._emitAccum >= 1) {
                this._emitAccum -= 1;
                this.spawnPortalParticle();
            }
        } else if (preset === 'tesla-arcs') {
            const tx = this._pointerDown ? this._ptrX : Math.sin(this._time * 1.4) * 140;
            const ty = this._pointerDown ? this._ptrY : 70 + Math.cos(this._time * 2.1) * 75;
            this._orbX = damp(this._orbX, tx, 12, dt);
            this._orbY = damp(this._orbY, ty, 12, dt);
            this._arcTimer -= dt * rate;
            if (this._arcTimer <= 0) {
                this._arcTimer = 0.08;
                this.spawnTeslaSparks(this._orbX, this._orbY, 3);
            }
        }

        this._arcRefreshTimer -= dt;
        if (this._arcRefreshTimer <= 0) {
            this._arcRefreshTimer += ARC_REFRESH_STEP;
            if (preset === 'rain-storm' && this._lightningFlash > 0.02) {
                this.sampleLightningArc(0, (Math.random() - 0.5) * 180, 270, this._ptrX, -195, 26);
            } else if (preset === 'tesla-arcs') {
                this.sampleTeslaArcs(24);
            }
        }
    }

    private drawSceneGfx(preset: string): void {
        const g = this._fxGfx;
        g.clear();

        if (preset === 'campfire') {
            // Hào quang nền dưới đống lửa + thanh củi chéo
            // Hào quang nền: Sprite _campfireGlow (mềm, batch chung atlas); Graphics chỉ vẽ thanh củi chéo
            g.strokeColor = this._tmpColor.set(110, 62, 34, 255);
            g.lineWidth = 14;
            g.moveTo(-64, -196);
            g.lineTo(54, -172);
            g.moveTo(64, -196);
            g.lineTo(-54, -172);
            g.stroke();
        } else if (preset === 'rain-storm') {
            g.fillColor = this._tmpColor.set(36, 62, 108, 95);
            g.rect(-450, -245, 900, 52);
            g.fill();
            g.strokeColor = this._tmpColor.set(96, 165, 250, 150);
            g.lineWidth = 1.8;
            g.moveTo(-450, -193);
            g.lineTo(450, -193);
            g.stroke();

            if (this._lightningFlash > 0.02) {
                g.fillColor = this._tmpColor.set(210, 238, 255, Math.round(this._lightningFlash * 95));
                // Phủ kín backdrop 2600×1800 → không hở viền trên viewport khác 3:2
                g.rect(-1300, -900, 2600, 1800);
                g.fill();
                this.drawLightningArc(g, 0);
            }
        } else if (preset === 'tesla-arcs') {
            this.drawTeslaPylon(g, -255);
            this.drawTeslaPylon(g, 255);
            // Quả cầu dẫn điện trung tâm
            g.fillColor = this._tmpColor.set(46, 230, 255, 65);
            g.circle(this._orbX, this._orbY, 26);
            g.fill();
            g.fillColor = PALETTE.cyan;
            g.circle(this._orbX, this._orbY, 10);
            g.fill();

            this.drawLightningArc(g, 1);
            this.drawLightningArc(g, 2);
        }
    }

    private drawTeslaPylon(g: Graphics, x: number): void {
        g.fillColor = this._tmpColor.set(28, 42, 74, 255);
        g.strokeColor = PALETTE.cyan;
        g.lineWidth = 2;
        g.rect(x - 16, -210, 32, 260);
        g.fill();
        g.stroke();
        g.fillColor = this._tmpColor.set(46, 230, 255, 220);
        g.circle(x, 76, 18);
        g.fill();
    }

    private sampleTeslaArcs(jitter: number): void {
        this._arcOrbX = this._orbX;
        this._arcOrbY = this._orbY;
        this.sampleLightningArc(1, -255, 76, this._arcOrbX, this._arcOrbY, jitter);
        this.sampleLightningArc(2, 255, 76, this._arcOrbX, this._arcOrbY, jitter);
    }

    private sampleLightningArc(arc: number, x0: number, y0: number, x1: number, y1: number, jitter: number): void {
        const start = arc * ARC_MAX_POINTS;
        const segs = ARC_MAX_POINTS - 1;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len = Math.hypot(dx, dy) + 1;
        const nx = -dy / len;
        const ny = dx / len;

        this._arcX[start] = x0;
        this._arcY[start] = y0;
        for (let i = 1; i < segs; i++) {
            const t = i / segs;
            const off = jitter > 0 ? (Math.random() - 0.5) * 2 * jitter : 0;
            this._arcX[start + i] = x0 + dx * t + nx * off;
            this._arcY[start + i] = y0 + dy * t + ny * off;
        }
        this._arcX[start + segs] = x1;
        this._arcY[start + segs] = y1;
    }

    private drawLightningArc(g: Graphics, arc: number): void {
        const start = arc * ARC_MAX_POINTS;
        const last = start + ARC_MAX_POINTS - 1;
        const tesla = arc !== 0;
        const endX = tesla ? this._orbX : this._arcX[last];
        const endY = tesla ? this._orbY : this._arcY[last];
        const offsetX = tesla ? endX - this._arcOrbX : 0;
        const offsetY = tesla ? endY - this._arcOrbY : 0;

        g.strokeColor = this._tmpColor.set(46, 230, 255, 130);
        g.lineWidth = 6;
        this.traceLightningArc(g, start, last, endX, endY, offsetX, offsetY);

        g.strokeColor = this._tmpColor.set(235, 252, 255, 255);
        g.lineWidth = 2;
        this.traceLightningArc(g, start, last, endX, endY, offsetX, offsetY);
    }

    private traceLightningArc(g: Graphics, start: number, last: number, endX: number, endY: number, offsetX: number, offsetY: number): void {
        g.moveTo(this._arcX[start], this._arcY[start]);
        for (let i = start + 1; i < last; i++) {
            const t = (i - start) / (ARC_MAX_POINTS - 1);
            g.lineTo(this._arcX[i] + offsetX * t, this._arcY[i] + offsetY * t);
        }
        g.lineTo(endX, endY);
        g.stroke();
    }

    public getCodeSnippet(): string {
        return [
            `// ${this.meta.title} — Cocos Creator 3.7.3 (Zero-GC TypedArray + CanvasAtlas)`,
            `const emissionRate = ${fmtValue(this.num('emissionRate'))};`,
            `const wind = ${fmtValue(this.num('wind'))};`,
            `const gravity = ${fmtValue(this.num('gravity'))};`,
            `const particleScale = ${fmtValue(this.num('particleScale'))};`,
            ``,
            `// Trong update(dt): cập nhật trực tiếp Float32Array thay vì tạo Vec3/Color mới`,
            `vx[i] += wind * 0.45 * dt;`,
            `vy[i] -= gravity * gravMul[i] * dt;`,
            `px[i] += vx[i] * dt;`,
            `py[i] += vy[i] * dt;`,
            `node.setPosition(px[i], py[i], 0);`,
            `const s = math.lerp(s0[i], s1[i], age[i] / life[i]) * particleScale;`,
            `node.setScale(s, s, 1);`,
        ].join('\n');
    }

    protected onExit(): void {
        this._nodes.length = 0;
        this._sprites.length = 0;
        this._frames.length = 0;
        this._atlas?.destroy();
        this._atlas = null;
    }
}

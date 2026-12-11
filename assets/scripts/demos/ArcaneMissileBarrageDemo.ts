import { Color, Graphics, Label, Node, NodePool, Sprite, SpriteFrame, math } from 'cc';
import { SecondOrderDynamics1D } from '../core/AnimationUtils';
import { playImpact, playPop, playWhoosh } from '../core/SoundSynth';
import { BaseAnimationDemo } from '../hub/BaseAnimationDemo';
import { CanvasAtlas } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta } from '../hub/DemoTypes';
import { hexColor, makeAtlasSprite, makeGfx, makeLabel, makeNode } from '../hub/StageKit';

export const ARCANE_MISSILE_META: DemoMeta = {
    id: 'arcane-missile-barrage',
    title: 'Arcane Missile Barrage',
    category: 'particles-vfx',
    description: 'Phóng một quạt tên lửa phép vào các bia kéo thả được. Đổi thuật dẫn đường, vệt sáng và nguyên tố để so sánh.',
    tags: ['Homing', 'Proportional Navigation', 'Ribbon Trail', 'Ice Shatter'],
    sourcePath: 'assets/scripts/demos/ArcaneMissileBarrageDemo.ts',
    skillRef: '.agents/skills/cocos-373-procedural-motion/SKILL.md',
    params: [
        { type: 'action', key: 'cast', label: 'Cast Volley', style: 'primary', group: 'Cast' },
        { type: 'action', key: 'barrage', label: 'Barrage ×3', group: 'Cast' },
        { type: 'action', key: 'replay', label: 'Replay', group: 'Cast' },
        { type: 'slider', key: 'missileCount', label: 'Missiles per Volley', min: 6, max: 24, step: 1, value: 14, group: 'Flight' },
        { type: 'slider', key: 'speed', label: 'Speed', min: 260, max: 1100, step: 10, value: 670, unit: 'px/s', group: 'Flight' },
        { type: 'slider', key: 'turnRate', label: 'Turn Rate', min: 90, max: 720, step: 5, value: 360, unit: '°/s', group: 'Flight' },
        { type: 'slider', key: 'wobble', label: 'Wobble', min: 0, max: 1, step: 0.05, value: 0.45, group: 'Flight' },
        { type: 'slider', key: 'trailLength', label: 'Trail Length', min: 0.1, max: 0.6, step: 0.01, value: 0.36, unit: 's', group: 'Flight' },
        { type: 'select', key: 'steering', label: 'Steering', value: 'seek', options: [
            { value: 'seek', label: 'Seek' }, { value: 'proportional-nav', label: 'Proportional Navigation' },
        ], group: 'Flight' },
        { type: 'select', key: 'element', label: 'Element', value: 'frost', options: [
            { value: 'arcane', label: 'Arcane' }, { value: 'frost', label: 'Frost' }, { value: 'fire', label: 'Fire' },
        ], group: 'FX' },
        { type: 'toggle', key: 'autoCast', label: 'Auto Cast', value: false, group: 'Cast' },
        { type: 'toggle', key: 'showDebugVectors', label: 'Debug Vectors', value: false, group: 'Flight' },
    ],
};

const MAX_MISSILES = 48;
const MAX_SHARDS = 240;
const MAX_TRAIL = 38;
const FIXED_DT = 1 / 120;
const TRAIL_STEP = 1 / 60;
const BOUNCE = 0.4;
const FLOOR_Y = -163;
const START_X = -315;
const START_Y = -24;
const TARGET_RADIUS = 29;
const RAD_TO_DEG = 180 / Math.PI;
const INK = hexColor('#11142c');
const LIGHT = hexColor('#ffecbf');
const ELEMENTS = [
    { key: 'arcane', tint: hexColor('#bc86ff'), accent: hexColor('#edc5ff') },
    { key: 'frost', tint: hexColor('#61dafa'), accent: hexColor('#cefaff') },
    { key: 'fire', tint: hexColor('#ff864a'), accent: hexColor('#ffe5a5') },
];
const TARGET_STARTS = [[108, 106], [318, 126], [191, -18], [346, -91]];

interface Target {
    sprite: Sprite;
    baseX: number;
    baseY: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    knockback: SecondOrderDynamics1D;
    kick: number;
    flash: number;
}

interface Shockwave {
    x: number;
    y: number;
    age: number;
    element: number;
}

interface Damage {
    label: Label;
    x: number;
    y: number;
    age: number;
}

export class ArcaneMissileBarrageDemo extends BaseAnimationDemo {
    public readonly meta = ARCANE_MISSILE_META;
    private _atlas!: CanvasAtlas;
    private _ribbons!: Graphics;
    private _damageLayer!: Node;
    private _damagePool!: NodePool;
    private _hud!: Label;
    private readonly _targets: Target[] = [];
    private readonly _heads: Sprite[] = [];
    private readonly _shards: Sprite[] = [];
    private readonly _shardFrames: (SpriteFrame | null)[] = [];
    private readonly _waves: Shockwave[] = [];
    private readonly _damage: Damage[] = [];

    private readonly _missileState = new Uint8Array(MAX_MISSILES);
    private readonly _missileTarget = new Uint8Array(MAX_MISSILES);
    private readonly _missileElement = new Uint8Array(MAX_MISSILES);
    private readonly _mx = new Float32Array(MAX_MISSILES);
    private readonly _my = new Float32Array(MAX_MISSILES);
    private readonly _heading = new Float32Array(MAX_MISSILES);
    private readonly _wobblePhase = new Float32Array(MAX_MISSILES);
    private readonly _missileAge = new Float32Array(MAX_MISSILES);

    private readonly _trailX = new Float32Array(MAX_MISSILES * MAX_TRAIL);
    private readonly _trailY = new Float32Array(MAX_MISSILES * MAX_TRAIL);
    private readonly _trailCount = new Uint8Array(MAX_MISSILES);
    private readonly _trailHead = new Uint8Array(MAX_MISSILES);
    private readonly _trailTime = new Float32Array(MAX_MISSILES);

    private readonly _shardLife = new Float32Array(MAX_SHARDS);
    private readonly _sx = new Float32Array(MAX_SHARDS);
    private readonly _sy = new Float32Array(MAX_SHARDS);
    private readonly _svx = new Float32Array(MAX_SHARDS);
    private readonly _svy = new Float32Array(MAX_SHARDS);
    private readonly _angle = new Float32Array(MAX_SHARDS);
    private readonly _spin = new Float32Array(MAX_SHARDS);
    private readonly _shardElement = new Uint8Array(MAX_SHARDS);
    private readonly _bounces = new Uint8Array(MAX_SHARDS);
    private _nextShard = 0;

    private _held = -1;
    private _dragX = 0;
    private _dragY = 0;
    private _offsetX = 0;
    private _offsetY = 0;
    private _time = 0;
    private _fixedAccum = 0;
    private _hudAccum = 0;
    private _autoTimer = 0.8;
    private _pendingWaves = 0;
    private _waveTimer = 0;
    private _hitCount = 0;
    private _bounceCount = 0;
    private _liveMissiles = 0;
    private _liveShards = 0;
    private _peakShards = 0;
    private _seed = 0x6ab2f1d5;
    private _element = 1;
    private _lastImpactSound = -1;
    private readonly _color = new Color();

    protected onEnter(_ctx: DemoContext): void {
        this.buildAtlas();
        this.drawArena(makeGfx('SpellRange', this.root));
        this._ribbons = makeGfx('RibbonsAndShockwaves', this.root);
        const spriteLayer = makeNode('AtlasSprites', this.root);
        makeAtlasSprite('Mage', spriteLayer, this._atlas.get('mage'), 172, 212, -363, -65);
        for (let i = 0; i < TARGET_STARTS.length; i++) {
            const [x, y] = TARGET_STARTS[i];
            const sprite = makeAtlasSprite('Target', spriteLayer, this._atlas.get('target'), 82, 82, x, y);
            this._targets.push({ sprite, baseX: x, baseY: y, x, y, vx: 0, vy: 0, knockback: new SecondOrderDynamics1D(4.4, 0.5, 0), kick: 0, flash: 0 });
        }
        for (let i = 0; i < MAX_MISSILES; i++) {
            const head = makeAtlasSprite('Missile', spriteLayer, this._atlas.get('head'), 52, 29);
            head.node.active = false;
            this._heads.push(head);
        }
        for (let i = 0; i < ELEMENTS.length; i++) this._shardFrames.push(this._atlas.get(ELEMENTS[i].key));
        for (let i = 0; i < MAX_SHARDS; i++) {
            const shard = makeAtlasSprite('Shard', spriteLayer, this._shardFrames[1], 20, 28);
            shard.node.active = false;
            this._shards.push(shard);
        }
        for (let i = 0; i < 18; i++) this._waves.push({ x: 0, y: 0, age: 1, element: 0 });
        this._damageLayer = makeNode('DamageLabels', this.root);
        this._hud = makeLabel(this._damageLayer, '', 17, LIGHT, 0, 263, { bold: true, dynamic: true });
        makeLabel(this._damageLayer, 'Drag a target · click the range to cast', 15, LIGHT, 0, -275, { dynamic: true });
        this._damagePool = this.createPool();
        for (let i = 0; i < 16; i++) {
            const label = makeLabel(this._damageLayer, '', 23, LIGHT, 0, 0, { bold: true, dynamic: true });
            this._damage.push({ label, age: 1, x: 0, y: 0 });
            this._damagePool.put(label.node);
        }
        this.refreshHud();
    }

    private buildAtlas(): void {
        this._atlas = new CanvasAtlas([
            { name: 'mage', w: 172, h: 212, draw: (c, w, h) => {
                c.beginPath(); c.rect(0, 0, w, h); c.clip();
                c.fillStyle = '#414067';
                c.strokeStyle = '#b8afdb'; c.lineWidth = 2;
                c.beginPath(); c.moveTo(43, 98); c.lineTo(35, 116); c.lineTo(12, 198);
                c.lineTo(93, 199); c.lineTo(116, 184); c.lineTo(94, 118); c.lineTo(123, 98);
                c.lineTo(142, 98); c.lineTo(147, 83); c.lineTo(115, 83); c.lineTo(96, 89);
                c.lineTo(104, 59); c.lineTo(82, 20); c.lineTo(59, 11); c.lineTo(45, 19); c.lineTo(33, 60);
                c.lineTo(40, 83); c.closePath(); c.fill(); c.stroke();
                c.fillStyle = '#191837'; c.beginPath(); c.ellipse(72, 63, 23, 30, 0.08, 0, Math.PI * 2); c.fill();
                c.fillStyle = '#fff0c6'; c.fillRect(72, 59, 16, 3);
                c.fillStyle = '#8176a3'; c.beginPath(); c.moveTo(31, 186); c.lineTo(62, 114);
                c.lineTo(52, 172); c.lineTo(87, 189); c.closePath(); c.fill();
                c.strokeStyle = '#ffe0a6'; c.lineWidth = 4;
                c.beginPath(); c.moveTo(136, 188); c.lineTo(143, 68); c.stroke();
                const glow = c.createRadialGradient(143, 54, 2, 143, 54, 25);
                glow.addColorStop(0, '#fff9cd'); glow.addColorStop(0.3, '#fbd182'); glow.addColorStop(1, 'rgba(251,209,130,0)');
                c.fillStyle = glow; c.fillRect(116, 27, 54, 54);
                c.strokeStyle = '#fff3c3'; c.lineWidth = 2;
                c.beginPath(); c.moveTo(143, 42); c.lineTo(151, 54); c.lineTo(143, 66); c.lineTo(135, 54); c.closePath(); c.stroke();
            } },
            { name: 'target', w: 82, h: 82, draw: (c, w, h) => {
                c.beginPath(); c.rect(0, 0, w, h); c.clip();
                const aura = c.createRadialGradient(41, 41, 4, 41, 41, 40);
                aura.addColorStop(0, 'rgba(255,255,255,.32)'); aura.addColorStop(1, 'rgba(255,255,255,0)');
                c.fillStyle = aura; c.fillRect(0, 0, w, h);
                c.lineWidth = 2; c.strokeStyle = '#fff';
                c.beginPath(); c.arc(41, 41, 29, 0, Math.PI * 2); c.stroke();
                c.beginPath(); c.moveTo(41, 20); c.lineTo(54, 41); c.lineTo(41, 62); c.lineTo(28, 41); c.closePath(); c.stroke();
                c.fillStyle = '#fff'; c.beginPath(); c.arc(41, 41, 4, 0, Math.PI * 2); c.fill();
                c.fillRect(38, 3, 6, 12); c.fillRect(38, 67, 6, 12);
            } },
            { name: 'head', w: 52, h: 29, draw: (c, w, h) => {
                c.beginPath(); c.rect(0, 0, w, h); c.clip();
                const glow = c.createRadialGradient(33, 14, 1, 33, 14, 14);
                glow.addColorStop(0, '#fff'); glow.addColorStop(1, 'rgba(255,255,255,0)');
                c.fillStyle = glow; c.fillRect(14, 0, 38, h);
                c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, 14); c.lineTo(36, 7);
                c.quadraticCurveTo(50, 14, 36, 21); c.closePath(); c.fill();
            } },
            ...ELEMENTS.map((element, i) => ({
                name: element.key, w: 20, h: 28,
                draw: (c: CanvasRenderingContext2D, w: number, h: number) => {
                    c.beginPath(); c.rect(0, 0, w, h); c.clip();
                    c.fillStyle = 'rgba(255,255,255,.73)'; c.beginPath(); c.moveTo(10, 1);
                    if (i === 0) { c.lineTo(19, 13); c.lineTo(10, 27); c.lineTo(2, 14); }
                    else if (i === 1) { c.lineTo(18, 26); c.lineTo(3, 21); }
                    else { c.quadraticCurveTo(19, 10, 17, 20); c.lineTo(5, 27); c.quadraticCurveTo(0, 16, 10, 1); }
                    c.closePath(); c.fill();
                    c.strokeStyle = '#fff'; c.lineWidth = 2;
                    c.beginPath(); c.moveTo(10, 3); c.lineTo(9, 20); c.stroke();
                },
            })),
        ]);
    }

    private drawArena(g: Graphics): void {
        g.fillColor = INK;
        g.rect(-1300, -900, 2600, 1800); g.fill();
        g.fillColor = hexColor('#212441');
        g.rect(-1300, -900, 2600, 737); g.fill();
        g.strokeColor = hexColor('#71617c');
        g.lineWidth = 2;
        g.moveTo(-1300, FLOOR_Y); g.lineTo(1300, FLOOR_Y); g.stroke();
        g.strokeColor = hexColor('#383c60'); g.lineWidth = 2;
        for (let i = -6; i <= 6; i++) {
            g.moveTo(i * 80, FLOOR_Y); g.lineTo(i * 340, -475);
        }
        for (let i = 1; i < 7; i++) {
            const y = FLOOR_Y - i * i * 7;
            g.moveTo(-1300, y); g.lineTo(1300, y);
        }
        g.stroke();
        g.strokeColor = hexColor('#2a2b4c');
        for (let i = -2; i <= 2; i++) {
            const x = i * 203;
            g.moveTo(x - 88, FLOOR_Y); g.lineTo(x - 88, 134);
            g.bezierCurveTo(x - 88, 195, x - 28, 217, x, 236);
            g.bezierCurveTo(x + 28, 217, x + 88, 195, x + 88, 134);
            g.lineTo(x + 88, FLOOR_Y);
        }
        g.stroke();
        g.strokeColor = hexColor('#bc956f'); g.lineWidth = 2;
        g.ellipse(-363, FLOOR_Y + 3, 66, 17); g.stroke();
    }

    protected onAction(id: string): void {
        if (id === 'cast') this.queue(1);
        else if (id === 'barrage') this.queue(3);
        else if (id === 'replay') this.onReplay();
    }

    protected onParamChanged(key: string): void {
        if (key === 'element') {
            const value = this.str('element');
            this._element = value === 'fire' ? 2 : value === 'arcane' ? 0 : 1;
        }
        if (key === 'element' || key === 'steering') this.refreshHud();
    }

    public onPointerDown(x: number, y: number): void {
        let dist = 48 * 48;
        this._held = -1;
        for (let i = 0; i < this._targets.length; i++) {
            const target = this._targets[i];
            const d = (target.x - x) ** 2 + (target.y - y) ** 2;
            if (d < dist) { dist = d; this._held = i; }
        }
        if (this._held < 0) this.queue(1);
        else {
            const target = this._targets[this._held];
            this._offsetX = target.x - x;
            this._offsetY = target.y - y;
            this._dragX = target.x;
            this._dragY = target.y;
        }
    }

    public onPointerMove(x: number, y: number, down: boolean): void {
        if (down && this._held >= 0) {
            this._dragX = math.clamp(x + this._offsetX, -120, 415);
            this._dragY = math.clamp(y + this._offsetY, -132, 208);
        }
    }

    public onPointerUp(): void { this._held = -1; }

    protected onReplay(): void {
        this._missileState.fill(0);
        this._shardLife.fill(0);
        for (let i = 0; i < MAX_MISSILES; i++) this._heads[i].node.active = false;
        for (let i = 0; i < MAX_SHARDS; i++) this._shards[i].node.active = false;
        for (let i = 0; i < this._waves.length; i++) this._waves[i].age = 1;
        this.clearDamage();
        for (let i = 0; i < this._targets.length; i++) {
            const target = this._targets[i];
            target.x = target.baseX = TARGET_STARTS[i][0];
            target.y = target.baseY = TARGET_STARTS[i][1];
            target.vx = target.vy = target.kick = target.flash = 0;
            target.knockback.reset(0);
        }
        this._time = this._fixedAccum = this._hudAccum = 0;
        this._seed = 0x6ab2f1d5;
        this._hitCount = this._bounceCount = this._liveMissiles = this._liveShards = this._peakShards = this._nextShard = 0;
        this._lastImpactSound = -1;
        this._held = -1;
        this.queue(1);
    }

    private queue(waves: number): void {
        this._pendingWaves = waves;
        this._waveTimer = 0;
        this._autoTimer = 2.7;
    }

    private random(): number {
        let x = this._seed;
        x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
        this._seed = x;
        return (x >>> 0) / 4294967296;
    }

    protected onUpdate(dt: number): void {
        if (dt > 0) {
            this._fixedAccum += Math.min(0.05, dt);
            while (this._fixedAccum + 1e-8 >= FIXED_DT) {
                this._fixedAccum -= FIXED_DT;
                this.step();
            }
            this._hudAccum += dt;
            if (this._hudAccum >= 0.1) this.refreshHud();
        }
        this.drawRibbons();
    }

    private step(): void {
        this._time += FIXED_DT;
        if (this._pendingWaves > 0) {
            this._waveTimer -= FIXED_DT;
            const count = Math.round(this.num('missileCount'));
            if (this._waveTimer <= 0 && this._liveMissiles + count <= MAX_MISSILES) {
                this.fire(count);
                this._pendingWaves--;
                this._waveTimer = 0.43;
            }
        } else if (this.bool('autoCast')) {
            this._autoTimer -= FIXED_DT;
            if (this._autoTimer <= 0) this.queue(1);
        }

        this.updateTargets();
        const turnLimit = this.num('turnRate') / RAD_TO_DEG;
        const speed = this.num('speed');
        const wobble = this.num('wobble');
        const pn = this.str('steering') === 'proportional-nav';
        for (let i = 0; i < MAX_MISSILES; i++) {
            if (this._missileState[i] === 0) continue;
            this._missileAge[i] += FIXED_DT;
            if (this._missileState[i] === 2) {
                if (this._missileAge[i] >= 0.19) {
                    this._missileState[i] = 0;
                    this._liveMissiles--;
                }
            } else this.fly(i, speed, turnLimit, wobble, pn);
        }
        this.updateShards();
        this.updateDamage();
        for (let i = 0; i < this._waves.length; i++) this._waves[i].age = Math.min(1, this._waves[i].age + FIXED_DT);
    }

    private fire(count: number): void {
        let shot = 0;
        for (let i = 0; i < MAX_MISSILES && shot < count; i++) {
            if (this._missileState[i] !== 0) continue;
            const fraction = shot / Math.max(1, count - 1);
            this._missileState[i] = 1;
            this._missileAge[i] = 0;
            this._missileTarget[i] = (shot + this._pendingWaves) % this._targets.length;
            this._missileElement[i] = this._element;
            this._mx[i] = START_X;
            this._my[i] = START_Y + (fraction - 0.5) * 26;
            this._heading[i] = (fraction - 0.5) * 1.85;
            this._wobblePhase[i] = this.random() * Math.PI * 2;
            this._trailHead[i] = this._trailCount[i] = this._trailTime[i] = 0;
            this.pushTrail(i, this._mx[i], this._my[i]);
            const head = this._heads[i];
            head.color = ELEMENTS[this._element].accent;
            head.node.setPosition(this._mx[i], this._my[i], 0);
            head.node.active = true;
            this._liveMissiles++;
            shot++;
        }
        playWhoosh();
    }

    private updateTargets(): void {
        for (let i = 0; i < this._targets.length; i++) {
            const target = this._targets[i];
            const prevX = target.x;
            const prevY = target.y;
            const swayX = Math.sin(this._time * 1.45 + i * 2.15) * 15;
            const swayY = Math.cos(this._time * 1.9 + i * 1.87) * 13;
            const knock = target.knockback.update(FIXED_DT, target.kick);
            target.kick *= Math.exp(-8 * FIXED_DT);
            if (this._held === i) {
                target.x = this._dragX;
                target.y = this._dragY;
                target.baseX = target.x - swayX - knock;
                target.baseY = target.y - swayY;
            } else {
                target.x = target.baseX + swayX + knock;
                target.y = target.baseY + swayY;
            }
            target.vx = (target.x - prevX) / FIXED_DT;
            target.vy = (target.y - prevY) / FIXED_DT;
            target.flash = Math.max(0, target.flash - FIXED_DT);
            target.sprite.node.setPosition(target.x, target.y, 0);
            target.sprite.node.angle = this._time * (i % 2 === 0 ? 14 : -15);
            const s = 1 + target.flash * 0.85;
            target.sprite.node.setScale(s, s, 1);
            target.sprite.color = target.flash > 0 ? LIGHT : ELEMENTS[this._element].tint;
        }
    }

    private fly(i: number, speed: number, turnLimit: number, wobble: number, pn: boolean): void {
        const t = this._targets[this._missileTarget[i]];
        const x = this._mx[i];
        const y = this._my[i];
        const dx = t.x - x;
        const dy = t.y - y;
        const distanceSq = dx * dx + dy * dy;
        if (distanceSq < TARGET_RADIUS * TARGET_RADIUS) {
            this.hit(i, t);
            return;
        }
        const heading = this._heading[i];
        const aim = wrapAngle(Math.atan2(dy, dx) - heading);
        let turn = aim / FIXED_DT;
        if (pn && Math.abs(aim) < 1.15) {
            const relX = t.vx - Math.cos(heading) * speed;
            const relY = t.vy - Math.sin(heading) * speed;
            const closing = -(dx * relX + dy * relY) / Math.sqrt(distanceSq);
            const losRate = (dx * relY - dy * relX) / distanceSq;
            if (closing > 0) turn = 3 * closing / speed * losRate;
        }
        if (this._missileAge[i] > 0.095) {
            this._heading[i] = wrapAngle(heading + math.clamp(turn, -turnLimit, turnLimit) * FIXED_DT);
        }
        const wobbleScale = Math.min(1, distanceSq / 52000);
        const angle = this._heading[i] + Math.sin(this._missileAge[i] * 17 + this._wobblePhase[i]) * wobble * wobbleScale * 0.63;
        const nx = x + Math.cos(angle) * speed * FIXED_DT;
        const ny = y + Math.sin(angle) * speed * FIXED_DT;
        this._mx[i] = nx;
        this._my[i] = ny;
        let untilSample = this._trailTime[i] + FIXED_DT;
        if (untilSample + 1e-7 >= TRAIL_STEP) {
            untilSample = Math.max(0, untilSample - TRAIL_STEP);
            const f = 1 - untilSample / FIXED_DT;
            this.pushTrail(i, math.lerp(x, nx, f), math.lerp(y, ny, f));
        }
        this._trailTime[i] = untilSample;
        const head = this._heads[i].node;
        head.setPosition(nx, ny, 0);
        head.angle = angle * RAD_TO_DEG;
        if (this._missileAge[i] >= 3.8 || Math.abs(nx) > 730 || Math.abs(ny) > 495) this.fadeMissile(i);
    }

    private pushTrail(i: number, x: number, y: number): void {
        const head = this._trailHead[i];
        const offset = i * MAX_TRAIL + head;
        this._trailX[offset] = x;
        this._trailY[offset] = y;
        this._trailHead[i] = (head + 1) % MAX_TRAIL;
        this._trailCount[i] = Math.min(MAX_TRAIL, this._trailCount[i] + 1);
    }

    private fadeMissile(i: number): void {
        this._missileState[i] = 2;
        this._missileAge[i] = 0;
        this._heads[i].node.active = false;
    }

    private hit(i: number, target: Target): void {
        const x = this._mx[i];
        const y = this._my[i];
        const element = this._missileElement[i];
        this.fadeMissile(i);
        this._hitCount++;
        target.kick = Math.min(48, target.kick + 24);
        target.flash = 0.18;
        for (let j = 0; j < this._waves.length; j++) {
            const wave = this._waves[j];
            if (wave.age < 0.42) continue;
            wave.x = x; wave.y = y; wave.age = 0; wave.element = element;
            break;
        }
        this.spawnShards(x, y, element);
        this.spawnDamage(target.x, target.y, element);
        if (this._time - this._lastImpactSound > 0.105) {
            this._lastImpactSound = this._time;
            if (this._hitCount % 5 === 1) playImpact();
            else playPop();
        }
    }

    private spawnShards(x: number, y: number, element: number): void {
        for (let n = 0; n < 15; n++) {
            const i = this._nextShard;
            this._nextShard = (i + 1) % MAX_SHARDS;
            if (this._shardLife[i] <= 0) this._liveShards++;
            this._shardLife[i] = 0.9 + this.random() * 0.45;
            this._sx[i] = x; this._sy[i] = Math.max(FLOOR_Y + 5, y);
            const a = this.random() * Math.PI * 2;
            const v = 88 + this.random() * 235;
            this._svx[i] = Math.cos(a) * v + 18;
            this._svy[i] = Math.sin(a) * v + 96;
            this._spin[i] = (this.random() - 0.5) * 950;
            this._angle[i] = a * RAD_TO_DEG;
            this._bounces[i] = 0;
            this._shardElement[i] = element;
            const shard = this._shards[i];
            shard.spriteFrame = this._shardFrames[element];
            shard.node.active = true;
            shard.node.setScale(0.25 + this.random() * 0.55, 0.25 + this.random() * 0.6, 1);
            shard.node.setPosition(x, y, 0);
        }
        this._peakShards = Math.max(this._peakShards, this._liveShards);
    }

    private updateShards(): void {
        for (let i = 0; i < MAX_SHARDS; i++) {
            if (this._shardLife[i] <= 0) continue;
            const shard = this._shards[i];
            const life = this._shardLife[i] -= FIXED_DT;
            if (life <= 0) {
                shard.node.active = false;
                this._liveShards--;
                continue;
            }
            if (this._bounces[i] < 2) {
                this._svy[i] -= 660 * FIXED_DT;
                this._sy[i] += this._svy[i] * FIXED_DT;
                if (this._sy[i] <= FLOOR_Y) {
                    this._sy[i] = FLOOR_Y;
                    this._svy[i] = -this._svy[i] * BOUNCE;
                    this._bounces[i]++;
                    this._bounceCount++;
                    this._svx[i] *= 0.75;
                }
            }
            this._sx[i] += this._svx[i] * FIXED_DT;
            this._svx[i] *= Math.exp(-1.4 * FIXED_DT);
            this._angle[i] += this._spin[i] * FIXED_DT;
            if (this._bounces[i] >= 2) this._spin[i] *= Math.exp(-10 * FIXED_DT);
            shard.node.setPosition(this._sx[i], this._sy[i], 0);
            shard.node.angle = this._angle[i];
            const c = ELEMENTS[this._shardElement[i]].tint;
            shard.color = this._color.set(c.r, c.g, c.b, Math.min(230, life * 415));
        }
    }

    private spawnDamage(x: number, y: number, element: number): void {
        const node = this._damagePool.get();
        if (!node) return;
        for (let i = 0; i < this._damage.length; i++) {
            const damage = this._damage[i];
            if (damage.label.node !== node) continue;
            damage.age = 0;
            damage.x = x + (this.random() - 0.5) * 54;
            damage.y = y + 25;
            damage.label.string = String(18 + Math.floor(this.random() * 24));
            damage.label.color = ELEMENTS[element].accent;
            node.setParent(this._damageLayer);
            node.setPosition(damage.x, damage.y, 0);
            break;
        }
    }

    private updateDamage(): void {
        for (let i = 0; i < this._damage.length; i++) {
            const damage = this._damage[i];
            if (damage.age >= 0.63) continue;
            damage.age += FIXED_DT;
            if (damage.age >= 0.63) {
                this._damagePool.put(damage.label.node);
                continue;
            }
            damage.label.node.setPosition(damage.x + damage.age * 36, damage.y + damage.age * 90, 0);
            const c = damage.label.color;
            damage.label.color = this._color.set(c.r, c.g, c.b, Math.min(255, (0.63 - damage.age) * 690));
        }
    }

    private clearDamage(): void {
        for (let i = 0; i < this._damage.length; i++) {
            const damage = this._damage[i];
            if (damage.age < 0.63) this._damagePool.put(damage.label.node);
            damage.age = 1;
        }
    }

    private drawRibbons(): void {
        const g = this._ribbons;
        g.clear();
        const window = Math.round(this.num('trailLength') / TRAIL_STEP) + 1;
        const debug = this.bool('showDebugVectors');
        for (let i = 0; i < MAX_MISSILES; i++) {
            const state = this._missileState[i];
            if (state === 0) continue;
            const count = Math.min(window, this._trailCount[i]);
            const base = i * MAX_TRAIL;
            const first = (this._trailHead[i] - count + MAX_TRAIL) % MAX_TRAIL;
            const c = ELEMENTS[this._missileElement[i]].tint;
            const fade = state === 2 ? Math.max(0, 1 - this._missileAge[i] / 0.19) : 1;
            let ax = this._trailX[base + first], ay = this._trailY[base + first];
            let ox = 0, oy = 0;
            for (let j = 1; j <= count; j++) {
                if (j === count && state === 2) break;
                const index = base + (first + j) % MAX_TRAIL;
                const x = j === count ? this._mx[i] : this._trailX[index];
                const y = j === count ? this._my[i] : this._trailY[index];
                const dx = x - ax, dy = y - ay;
                const distance = Math.hypot(dx, dy);
                if (distance < 0.01) continue;
                const t = j / count;
                const width = t * (3.5 + 1.2 * Math.sin(this._wobblePhase[i]));
                const nx = -dy / distance * width, ny = dx / distance * width;
                g.fillColor = this._color.set(c.r, c.g, c.b, 205 * t * t * fade);
                g.moveTo(ax + ox, ay + oy); g.lineTo(x + nx, y + ny);
                g.lineTo(x - nx, y - ny); g.lineTo(ax - ox, ay - oy); g.close(); g.fill();
                ax = x; ay = y; ox = nx; oy = ny;
            }
            if (debug && state === 1) this.drawVectors(g, i);
        }
        g.lineWidth = 2;
        for (let i = 0; i < this._waves.length; i++) {
            const wave = this._waves[i];
            if (wave.age >= 0.42) continue;
            const t = wave.age / 0.42;
            const c = ELEMENTS[wave.element].accent;
            g.strokeColor = this._color.set(c.r, c.g, c.b, 200 * (1 - t));
            g.circle(wave.x, wave.y, 6 + t * 59); g.stroke();
        }
    }

    private drawVectors(g: Graphics, i: number): void {
        const x = this._mx[i], y = this._my[i];
        const target = this._targets[this._missileTarget[i]];
        g.lineWidth = 1.2;
        g.strokeColor = this._color.set(255, 230, 135, 95);
        g.moveTo(x, y); g.lineTo(target.x, target.y); g.stroke();
        g.strokeColor = LIGHT;
        const radians = this._heads[i].node.angle / RAD_TO_DEG;
        g.moveTo(x, y); g.lineTo(x + Math.cos(radians) * 42, y + Math.sin(radians) * 42); g.stroke();
    }

    private refreshHud(): void {
        this._hudAccum = 0;
        this._hud.string = `${this.str('steering') === 'seek' ? 'Seek' : 'Proportional Navigation'}   /   ${ELEMENTS[this._element].key.toUpperCase()}   /   ${this._hitCount} hits   /   ${this._liveMissiles} missiles`;
    }

    protected onExit(): void {
        this.clearDamage();
        this._atlas.destroy();
        this._targets.length = this._heads.length = this._shards.length = this._waves.length = this._damage.length = this._shardFrames.length = 0;
    }

    public getCodeSnippet(): string {
        return [
            super.getCodeSnippet(),
            '',
            'const STEP = 1 / 120, SAMPLE = 1 / 60, N = 3;',
            'accum += Math.min(Math.max(dt, 0), 0.05);',
            'while (accum >= STEP) {',
            '    const losRate = (rx * relativeVy - ry * relativeVx) / (rx * rx + ry * ry);',
            '    const navTurn = N * closingSpeed / params.speed * losRate;',
            '    const maxTurn = params.turnRate * Math.PI / 180;',
            '    heading += clamp(params.steering === "seek" ? angleError / STEP : navTurn, -maxTurn, maxTurn) * STEP;',
            '    sampleRibbonAtInterval(SAMPLE);',
            '    accum -= STEP;',
            '}',
        ].join('\n');
    }
}

function wrapAngle(a: number): number {
    return Math.atan2(Math.sin(a), Math.cos(a));
}

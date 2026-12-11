import { Color, Graphics, Label, LabelOutline, Node, NodePool, Sprite, math } from 'cc';
import { cancelHitStop, triggerHitStop } from '../core/AnimationUtils';
import { playImpact, playSlash, playWhoosh } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { CanvasAtlas } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta } from '../hub/DemoTypes';
import { hexColor, makeAtlasSprite, makeGfx, makeLabel, makeNode } from '../hub/StageKit';

export const ANIME_IMPACT_META: DemoMeta = {
    id: 'anime-impact-frames',
    title: 'Anime Impact Frames & Speed Lines',
    category: 'stylized',
    description: 'Hai bóng người trên sân tập. Lấy đà, lướt nhanh, giữ khung va chạm đơn sắc rồi tung bụi comic.',
    tags: ['Impact Hold', 'On Twos', 'Boil Lines', 'CanvasAtlas'],
    sourcePath: 'assets/scripts/demos/AnimeImpactFramesDemo.ts',
    skillRef: '.agents/skills/cocos-373-tween-and-juice/references/combat-juice-and-camera.md',
    params: [
        { type: 'action', key: 'strike', label: 'Strike', style: 'primary', group: 'Actions' },
        { type: 'action', key: 'combo-3', label: 'Combo ×3', group: 'Actions' },
        { type: 'action', key: 'replay', label: 'Replay', group: 'Actions' },
        { type: 'slider', key: 'impactHold', label: 'Impact Hold', min: 1, max: 6, step: 1, value: 3, unit: 'frames @24', group: 'Impact' },
        { type: 'slider', key: 'shake', label: 'Shake', min: 0, max: 1, step: 0.05, value: 0.45, group: 'Impact' },
        { type: 'select', key: 'invertStyle', label: 'Impact Palette', value: 'bw-invert', options: [
            { value: 'bw-invert', label: 'Black / White' }, { value: 'red-black', label: 'Red / Black' },
            { value: 'white-flash', label: 'White Flash' },
        ], group: 'Impact' },
        { type: 'toggle', key: 'onomatopoeia', label: 'Comic Lettering', value: true, group: 'Impact' },
        { type: 'toggle', key: 'hitStop', label: 'Hit-Stop', value: true, group: 'Impact' },
        { type: 'select', key: 'lineMode', label: 'Speed Lines', value: 'radial', options: [
            { value: 'radial', label: 'Radial' }, { value: 'linear', label: 'Linear' }, { value: 'off', label: 'Off' },
        ], group: 'Linework' },
        { type: 'slider', key: 'lineCount', label: 'Line Count', min: 16, max: 64, step: 1, value: 48, group: 'Linework' },
        { type: 'toggle', key: 'boil', label: 'Boil Lines', value: true, group: 'Linework' },
        { type: 'slider', key: 'boilRate', label: 'Boil Rate', min: 0, max: 12, step: 1, value: 12, unit: 'fps', group: 'Linework' },
    ],
};

const ANTICIPATION = 0.24;
const DASH = 0.14;
const FOLLOW = 0.48;
const LINE_STEP = 1 / 12;
const LINE_CAPACITY = 64;
const HERO_HOME = -250;
const RIVAL_HOME = 125;
const HIT_X = 75;
const BLACK = hexColor('#0b0b0b');
const WHITE = hexColor('#fffef9');
const RED = hexColor('#ff453c');
const GOLD = hexColor('#ffd58a');
const HERO = hexColor('#164752');
const RIVAL = hexColor('#362846');
const SPEED = hexColor('#f3ffa8', 155);
const PHASE_NAMES = ['Ready', 'Anticipation', 'Dash', 'Impact', 'Follow-through'];
const BODY = [-20, 55, -16, 94, -30, 114, -22, 139, 1, 151, 22, 140, 32, 118, 15, 97,
    30, 84, 45, 55, 64, 67, 72, 56, 44, 38, 26, 49, 18, 30, 45, 6, 65, 0, 65, -9,
    33, -9, 2, 17, -16, 0, -43, -9, -56, -4, -54, 5, -29, 9, -14, 36, -27, 57, -47, 39, -58, 53];
const SCARF = [-6, 94, -39, 99, -74, 85, -108, 88, -86, 103, -58, 108, -104, 118, -58, 119, -21, 111, 12, 104];

interface Puff {
    sprite: Sprite;
    life: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
}

export class AnimeImpactFramesDemo extends BaseAnimationDemo {
    public readonly meta = ANIME_IMPACT_META;
    private _atlas!: CanvasAtlas;
    private _arena!: Graphics;
    private _actors!: Graphics;
    private _burst!: Graphics;
    private _flash!: Sprite;
    private _dustLayer!: Node;
    private _dustPool!: NodePool;
    private readonly _dust: Puff[] = [];
    private readonly _lines: Sprite[] = [];
    private _caption!: Label;
    private _impactText!: Label;
    private _outline!: LabelOutline;
    private _phase = 0;
    private _phaseT = 0;
    private _comboLeft = 0;
    private _comboStep = 0;
    private _impactSeconds = 0;
    private _direction = 1;
    private _pointerDirection = 1;
    private _lineClock = 0;
    private _lineSample = 0;
    private _boilClock = 0;
    private _boilSample = 0;
    private readonly _puffColor = new Color();

    protected onEnter(_ctx: DemoContext): void {
        this._atlas = new CanvasAtlas([
            { name: 'white', w: 8, h: 8, draw: (c, w, h) => {
                c.beginPath(); c.rect(0, 0, w, h); c.clip();
                c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
            } },
            { name: 'wedge', w: 100, h: 8, draw: (c, w, h) => {
                c.beginPath(); c.rect(0, 0, w, h); c.clip();
                c.fillStyle = '#fff';
                c.beginPath(); c.moveTo(0, 4); c.lineTo(99, 0); c.lineTo(81, 4); c.lineTo(99, 8); c.closePath(); c.fill();
            } },
            { name: 'puff', w: 50, h: 40, draw: (c, w, h) => {
                c.beginPath(); c.rect(0, 0, w, h); c.clip();
                c.fillStyle = '#fff';
                c.beginPath(); c.ellipse(24, 24, 22, 13, 0, 0, 2 * Math.PI);
                c.ellipse(18, 16, 12, 12, 0, 0, 2 * Math.PI);
                c.ellipse(34, 14, 11, 11, 0, 0, 2 * Math.PI); c.fill();
            } },
        ]);
        this._arena = makeGfx('DuskDojo', this.root);
        this.drawArena();
        this._flash = makeAtlasSprite('ImpactBackdrop', this.root, this._atlas.get('white'), 2600, 1800);
        const lineLayer = makeNode('SpeedLines', this.root);
        for (let i = 0; i < LINE_CAPACITY; i++) {
            this._lines.push(makeAtlasSprite('Wedge', lineLayer, this._atlas.get('wedge'), 100, 8));
        }
        this._burst = makeGfx('ImpactBurst', this.root);
        this._actors = makeGfx('Silhouettes', this.root);
        this._dustLayer = makeNode('Puffs', this.root);
        this._dustPool = this.createPool();
        for (let i = 0; i < 24; i++) {
            const sprite = makeAtlasSprite('Puff', this._dustLayer, this._atlas.get('puff'), 50, 40);
            this._dust.push({ sprite, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
            this._dustPool.put(sprite.node);
        }
        const labels = makeNode('Lettering', this.root);
        this._caption = makeLabel(labels, '', 17, GOLD, 0, 264, { bold: true, dynamic: true });
        this._impactText = makeLabel(labels, 'DOOM!', 92, WHITE, 0, 150, { bold: true, dynamic: true });
        this._impactText.isItalic = true;
        this._outline = this._impactText.node.addComponent(LabelOutline);
        this._outline.color = BLACK;
        this._outline.width = 5;
        this.setPhase(0);
        this.draw();
    }

    private drawArena(): void {
        const g = this._arena;
        g.fillColor = hexColor('#374667');
        g.rect(-1300, -900, 2600, 1800); g.fill();
        g.fillColor = hexColor('#d88978');
        g.circle(-65, 115, 146); g.fill();
        g.fillColor = hexColor('#232b49');
        g.moveTo(-1300, -22); g.lineTo(-600, 160); g.lineTo(-382, 24); g.lineTo(-240, 80);
        g.lineTo(20, -10); g.lineTo(280, 90); g.lineTo(650, 154); g.lineTo(1300, 14);
        g.lineTo(1300, -900); g.lineTo(-1300, -900); g.close(); g.fill();
        g.fillColor = hexColor('#171e32');
        g.rect(-1300, -900, 2600, 740); g.fill();
        g.strokeColor = hexColor('#5b6381');
        g.lineWidth = 2;
        for (let i = -7; i <= 7; i++) {
            g.moveTo(i * 125, -160); g.lineTo(i * 360, -520);
        }
        for (let i = 0; i < 7; i++) {
            const y = -161 - i * i * 8;
            g.moveTo(-1300, y); g.lineTo(1300, y);
        }
        g.stroke();
    }

    private setPhase(phase: number): void {
        this._phase = phase;
        this._phaseT = 0;
        this._caption.string = PHASE_NAMES[phase];
    }

    private start(combo: number): void {
        this._comboLeft = combo;
        this._comboStep = 0;
        this._direction = this._pointerDirection;
        this.setPhase(1);
        playWhoosh();
    }

    protected onAction(id: string): void {
        if (id === 'strike') this.start(1);
        else if (id === 'combo-3') this.start(3);
        else if (id === 'replay') this.onReplay();
    }

    public onPointerDown(x: number): void {
        this.onPointerMove(x, 0, true);
        this.start(1);
    }

    public onPointerMove(x: number, _y: number, down: boolean): void {
        if (down) this._pointerDirection = x < 0 ? -1 : 1;
    }

    public onPointerUp(): void {}

    protected onParamChanged(): void { this.draw(); }

    protected onReplay(): void {
        cancelHitStop();
        this.ctx.fx.reset();
        this._lineClock = this._lineSample = this._boilClock = this._boilSample = 0;
        this.clearPuffs();
        this.start(1);
    }

    protected onUpdate(dt: number): void {
        if (dt > 0) {
            dt = Math.min(dt, 0.05);
            this._lineClock += dt;
            while (this._lineClock >= LINE_STEP) {
                this._lineClock -= LINE_STEP;
                this._lineSample++;
            }
            const boilRate = this.num('boilRate');
            if (boilRate > 0) {
                this._boilClock += dt;
                const step = 3 / boilRate;
                while (this._boilClock >= step) {
                    this._boilClock -= step;
                    this._boilSample++;
                }
            }
            this.advanceStrike(dt);
            this.updatePuffs(dt);
        }
        this.draw();
    }

    private advanceStrike(dt: number): void {
        if (this._phase === 0) return;
        this._phaseT += dt;
        if (this._phase === 1 && this._phaseT >= ANTICIPATION) {
            this.setPhase(2);
            playSlash();
        } else if (this._phase === 2 && this._phaseT >= DASH) {
            this.setPhase(3);
            this._impactSeconds = (Math.round(this.num('impactHold')) + this._comboStep) / 24;
            this._impactText.string = this._comboStep === 2 ? 'BAKOOM!' : 'DOOM!';
            this.ctx.fx.addTrauma(this.num('shake') * (0.7 + this._comboStep * 0.12));
            if (this.bool('hitStop')) triggerHitStop(50, 0.05);
            playImpact();
        } else if (this._phase === 3 && this._phaseT >= this._impactSeconds) {
            this.setPhase(4);
            this.spawnPuffs();
        } else if (this._phase === 4 && this._phaseT >= FOLLOW) {
            if (--this._comboLeft > 0) {
                this._comboStep++;
                this.setPhase(1);
                playWhoosh();
            } else this.setPhase(0);
        }
    }

    private draw(): void {
        const phase = this._phase;
        const impact = phase === 3;
        const palette = this.str('invertStyle');
        const flash = palette === 'red-black' ? RED : WHITE;
        this._flash.node.active = impact;
        this._flash.color = flash;
        this._caption.node.active = !impact;
        this._impactText.node.active = impact && this.bool('onomatopoeia');

        let heroX = HERO_HOME;
        let rivalX = RIVAL_HOME;
        let heroY = -143;
        let rivalY = -143;
        let sx = 1;
        let sy = 1;
        let rivalLean = 0;
        if (phase === 1) {
            const t = this._phaseT / ANTICIPATION;
            heroX -= 46 * t;
            sx += 0.22 * t; sy -= 0.28 * t;
        } else if (phase === 2) {
            const t = this._phaseT / DASH;
            heroX = math.lerp(HERO_HOME - 46, HIT_X, t * t);
            sx = 1.05 + Math.sin(t * Math.PI) * 1.18; sy = 0.86;
            heroY += Math.sin(t * Math.PI) * 24;
        } else if (phase === 3) {
            heroX = HIT_X; rivalX += 21;
            rivalY += 16;
            rivalLean = 0.34;
        } else if (phase === 4) {
            const t = this._phaseT / FOLLOW;
            heroX = math.lerp(HIT_X, HERO_HOME, t * t);
            rivalX += 21 + (165 + this._comboStep * 36) * (1 - (1 - t) * (1 - t));
            rivalY += 130 * Math.sin(t * Math.PI);
            rivalLean = 0.34 + 0.65 * Math.sin(t * Math.PI);
        }
        const g = this._actors;
        g.clear();
        const mono = impact && palette !== 'white-flash';
        this.drawFighter(heroX * this._direction, heroY, sx * this._direction, sy, phase === 2 ? 0.36 * this._direction : 0,
            mono ? BLACK : HERO, mono ? BLACK : GOLD, 0);
        this.drawFighter(rivalX * this._direction, rivalY, -this._direction, 1, rivalLean * this._direction,
            mono ? BLACK : RIVAL, mono ? BLACK : RED, 1);

        this.drawLines(phase === 2 || impact || phase === 4 && this._phaseT < 0.14, impact);
        this.drawBurst(impact, mono);
        if (this._impactText.node.active) {
            const pop = 1 + 0.24 * Math.exp(-this._phaseT * 22);
            this._impactText.node.setPosition(this._direction * 24 + Math.sin(this._phaseT * 145) * 8, 183, 0);
            this._impactText.node.setScale(pop, pop, 1);
            this._impactText.node.angle = -8 + Math.sin(this._phaseT * 120) * 4;
            this._impactText.color = palette === 'red-black' ? RED : WHITE;
            this._outline.color = BLACK;
        }
    }

    private drawFighter(x: number, y: number, sx: number, sy: number, lean: number, body: Color, accent: Color, seed: number): void {
        const g = this._actors;
        g.fillColor = body;
        this.traceSilhouette(BODY, x, y, sx, sy, lean, seed);
        g.fill();
        g.fillColor = accent;
        this.traceSilhouette(SCARF, x, y, sx, sy, lean, seed + 3);
        g.fill();
        g.circle(x + sx * 15 + lean * 125, y + sy * 125, 3.8);
        g.fill();
    }

    private traceSilhouette(points: number[], x: number, y: number, sx: number, sy: number, lean: number, seed: number): void {
        const jitter = this.bool('boil') && this.num('boilRate') > 0 ? 2.4 : 0;
        for (let i = 0; i < points.length; i += 2) {
            const py = points[i + 1];
            const nx = (noise(i + seed * 131, this._boilSample) - 0.5) * jitter;
            const ny = (noise(i + seed * 137 + 3, this._boilSample) - 0.5) * jitter;
            const vx = x + points[i] * sx + py * lean + nx;
            const vy = y + py * sy + ny;
            if (i === 0) this._actors.moveTo(vx, vy);
            else this._actors.lineTo(vx, vy);
        }
        this._actors.close();
    }

    private drawLines(active: boolean, impact: boolean): void {
        const mode = this.str('lineMode');
        const count = active && mode !== 'off' ? Math.round(this.num('lineCount')) : 0;
        for (let i = 0; i < LINE_CAPACITY; i++) {
            const line = this._lines[i];
            line.node.active = i < count;
            if (i >= count) continue;
            const seed = i * 5;
            const a = (i + noise(seed, this._lineSample)) / count * Math.PI * 2;
            const r = 155 + noise(seed + 1, this._lineSample) * 590;
            const size = 38 + noise(seed + 2, this._lineSample) * 190;
            if (mode === 'radial') {
                line.node.setPosition(HIT_X * this._direction + Math.cos(a) * r, 0 + Math.sin(a) * r, 0);
                line.node.angle = a * 180 / Math.PI;
            } else {
                line.node.setPosition((noise(seed, this._lineSample) - 0.5) * 1500, (noise(seed + 1, this._lineSample) - 0.5) * 940, 0);
                line.node.angle = this._direction > 0 ? 180 : 0;
            }
            line.node.setScale(size / 100, 0.2 + noise(seed + 3, this._lineSample) * 0.85, 1);
            line.color = impact ? BLACK : SPEED;
        }
    }

    private drawBurst(active: boolean, mono: boolean): void {
        const g = this._burst;
        g.clear();
        if (!active) return;
        g.strokeColor = mono ? BLACK : RED;
        g.lineWidth = 7;
        for (let i = 0; i < 24; i++) {
            const a = i / 24 * Math.PI * 2;
            const r = i % 2 ? 70 : 132 + noise(i, this._comboStep) * 59;
            const x = HIT_X * this._direction + Math.cos(a) * r;
            const y = -37 + Math.sin(a) * r;
            if (!i) g.moveTo(x, y);
            else g.lineTo(x, y);
        }
        g.close(); g.stroke();
    }

    private spawnPuffs(): void {
        for (let i = 0; i < this._dust.length; i++) {
            const puff = this._dust[i];
            if (puff.life > 0) continue;
            puff.life = 0.28 + Math.random() * 0.38;
            puff.x = (RIVAL_HOME + i * 3) * this._direction;
            puff.y = -137 + Math.random() * 30;
            puff.vx = (70 + Math.random() * 230) * this._direction;
            puff.vy = 35 + Math.random() * 95;
            const node = this._dustPool.get();
            if (!node) { puff.life = 0; break; }
            puff.sprite = node.getComponent(Sprite)!;
            node.setParent(this._dustLayer);
            node.setPosition(puff.x, puff.y, 0);
        }
    }

    private updatePuffs(dt: number): void {
        for (let i = 0; i < this._dust.length; i++) {
            const puff = this._dust[i];
            if (puff.life <= 0) continue;
            puff.life -= dt;
            const node = puff.sprite.node;
            if (puff.life <= 0) {
                this._dustPool.put(node);
                continue;
            }
            puff.x += puff.vx * dt;
            puff.y += puff.vy * dt;
            puff.vx *= Math.exp(-2.8 * dt);
            node.setPosition(puff.x, puff.y, 0);
            const s = 1.25 - puff.life;
            node.setScale(s, s, 1);
            puff.sprite.color = this._puffColor.set(255, 203, 170, Math.min(170, puff.life * 380));
        }
    }

    private clearPuffs(): void {
        for (let i = 0; i < this._dust.length; i++) {
            const puff = this._dust[i];
            if (puff.life > 0) this._dustPool.put(puff.sprite.node);
            puff.life = 0;
        }
    }

    protected onExit(): void {
        this.clearPuffs();
        this._atlas.destroy();
        this._dust.length = this._lines.length = 0;
    }

    public getCodeSnippet(): string {
        return [
            super.getCodeSnippet(),
            '',
            'const holdSeconds = params.impactHold / 24;',
            'if (dt > 0) {',
            '    phaseTime += Math.min(dt, 0.05);',
            '    while (lineTime >= 1 / 12) { lineTime -= 1 / 12; lineSample++; }',
            '}',
            `// Speed lines: ${fmtValue(this.str('lineMode'))}. Palette: ${fmtValue(this.str('invertStyle'))}.`,
            '// On contact, set the palette and call triggerHitStop(50, 0.05) when enabled.',
            '// Draw from the held line sample without advancing it during Pause.',
        ].join('\n');
    }
}

function noise(index: number, sample: number): number {
    let bits = Math.imul(index + 1, 0x45d9f3b) ^ Math.imul(sample + 11, 0x27d4eb2d);
    bits = Math.imul(bits ^ (bits >>> 16), 0x45d9f3b);
    return ((bits ^ (bits >>> 16)) >>> 0) / 0x100000000;
}

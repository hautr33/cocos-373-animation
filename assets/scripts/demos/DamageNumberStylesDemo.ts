import { Color, Label, Node, NodePool, Sprite, UITransform } from 'cc';
import { damp, triggerHitStop } from '../core/AnimationUtils';
import { playImpact, playPop, playSlash } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { CanvasAtlas, cssColor, roundRectPath } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { drawPanel, hexColor, makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

export const DAMAGE_NUMBERS_META: DemoMeta = {
    id: 'damage-number-styles',
    title: 'Damage Number Styles',
    category: 'combat-juice',
    description:
        'Số sát thương pooled (NodePool + Label CHAR batch chung 1 atlas) với 5 kiểu: Arc văng, Rise nổi, Stack xếp chồng, Shake rung, Sum gom tổng. Crit to hơn + hit-stop + trauma, bao cát phản hồi flash/squash/knockback. Update thủ công Zero-GC, không tween.',
    tags: ['Damage Numbers', 'NodePool', 'Label CHAR', 'Hit-Stop', 'Zero-GC'],
    sourcePath: 'assets/scripts/demos/DamageNumberStylesDemo.ts',
    skillRef: '.agents/skills/cocos-373-tween-and-juice/SKILL.md',
    params: [
        {
            type: 'select',
            key: 'style',
            label: 'Number Style',
            value: 'arc',
            group: 'Style',
            options: [
                { value: 'arc', label: 'Arc (ballistic pop)' },
                { value: 'rise', label: 'Rise (float up)' },
                { value: 'stack', label: 'Stack (push up)' },
                { value: 'shake', label: 'Shake (impact jitter)' },
                { value: 'sum', label: 'Sum (combo total)' },
                { value: 'mixed', label: 'Mixed (random)' },
            ],
        },
        {
            type: 'select',
            key: 'element',
            label: 'Damage Type',
            value: 'mixed',
            group: 'Style',
            options: [
                { value: 'physical', label: 'Physical' },
                { value: 'fire', label: 'Fire' },
                { value: 'ice', label: 'Ice' },
                { value: 'poison', label: 'Poison' },
                { value: 'heal', label: 'Heal (+)' },
                { value: 'mixed', label: 'Mixed' },
            ],
        },
        { type: 'action', key: 'hit', label: 'Hit', style: 'primary', group: 'Actions' },
        { type: 'action', key: 'crit-burst', label: 'Crit Burst ×5', style: 'danger', group: 'Actions' },
        { type: 'action', key: 'flurry', label: 'Flurry ×12', group: 'Actions' },
        { type: 'toggle', key: 'autoHit', label: 'Auto Hit', value: true, group: 'Feel' },
        { type: 'slider', key: 'hitRate', label: 'Hits / sec', min: 0.5, max: 12, step: 0.5, value: 3, group: 'Feel' },
        { type: 'slider', key: 'critChance', label: 'Crit Chance', min: 0, max: 1, step: 0.05, value: 0.2, group: 'Feel' },
        { type: 'slider', key: 'baseDamage', label: 'Base Damage', min: 5, max: 5000, step: 5, value: 240, group: 'Feel' },
        { type: 'slider', key: 'gravity', label: 'Arc Gravity', min: 200, max: 2400, step: 50, value: 1100, unit: 'px/s²', group: 'Feel' },
        { type: 'slider', key: 'lifetime', label: 'Lifetime', min: 0.4, max: 2.5, step: 0.05, value: 1.1, unit: 's', group: 'Feel' },
        { type: 'toggle', key: 'hitStop', label: 'Hit-Stop on Crit', value: true, group: 'Feel' },
    ],
};

const STYLE_ARC = 0;
const STYLE_RISE = 1;
const STYLE_STACK = 2;
const STYLE_SHAKE = 3;
const STYLE_SUM = 4;
const STYLE_IDS = ['arc', 'rise', 'stack', 'shake', 'sum'];

const ELEMENTS = ['physical', 'fire', 'ice', 'poison', 'heal'];
const ELEMENT_COLORS: Record<string, Color> = {
    physical: hexColor('#f4f7ff'),
    fire: hexColor('#ff9a3c'),
    ice: hexColor('#7fe3ff'),
    poison: hexColor('#9cff5c'),
    heal: hexColor('#4be39a'),
};
const CRIT_COLOR = hexColor('#ffd65c');
const SHADOW_COLOR = hexColor('#140a1e');

const DUMMY_X = -40;
const DUMMY_Y = -110;
const HEAD_Y = DUMMY_Y + 150;
const SUM_X = 230;
const SUM_Y = 150;
const MAX_NUMBERS = 64;
const MAX_SPARKS = 48;
const STACK_STEP = 34;
const STACK_CAP_Y = HEAD_Y + STACK_STEP * 4;

interface DmgNum {
    node: Node;
    label: Label;
    shadow: Label;
    style: number;
    t: number;
    life: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    baseX: number;
    startY: number;
    targetY: number;
    crit: boolean;
    value: number;
    color: Color;
    /** Sum style: số nhỏ bay vào tổng, cộng khi tới nơi. */
    feeding: boolean;
}

interface Spark {
    node: Node;
    sprite: Sprite;
    x: number;
    y: number;
    vx: number;
    vy: number;
    t: number;
    life: number;
}

/**
 * Demo — Combat Juice: Damage Number Styles.
 * - Mọi số dùng Label CacheMode.CHAR trong cùng một layer → dùng chung atlas chữ của engine, batch chung.
 * - Bao cát, tia lửa, vòng sóng là Sprite từ 1 CanvasAtlas → 1 draw call.
 * - Toàn bộ chuyển động cập nhật thủ công trong onUpdate (không tween, không cấp phát mỗi frame).
 */
export class DamageNumberStylesDemo extends BaseAnimationDemo {
    public readonly meta = DAMAGE_NUMBERS_META;

    private _atlas: CanvasAtlas | null = null;
    private _visualLayer!: Node;
    private _numberLayer!: Node;
    private _numPool!: NodePool;
    private _sparkPool!: NodePool;
    private _nums: DmgNum[] = [];
    private _sparks: Spark[] = [];

    private _dummy!: Node;
    private _dummyFlash!: Sprite;
    private _ring!: Node;
    private _ringSprite!: Sprite;
    private _ringT = 1;

    private _squash = 0;
    private _squashVel = 0;
    private _knock = 0;
    private _knockVel = 0;
    private _flash = 0;

    private _sumNode!: Node;
    private _sumLabel!: Label;
    private _sumTitle!: Label;
    private _sumValue = 0;
    private _sumShown = 0;
    private _sumIdle = 0;
    private _sumPunch = 0;
    private _sumPunchVel = 0;
    private _sumFade = 0;

    private _statsLabel!: Label;
    private _statsTimer = 0;
    private _hits = 0;
    private _crits = 0;
    private _dmgWindow: number[] = [];
    private _time = 0;
    private _autoTimer = 0.4;

    private _tmpColor = new Color();

    protected onEnter(_ctx: DemoContext): void {
        this.buildAtlas();
        const bg = makeGfx('Panels', this.root);
        drawPanel(bg, -450, -300, 900, 580, 18);
        // Sàn + vạch kẻ (vẽ một lần)
        bg.strokeColor = PALETTE.grid;
        bg.lineWidth = 2;
        bg.moveTo(-430, DUMMY_Y - 4);
        bg.lineTo(430, DUMMY_Y - 4);
        bg.stroke();

        this._visualLayer = makeNode('VisualLayer', this.root);
        this._numberLayer = makeNode('NumberLayer', this.root);

        this.makeSprite('Shadow', this._visualLayer, 'shadow', DUMMY_X, DUMMY_Y, 140, 32);
        this._dummy = makeNode('Dummy', this._visualLayer, DUMMY_X, DUMMY_Y);
        const body = this.makeSprite('Body', this._dummy, 'dummy', 0, 85, 130, 180);
        body.node.setPosition(0, 85, 0);
        this._dummyFlash = this.makeSprite('Flash', this._dummy, 'dummyFlash', 0, 85, 130, 180);
        this._dummyFlash.color = new Color(255, 255, 255, 0);

        this._ringSprite = this.makeSprite('Ring', this._visualLayer, 'ring', DUMMY_X, HEAD_Y - 40, 90, 90);
        this._ring = this._ringSprite.node;
        this._ring.active = false;

        this._numPool = this.createPool();
        this._sparkPool = this.createPool();

        // Tất cả label (kể cả tĩnh) để CHAR → batch chung với số sát thương
        const L = this._numberLayer;
        makeLabel(L, 'DAMAGE NUMBER STYLES', 18, PALETTE.text, -430, 262, { bold: true, align: 'left', dynamic: true, width: 420 });
        makeLabel(L, 'Click anywhere to hit · crit = bigger + hit-stop', 13, PALETTE.textDim, -430, 236, { align: 'left', dynamic: true, width: 420 });
        this._statsLabel = makeLabel(L, '', 13, PALETTE.textDim, -430, -262, { align: 'left', dynamic: true, width: 600 });

        this._sumNode = makeNode('SumTotal', L, SUM_X, SUM_Y);
        this._sumTitle = makeLabel(this._sumNode, 'COMBO TOTAL', 13, PALETTE.textDim, 0, 44, { bold: true, dynamic: true });
        this._sumLabel = makeLabel(this._sumNode, '0', 40, PALETTE.yellow, 0, 0, { bold: true, dynamic: true });
        this._sumNode.active = false;

        this.refreshStats();
    }

    // ------------------------------------------------------------------ Atlas

    private buildAtlas() {
        const dummyShape = (c: CanvasRenderingContext2D, w: number, h: number, fill: string | null) => {
            const solid = fill !== null;
            // Cọc gỗ
            c.fillStyle = solid ? fill! : '#7a4a26';
            c.fillRect(w / 2 - 9, h * 0.55, 18, h * 0.45);
            // Thân bao cát
            roundRectPath(c, 14, 30, w - 28, h * 0.62, 30);
            if (solid) {
                c.fillStyle = fill!;
                c.fill();
            } else {
                const g = c.createLinearGradient(0, 30, 0, h * 0.8);
                g.addColorStop(0, '#d9b27a');
                g.addColorStop(1, '#9c7041');
                c.fillStyle = g;
                c.fill();
                c.strokeStyle = '#5a3a1c';
                c.lineWidth = 3;
                c.stroke();
                // Dây buộc
                c.strokeStyle = '#5a3a1c';
                c.lineWidth = 4;
                for (const yy of [h * 0.36, h * 0.6]) {
                    c.beginPath();
                    c.moveTo(16, yy);
                    c.lineTo(w - 16, yy);
                    c.stroke();
                }
                // Hồng tâm
                c.fillStyle = '#ff4d5e';
                c.beginPath();
                c.arc(w / 2, h * 0.48, 18, 0, Math.PI * 2);
                c.fill();
                c.fillStyle = '#ffffff';
                c.beginPath();
                c.arc(w / 2, h * 0.48, 10, 0, Math.PI * 2);
                c.fill();
                c.fillStyle = '#ff4d5e';
                c.beginPath();
                c.arc(w / 2, h * 0.48, 4, 0, Math.PI * 2);
                c.fill();
            }
            // Đầu
            c.beginPath();
            c.arc(w / 2, 26, 24, 0, Math.PI * 2);
            if (solid) {
                c.fillStyle = fill!;
                c.fill();
            } else {
                c.fillStyle = '#e8c48c';
                c.fill();
                c.strokeStyle = '#5a3a1c';
                c.lineWidth = 3;
                c.stroke();
                // Mắt chữ X
                c.strokeStyle = '#3a2412';
                c.lineWidth = 3;
                for (const ex of [w / 2 - 9, w / 2 + 9]) {
                    c.beginPath();
                    c.moveTo(ex - 4, 20);
                    c.lineTo(ex + 4, 28);
                    c.moveTo(ex + 4, 20);
                    c.lineTo(ex - 4, 28);
                    c.stroke();
                }
            }
        };
        this._atlas = new CanvasAtlas([
            { name: 'dummy', w: 130, h: 180, draw: (c, w, h) => dummyShape(c, w, h, null) },
            { name: 'dummyFlash', w: 130, h: 180, draw: (c, w, h) => dummyShape(c, w, h, '#ffffff') },
            {
                name: 'shadow',
                w: 140,
                h: 32,
                draw: (c, w, h) => {
                    const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
                    g.addColorStop(0, 'rgba(0,0,0,0.55)');
                    g.addColorStop(1, 'rgba(0,0,0,0)');
                    c.fillStyle = g;
                    c.save();
                    c.scale(1, h / w);
                    c.fillRect(0, 0, w, w);
                    c.restore();
                },
            },
            {
                name: 'spark',
                w: 32,
                h: 8,
                draw: (c, w, h) => {
                    const g = c.createLinearGradient(0, 0, w, 0);
                    g.addColorStop(0, 'rgba(255,255,255,0)');
                    g.addColorStop(1, 'rgba(255,255,255,1)');
                    c.fillStyle = g;
                    c.beginPath();
                    c.moveTo(0, h / 2);
                    c.lineTo(w - 4, 0);
                    c.lineTo(w, h / 2);
                    c.lineTo(w - 4, h);
                    c.closePath();
                    c.fill();
                },
            },
            {
                name: 'ring',
                w: 90,
                h: 90,
                draw: (c, w) => {
                    c.strokeStyle = cssColor('#ffffff', 1);
                    c.lineWidth = 5;
                    c.beginPath();
                    c.arc(w / 2, w / 2, w / 2 - 4, 0, Math.PI * 2);
                    c.stroke();
                },
            },
        ]);
    }

    private makeSprite(name: string, parent: Node, frame: string, x: number, y: number, w: number, h: number): Sprite {
        const n = makeNode(name, parent, x, y);
        n.addComponent(UITransform).setContentSize(w, h);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = this._atlas!.get(frame);
        return sp;
    }

    // ------------------------------------------------------------------ Hit logic

    private pickStyle(): number {
        const s = this.str('style');
        if (s === 'mixed') return Math.floor(Math.random() * 4); // sum không trộn để tổng không nhảy loạn
        const i = STYLE_IDS.indexOf(s);
        return i < 0 ? STYLE_ARC : i;
    }

    private pickElement(): string {
        const e = this.str('element');
        if (e === 'mixed') return ELEMENTS[Math.floor(Math.random() * 4)];
        return e;
    }

    private doHit(forceCrit = false) {
        if (!this.alive) return;
        const crit = forceCrit || Math.random() < this.num('critChance');
        const element = this.pickElement();
        const heal = element === 'heal';
        const base = this.num('baseDamage');
        const value = Math.max(1, Math.round(base * (0.8 + Math.random() * 0.4) * (crit ? 2.5 : 1)));
        const style = this.pickStyle();

        this._hits++;
        if (crit) this._crits++;
        if (!heal) this._dmgWindow.push(this._time, value);

        // Phản hồi bao cát: flash + squash + knockback (spring thủ công)
        this._flash = heal ? 0.35 : 1;
        this._squashVel -= crit ? 9 : 5;
        this._knockVel += (crit ? 520 : 280) * (heal ? 0 : 1);
        if (!heal) this.spawnSparks(crit ? 12 : 6, crit);
        if (crit) {
            this._ringT = 0;
            this._ring.active = true;
            playImpact();
            if (this.bool('hitStop')) triggerHitStop(70, 0.05);
            this.ctx.fx.addTrauma(0.35);
            this.ctx.fx.zoomPunch(10);
        } else {
            if (heal) playPop();
            else playSlash();
            this.ctx.fx.addTrauma(0.08);
        }
        this.spawnNumber(value, crit, element, style);
    }

    private spawnNumber(value: number, crit: boolean, element: string, style: number) {
        // Giới hạn số đang sống: tái chế số cũ nhất
        if (this._nums.length >= MAX_NUMBERS) this.recycleNumber(0);

        const node = this.obtainNumberNode();
        const shadow = node.children[0].getComponent(Label)!;
        const label = node.children[1].getComponent(Label)!;
        const heal = element === 'heal';
        const text = (heal ? '+' : '') + formatInt(value) + (crit ? '!' : '');
        label.string = text;
        shadow.string = text;
        const size = crit ? 42 : style === STYLE_SUM ? 22 : 30;
        label.fontSize = size;
        label.lineHeight = size + 4;
        shadow.fontSize = size;
        shadow.lineHeight = size + 4;
        const color = crit && !heal ? CRIT_COLOR : ELEMENT_COLORS[element];

        const x = DUMMY_X + (Math.random() - 0.5) * 50;
        const y = HEAD_Y + (Math.random() - 0.5) * 20;
        const n: DmgNum = {
            node,
            label,
            shadow,
            style,
            t: 0,
            life: this.num('lifetime') * (crit ? 1.25 : 1),
            x,
            y,
            vx: 0,
            vy: 0,
            baseX: x,
            startY: y,
            targetY: y,
            crit,
            value,
            color,
            feeding: false,
        };
        switch (style) {
            case STYLE_ARC: {
                const dir = Math.random() < 0.5 ? -1 : 1;
                n.vx = dir * (90 + Math.random() * 140);
                n.vy = 420 + Math.random() * 160 + (crit ? 120 : 0);
                break;
            }
            case STYLE_STACK:
                // Đẩy các số stack đang sống lên trên một bậc
                for (const o of this._nums) {
                    if (o.style !== STYLE_STACK) continue;
                    // Trần chồng: số bị đẩy chạm trần thì dừng lại và mờ nhanh → không tràn khỏi panel
                    o.targetY = Math.min(o.targetY + STACK_STEP * (crit ? 1.4 : 1), STACK_CAP_Y);
                    if (o.targetY >= STACK_CAP_Y) o.t = Math.max(o.t, o.life * 0.85);
                }
                n.x = n.baseX = DUMMY_X + 90;
                n.y = n.targetY = HEAD_Y - 10;
                break;
            case STYLE_SUM:
                n.feeding = true;
                n.life = 0.45;
                break;
        }
        node.setPosition(n.x, n.y, 0);
        node.setScale(0.01, 0.01, 1);
        this._nums.push(n);
    }

    private obtainNumberNode(): Node {
        let node = this._numPool.get();
        if (!node) {
            node = makeNode('Dmg', this._numberLayer);
            const sh = makeLabel(node, '', 30, SHADOW_COLOR, 3, -3, { bold: true, dynamic: true });
            sh.node.name = 'Shadow';
            const lb = makeLabel(node, '', 30, PALETTE.text, 0, 0, { bold: true, dynamic: true });
            lb.node.name = 'Main';
        } else {
            node.setParent(this._numberLayer);
        }
        node.active = true;
        return node;
    }

    private recycleNumber(index: number) {
        const n = this._nums[index];
        this._nums.splice(index, 1);
        if (n.node.isValid) this._numPool.put(n.node);
    }

    private spawnSparks(count: number, crit: boolean) {
        for (let i = 0; i < count; i++) {
            if (this._sparks.length >= MAX_SPARKS) break;
            let node = this._sparkPool.get();
            let sprite: Sprite;
            if (!node) {
                sprite = this.makeSprite('Spark', this._visualLayer, 'spark', 0, 0, 32, 8);
                node = sprite.node;
            } else {
                node.setParent(this._visualLayer);
                sprite = node.getComponent(Sprite)!;
            }
            node.active = true;
            const ang = Math.random() * Math.PI * 2;
            const spd = (crit ? 420 : 260) * (0.5 + Math.random() * 0.8);
            const sx = DUMMY_X + Math.cos(ang) * 20;
            const sy = DUMMY_Y + 95 + Math.sin(ang) * 30;
            node.setPosition(sx, sy, 0);
            node.angle = (ang * 180) / Math.PI;
            sprite.color = crit ? CRIT_COLOR : PALETTE.text;
            this._sparks.push({ node, sprite, x: sx, y: sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, t: 0, life: 0.25 + Math.random() * 0.2 });
        }
    }

    private addToSum(value: number, crit: boolean) {
        this._sumValue += value;
        this._sumIdle = 0;
        this._sumFade = 1;
        this._sumNode.active = true;
        this._sumPunchVel += crit ? 14 : 7;
        this._sumLabel.color = crit ? CRIT_COLOR : PALETTE.yellow;
        playPop();
    }

    // ------------------------------------------------------------------ Params / actions

    protected onParamChanged(key: string, _value: DemoParamValue): void {
        if (key === 'style' && this.str('style') !== 'sum') {
            this._sumIdle = 99;
            // Số đang bay về ô tổng không được hồi sinh bảng COMBO TOTAL nữa
            for (const n of this._nums) n.feeding = false;
        }
    }

    protected onAction(id: string): void {
        if (id === 'hit') this.doHit();
        else if (id === 'crit-burst') {
            for (let i = 0; i < 5; i++) this.delay(i * 0.12, () => this.doHit(true));
        } else if (id === 'flurry') {
            for (let i = 0; i < 12; i++) this.delay(i * 0.055, () => this.doHit(false));
        }
    }

    protected onReplay(): void {
        // Hủy Flurry / Crit Burst đang hẹn giờ của lượt trước
        this.clearDelays();
        for (let i = this._nums.length - 1; i >= 0; i--) this.recycleNumber(i);
        this._sumValue = 0;
        this._sumShown = 0;
        this._sumNode.active = false;
        this.onAction('flurry');
    }

    public onPointerDown(_x: number, _y: number): void {
        this.doHit();
    }

    public getCodeSnippet(): string {
        const style = this.str('style');
        return [
            `// Damage Number (${style}) — Cocos Creator 3.7.3, pooled + Zero-GC`,
            `import { Label, Node, NodePool } from 'cc';`,
            '',
            'const pool = new NodePool();',
            'function spawn(layer: Node, text: string, x: number, y: number, crit: boolean) {',
            '    const node = pool.get() ?? createNumberNode(); // Label.CacheMode.CHAR → batch chung atlas chữ',
            '    node.getComponent(Label)!.string = text;',
            `    live.push({ node, t: 0, life: ${fmtValue(this.num('lifetime'))}, x, y,`,
            `        vx: (Math.random() < 0.5 ? -1 : 1) * 150, vy: 480, crit });`,
            '    layer.addChild(node);',
            '}',
            '',
            '// update(dt): không tween, không cấp phát',
            'for (let i = live.length - 1; i >= 0; i--) {',
            '    const n = live[i];',
            '    n.t += dt;',
            `    n.vy -= ${fmtValue(this.num('gravity'))} * dt; // gravity`,
            '    n.x += n.vx * dt; n.y += n.vy * dt;',
            '    const k = n.t / n.life;',
            '    const pop = n.t < 0.08 ? 0.3 + (n.t / 0.08) * 1.05 : Math.max(1, 1.35 - (n.t - 0.08) * 3);',
            '    n.node.setPosition(n.x, n.y, 0);',
            '    n.node.setScale(pop * (n.crit ? 1.5 : 1), pop * (n.crit ? 1.5 : 1), 1);',
            '    if (k >= 1) { pool.put(n.node); live.splice(i, 1); }',
            '}',
            `// crit: triggerHitStop(70, 0.05); critChance = ${fmtValue(this.num('critChance'))}`,
        ].join('\n');
    }

    // ------------------------------------------------------------------ Frame loop

    protected onUpdate(dt: number): void {
        this._time += dt;

        if (this.bool('autoHit')) {
            this._autoTimer -= dt;
            if (this._autoTimer <= 0) {
                this._autoTimer = 1 / this.num('hitRate');
                this.doHit();
            }
        }

        // Bao cát: spring squash + knockback, flash tắt dần
        const k = 220;
        const d = 16;
        this._squashVel += (-k * this._squash - d * this._squashVel) * dt;
        this._squash += this._squashVel * dt;
        this._knockVel += (-260 * this._knock - 18 * this._knockVel) * dt;
        this._knock += this._knockVel * dt;
        this._dummy.setPosition(DUMMY_X + this._knock * 0.06, DUMMY_Y, 0);
        this._dummy.angle = -this._knock * 0.05;
        const sq = clamp(this._squash * 0.06, -0.3, 0.3);
        this._dummy.setScale(1 - sq, 1 + sq, 1);
        if (this._flash > 0) {
            this._flash = Math.max(0, this._flash - dt * 7);
            this._tmpColor.set(255, 255, 255, Math.round(this._flash * 230));
            this._dummyFlash.color = this._tmpColor;
        }

        // Vòng sóng crit
        if (this._ring.active) {
            this._ringT += dt / 0.35;
            if (this._ringT >= 1) this._ring.active = false;
            else {
                const s = 0.4 + this._ringT * 2.2;
                this._ring.setScale(s, s, 1);
                this._tmpColor.set(255, 214, 92, Math.round((1 - this._ringT) * 255));
                this._ringSprite.color = this._tmpColor;
            }
        }

        // Tia lửa
        for (let i = this._sparks.length - 1; i >= 0; i--) {
            const s = this._sparks[i];
            s.t += dt;
            if (s.t >= s.life) {
                this._sparks.splice(i, 1);
                if (s.node.isValid) this._sparkPool.put(s.node);
                continue;
            }
            const drag = Math.exp(-6 * dt);
            s.vx *= drag;
            s.vy *= drag;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.node.setPosition(s.x, s.y, 0);
            const f = 1 - s.t / s.life;
            s.node.setScale(0.5 + f, 0.6 + f * 0.6, 1);
        }

        // Số sát thương
        const gravity = this.num('gravity');
        for (let i = this._nums.length - 1; i >= 0; i--) {
            const n = this._nums[i];
            n.t += dt;
            const kk = n.t / n.life;
            if (kk >= 1) {
                if (n.feeding) this.addToSum(n.value, n.crit);
                this.recycleNumber(i);
                continue;
            }
            let pop = popScale(n.t);
            switch (n.style) {
                case STYLE_ARC:
                    n.vy -= gravity * dt;
                    n.x += n.vx * dt;
                    n.y += n.vy * dt;
                    break;
                case STYLE_RISE: {
                    const e = 1 - Math.pow(1 - Math.min(1, n.t / (n.life * 0.7)), 3);
                    n.y = n.startY + 90 * e;
                    n.x = n.baseX + Math.sin(n.t * 5 + n.startY) * 6;
                    break;
                }
                case STYLE_STACK:
                    n.y = damp(n.y, n.targetY, 18, dt);
                    break;
                case STYLE_SHAKE:
                    if (n.t < 0.32) {
                        n.x = n.baseX + Math.sin(n.t * 95) * 9 * (1 - n.t / 0.32);
                        pop = 1.6 - n.t * 1.8; // xuất hiện to rồi dằn xuống
                    } else {
                        n.y += 45 * dt;
                    }
                    break;
                case STYLE_SUM: {
                    // Bay cong về ô tổng
                    const e = kk * kk * (3 - 2 * kk);
                    n.x = n.baseX + (SUM_X - n.baseX) * e;
                    n.y = n.startY + (SUM_Y - 6 - n.startY) * e + Math.sin(kk * Math.PI) * 42;
                    pop = 1 - kk * 0.4;
                    break;
                }
            }
            const s = pop * (n.crit ? 1.15 : 1);
            n.node.setPosition(n.x, n.y, 0);
            n.node.setScale(s, s, 1);
            const alpha = n.style === STYLE_SUM ? 1 : kk > 0.7 ? (1 - kk) / 0.3 : 1;
            const c = n.color;
            this._tmpColor.set(c.r, c.g, c.b, Math.round(alpha * 255));
            n.label.color = this._tmpColor;
            this._tmpColor.set(SHADOW_COLOR.r, SHADOW_COLOR.g, SHADOW_COLOR.b, Math.round(alpha * 200));
            n.shadow.color = this._tmpColor;
        }

        this.updateSum(dt);

        this._statsTimer -= dt;
        if (this._statsTimer <= 0) {
            this._statsTimer = 0.25;
            this.refreshStats();
        }
    }

    private updateSum(dt: number) {
        if (!this._sumNode.active) return;
        this._sumPunchVel += (-260 * this._sumPunch - 14 * this._sumPunchVel) * dt;
        this._sumPunch += this._sumPunchVel * dt;
        // Số tổng chạy đuổi theo giá trị thật
        if (this._sumShown !== this._sumValue) {
            this._sumShown = damp(this._sumShown, this._sumValue, 14, dt);
            if (Math.abs(this._sumValue - this._sumShown) < 1) this._sumShown = this._sumValue;
            this._sumLabel.string = formatInt(Math.round(this._sumShown));
        }
        this._sumIdle += dt;
        if (this._sumIdle > 1.2) {
            // Hết combo: phóng to, bay lên, mờ dần rồi reset
            this._sumFade -= dt * 2;
            if (this._sumFade <= 0) {
                this._sumNode.active = false;
                this._sumValue = 0;
                this._sumShown = 0;
                this._sumLabel.string = '0';
                this._sumNode.setPosition(SUM_X, SUM_Y, 0);
                return;
            }
        }
        const lift = (1 - this._sumFade) * 40;
        const s = 1 + this._sumPunch * 0.03 + (1 - this._sumFade) * 0.4;
        this._sumNode.setPosition(SUM_X, SUM_Y + lift, 0);
        this._sumNode.setScale(s, s, 1);
        const a = Math.round(clamp(this._sumFade, 0, 1) * 255);
        const c = this._sumLabel.color;
        this._tmpColor.set(c.r, c.g, c.b, a);
        this._sumLabel.color = this._tmpColor;
        this._tmpColor.set(PALETTE.textDim.r, PALETTE.textDim.g, PALETTE.textDim.b, a);
        this._sumTitle.color = this._tmpColor;
    }

    private refreshStats() {
        // DPS trong cửa sổ 3 giây gần nhất (mảng phẳng [time, value, ...])
        const w = this._dmgWindow;
        let drop = 0;
        while (drop < w.length && w[drop] < this._time - 3) drop += 2;
        if (drop > 0) w.splice(0, drop);
        let sum = 0;
        for (let i = 1; i < w.length; i += 2) sum += w[i];
        this._statsLabel.string = `DPS ${formatInt(Math.round(sum / 3))}   ·   hits ${this._hits}   ·   crits ${this._crits}   ·   live numbers ${this._nums.length}`;
    }

    protected onExit(): void {
        this._nums.length = 0;
        this._sparks.length = 0;
        this._atlas?.destroy();
        this._atlas = null;
    }
}

/** Pop: 0.3 → 1.35 trong 80ms rồi hạ về 1. */
function popScale(t: number): number {
    if (t < 0.08) return 0.3 + (t / 0.08) * 1.05;
    if (t < 0.2) return 1.35 - ((t - 0.08) / 0.12) * 0.35;
    return 1;
}

function clamp(v: number, lo: number, hi: number): number {
    return v < lo ? lo : v > hi ? hi : v;
}

function formatInt(v: number): string {
    const s = String(Math.abs(v));
    let out = '';
    for (let i = 0; i < s.length; i++) {
        if (i > 0 && (s.length - i) % 3 === 0) out += ',';
        out += s[i];
    }
    return v < 0 ? '-' + out : out;
}

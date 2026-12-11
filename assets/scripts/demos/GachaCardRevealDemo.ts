import { Color, Label, Material, Node, NodePool, resources, Sprite, SpriteFrame, Tween, tween, UITransform, Vec3, Vec4 } from 'cc';
import { damp } from '../core/AnimationUtils';
import { getSpriteFrameUVRect } from '../core/ShaderUtils';
import { playCoin, playFlip, playImpact, playPop, playWhoosh } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { CanvasAtlas, roundRectPath } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { drawPanel, hexColor, makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

export const GACHA_REVEAL_META: DemoMeta = {
    id: 'gacha-card-reveal',
    title: 'Gacha Card Reveal',
    category: 'ui-tween',
    description:
        'Mở thẻ gacha đủ bộ juice: pop-in BackOut → rung anticipation tăng dần theo độ hiếm → lật thẻ (scaleX 1→0 đổi mặt → BackOut) → nổ hạt pooled, tia sáng xoay, flash màn hình, stamp độ hiếm. Thẻ SSR/UR phủ shader streamer-sheen. Pull ×10 lật lần lượt, thẻ hiếm nhất để cuối.',
    tags: ['Gacha', 'Card Flip', 'Anticipation', 'Tween', 'streamer-sheen', 'CanvasAtlas'],
    sourcePath: 'assets/scripts/demos/GachaCardRevealDemo.ts',
    skillRef: '.agents/skills/cocos-373-tween-and-juice/references/ui-microinteractions.md',
    params: [
        { type: 'action', key: 'pull-1', label: 'Pull ×1', style: 'primary', group: 'Pull' },
        { type: 'action', key: 'pull-10', label: 'Pull ×10', style: 'danger', group: 'Pull' },
        {
            type: 'select',
            key: 'rarity',
            label: 'Force Rarity',
            value: 'random',
            group: 'Pull',
            options: [
                { value: 'random', label: 'Random (rates)' },
                { value: 'R', label: 'R' },
                { value: 'SR', label: 'SR' },
                { value: 'SSR', label: 'SSR' },
                { value: 'UR', label: 'UR' },
            ],
        },
        { type: 'toggle', key: 'autoPull', label: 'Auto Showcase', value: true, group: 'Pull' },
        { type: 'slider', key: 'anticipation', label: 'Anticipation', min: 0, max: 1.5, step: 0.05, value: 0.7, unit: 's', group: 'Feel' },
        { type: 'slider', key: 'flipDuration', label: 'Flip Duration', min: 0.15, max: 1, step: 0.05, value: 0.45, unit: 's', group: 'Feel' },
        { type: 'slider', key: 'burst', label: 'Burst Particles', min: 0, max: 2, step: 0.1, value: 1, unit: 'x', group: 'Feel' },
        { type: 'toggle', key: 'sheen', label: 'SSR/UR Sheen Shader', value: true, group: 'Feel' },
        { type: 'toggle', key: 'screenFlash', label: 'Screen Flash', value: true, group: 'Feel' },
    ],
};

const RARITIES = ['R', 'SR', 'SSR', 'UR'];
const RATES = [0.6, 0.28, 0.1, 0.02];
const RARITY_HEX = ['#5aa9ff', '#b47bff', '#ffd65c', '#ff5c9a'];
const RARITY_COLORS = RARITY_HEX.map((h) => hexColor(h));
const SSR_LIGHT = new Color(255, 246, 200, 255);
const UR_LIGHT = new Color(255, 220, 255, 255);
const NAMES = ['SQUIRE', 'ARCANIST', 'DRAGOON', 'SERAPH'];

const BIG_W = 180;
const BIG_H = 252;
const SMALL_W = 104;
const SMALL_H = 146;
const MAX_PARTICLES = 160;

type CardState = 'popping' | 'waiting' | 'shaking' | 'flipping' | 'revealed';

interface GachaCard {
    node: Node;
    face: Sprite;
    glow: Sprite;
    rank: number;
    state: CardState;
    timer: number;
    shakeDur: number;
    x: number;
    y: number;
    w: number;
    h: number;
    phase: number;
    best: boolean;
}

interface Particle {
    node: Node;
    sprite: Sprite;
    x: number;
    y: number;
    vx: number;
    vy: number;
    spin: number;
    t: number;
    life: number;
    size: number;
    color: Color;
}

/**
 * Demo — UI & Tween: Gacha Card Reveal.
 * - Lớp sau (tia sáng, glow) → lớp thẻ → lớp hạt + flash → label CHAR: cùng 1 CanvasAtlas nên batch theo lớp.
 * - Chuỗi mỗi thẻ là state machine trong onUpdate (pop → chờ stagger → rung → lật → reveal);
 *   tween chỉ dùng cho pop-in và lật, tự dọn khi exit (stopTweensRecursive của BaseAnimationDemo).
 */
export class GachaCardRevealDemo extends BaseAnimationDemo {
    public readonly meta = GACHA_REVEAL_META;

    private _atlas: CanvasAtlas | null = null;
    private _backLayer!: Node;
    private _cardLayer!: Node;
    private _frontLayer!: Node;
    private _labelLayer!: Node;
    private _beams!: Sprite;
    private _beams2!: Sprite;
    private _flash!: Sprite;
    private _stamp!: Label;
    private _statsLabel!: Label;
    private _hintLabel!: Label;
    private _ssrSheen: Material | null = null;
    private _urSheen: Material | null = null;

    private _cards: GachaCard[] = [];
    private _particlePool!: NodePool;
    private _particles: Particle[] = [];
    private _frames: (SpriteFrame | null)[] = [];
    private _backFrame: SpriteFrame | null = null;

    private _time = 0;
    private _beamRank = -1;
    private _beamA = 0;
    private _beamTarget = 0;
    private _beamX = 0;
    private _beamY = 0;
    private _flashA = 0;
    private _stampT = 1;
    private _stampColor = new Color();
    private _autoTimer = 0.6;
    private _autoCount = 0;
    private _pulls = 0;
    private _counts = [0, 0, 0, 0];
    private _pity = 0;
    private _allRevealedAt = -1;

    private _tmpColor = new Color();

    protected onEnter(_ctx: DemoContext): void {
        this.buildAtlas();
        this._frames = RARITIES.map((r) => this._atlas!.get('face_' + r));
        this._backFrame = this._atlas!.get('back');

        const bg = makeGfx('Panels', this.root);
        drawPanel(bg, -450, -300, 900, 580, 18);

        this._backLayer = makeNode('BackLayer', this.root);
        this._cardLayer = makeNode('CardLayer', this.root);
        this._frontLayer = makeNode('FrontLayer', this.root);
        this._labelLayer = makeNode('LabelLayer', this.root);

        this._beams = this.sprite('Beams', this._backLayer, 'beams', 0, 0, 620, 620);
        this._beams2 = this.sprite('Beams2', this._backLayer, 'beams', 0, 0, 460, 460);
        this._beams.color = new Color(255, 255, 255, 0);
        this._beams2.color = new Color(255, 255, 255, 0);
        // Flash cuối FrontLayer (cùng atlas với hạt → cùng batch), phủ kín backdrop 2600×1800; LabelLayer chỉ còn Label
        this._flash = this.sprite('Flash', this._frontLayer, 'white', 0, 0, 2600, 1800);
        this._flash.color = new Color(255, 255, 255, 0);

        this._particlePool = this.createPool();

        const L = this._labelLayer;
        makeLabel(L, 'GACHA CARD REVEAL', 18, PALETTE.text, -430, 262, { bold: true, align: 'left', dynamic: true, width: 420 });
        this._hintLabel = makeLabel(L, 'Pull ×1 / ×10 in the Inspector · click the stage to pull', 13, PALETTE.textDim, -430, 236, {
            align: 'left',
            dynamic: true,
            width: 520,
        });
        this._stamp = makeLabel(L, '', 56, PALETTE.yellow, 0, 0, { bold: true, dynamic: true });
        this._stamp.node.active = false;
        this._statsLabel = makeLabel(L, '', 13, PALETTE.textDim, -430, -262, { align: 'left', dynamic: true, width: 860 });
        this.refreshStats();

        // Shader sheen dùng lại từ Shader VFX Lab (assets/resources/shaders/streamer-sheen)
        resources.load('shaders/streamer-sheen', Material, (err, mat) => {
            if (err || !mat || !this.alive) return;
            this._ssrSheen = this.makeSheenMaterial(mat, this._frames[2], SSR_LIGHT);
            this._urSheen = this.makeSheenMaterial(mat, this._frames[3], UR_LIGHT);
            for (const c of this._cards) if (c.state === 'revealed') this.applySheen(c);
        });

        this.pull(1);
    }

    // ------------------------------------------------------------------ Atlas

    private buildAtlas() {
        const star = (c: CanvasRenderingContext2D, cx: number, cy: number, points: number, ro: number, ri: number) => {
            c.beginPath();
            for (let i = 0; i < points * 2; i++) {
                const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
                const r = i % 2 === 0 ? ro : ri;
                const x = cx + Math.cos(a) * r;
                const y = cy + Math.sin(a) * r;
                if (i === 0) c.moveTo(x, y);
                else c.lineTo(x, y);
            }
            c.closePath();
        };
        const face = (rank: number) => (c: CanvasRenderingContext2D, w: number, h: number) => {
            const col = RARITY_HEX[rank];
            // Khung ngoài
            roundRectPath(c, 2, 2, w - 4, h - 4, 16);
            if (rank === 3) {
                const rb = c.createLinearGradient(0, 0, w, h);
                ['#ff5c9a', '#ffd65c', '#4be39a', '#2ee6ff', '#9b7bff', '#ff5c9a'].forEach((cc, i) => rb.addColorStop(i / 5, cc));
                c.fillStyle = rb;
            } else {
                c.fillStyle = col;
            }
            c.fill();
            // Nền trong
            roundRectPath(c, 9, 9, w - 18, h - 18, 11);
            const g = c.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, ['#16304f', '#2a1a5e', '#4a3510', '#3a0f3a'][rank]);
            g.addColorStop(1, '#0b1020');
            c.fillStyle = g;
            c.fill();
            // Hào quang emblem
            const rg = c.createRadialGradient(w / 2, h * 0.43, 4, w / 2, h * 0.43, w * 0.48);
            rg.addColorStop(0, col);
            rg.addColorStop(1, 'rgba(0,0,0,0)');
            c.globalAlpha = 0.55;
            c.fillStyle = rg;
            c.fillRect(9, 9, w - 18, h - 18);
            c.globalAlpha = 1;
            // Emblem sao: số cánh tăng theo độ hiếm
            star(c, w / 2, h * 0.43, 4 + rank, w * 0.3, w * 0.12);
            const sg = c.createLinearGradient(0, h * 0.2, 0, h * 0.65);
            sg.addColorStop(0, '#ffffff');
            sg.addColorStop(1, col);
            c.fillStyle = sg;
            c.fill();
            c.strokeStyle = 'rgba(0,0,0,0.5)';
            c.lineWidth = 2;
            c.stroke();
            // Sao độ hiếm
            c.fillStyle = '#ffd65c';
            const n = rank + 3;
            for (let i = 0; i < n; i++) {
                star(c, w / 2 + (i - (n - 1) / 2) * 17, 26, 5, 7, 3);
                c.fill();
            }
            // Banner tên + độ hiếm
            c.fillStyle = 'rgba(0,0,0,0.55)';
            c.fillRect(9, h * 0.72, w - 18, h * 0.2);
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillStyle = '#e8f0ff';
            c.font = 'bold 17px Helvetica, Arial, sans-serif';
            c.fillText(NAMES[rank], w / 2, h * 0.775);
            c.fillStyle = col;
            c.font = 'bold 22px Helvetica, Arial, sans-serif';
            c.fillText(RARITIES[rank], w / 2, h * 0.865);
        };
        this._atlas = new CanvasAtlas(
            [
                { name: 'face_R', w: BIG_W, h: BIG_H, draw: face(0) },
                { name: 'face_SR', w: BIG_W, h: BIG_H, draw: face(1) },
                { name: 'face_SSR', w: BIG_W, h: BIG_H, draw: face(2) },
                { name: 'face_UR', w: BIG_W, h: BIG_H, draw: face(3) },
                {
                    name: 'back',
                    w: BIG_W,
                    h: BIG_H,
                    draw: (c, w, h) => {
                        roundRectPath(c, 2, 2, w - 4, h - 4, 16);
                        c.fillStyle = '#c9a24a';
                        c.fill();
                        roundRectPath(c, 9, 9, w - 18, h - 18, 11);
                        c.fillStyle = '#1b1640';
                        c.fill();
                        c.save();
                        roundRectPath(c, 9, 9, w - 18, h - 18, 11);
                        c.clip();
                        c.strokeStyle = 'rgba(201,162,74,0.25)';
                        c.lineWidth = 2;
                        for (let i = -h; i < w + h; i += 18) {
                            c.beginPath();
                            c.moveTo(i, 0);
                            c.lineTo(i + h, h);
                            c.moveTo(i, h);
                            c.lineTo(i + h, 0);
                            c.stroke();
                        }
                        c.restore();
                        c.beginPath();
                        c.arc(w / 2, h / 2, w * 0.25, 0, Math.PI * 2);
                        c.fillStyle = '#2a2160';
                        c.fill();
                        c.strokeStyle = '#ffd65c';
                        c.lineWidth = 4;
                        c.stroke();
                        c.fillStyle = '#ffd65c';
                        c.font = 'bold 52px Helvetica, Arial, sans-serif';
                        c.textAlign = 'center';
                        c.textBaseline = 'middle';
                        c.fillText('?', w / 2, h / 2 + 2);
                    },
                },
                {
                    name: 'beams',
                    w: 200,
                    h: 200,
                    draw: (c, w) => {
                        const cx = w / 2;
                        for (let i = 0; i < 16; i++) {
                            const a = (i / 16) * Math.PI * 2;
                            const g = c.createLinearGradient(cx, cx, cx + Math.cos(a) * cx, cx + Math.sin(a) * cx);
                            g.addColorStop(0, 'rgba(255,255,255,0.9)');
                            g.addColorStop(1, 'rgba(255,255,255,0)');
                            c.fillStyle = g;
                            c.beginPath();
                            c.moveTo(cx, cx);
                            c.arc(cx, cx, cx, a - 0.07, a + 0.07);
                            c.closePath();
                            c.fill();
                        }
                    },
                },
                {
                    name: 'glow',
                    w: 96,
                    h: 96,
                    draw: (c, w) => {
                        const g = c.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2);
                        g.addColorStop(0, 'rgba(255,255,255,1)');
                        g.addColorStop(0.4, 'rgba(255,255,255,0.5)');
                        g.addColorStop(1, 'rgba(255,255,255,0)');
                        c.fillStyle = g;
                        c.fillRect(0, 0, w, w);
                    },
                },
                {
                    name: 'star',
                    w: 24,
                    h: 24,
                    draw: (c, w) => {
                        star(c, w / 2, w / 2, 4, w / 2, w / 8);
                        c.fillStyle = '#ffffff';
                        c.fill();
                    },
                },
                { name: 'white', w: 8, h: 8, draw: (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); } },
            ],
            1.6
        );
    }

    private sprite(name: string, parent: Node, frame: string, x: number, y: number, w: number, h: number): Sprite {
        const n = makeNode(name, parent, x, y);
        n.addComponent(UITransform).setContentSize(w, h);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = this._atlas!.get(frame);
        return sp;
    }

    // ------------------------------------------------------------------ Pull flow

    private rollRank(): number {
        const forced = RARITIES.indexOf(this.str('rarity'));
        if (forced >= 0) return forced;
        // Pity mềm: 30 lượt chưa có SSR → ép SSR
        if (this._pity >= 30) return 2;
        let r = Math.random();
        for (let i = RATES.length - 1; i >= 0; i--) {
            // Duyệt từ hiếm nhất để cộng dồn đúng tỉ lệ
            if (r < RATES[i]) return i;
            r -= RATES[i];
        }
        return 0;
    }

    private clearCards() {
        for (const c of this._cards) {
            Tween.stopAllByTarget(c.node);
            if (c.node.isValid) c.node.destroy();
            if (c.glow.node.isValid) c.glow.node.destroy();
        }
        this._cards.length = 0;
        this._beamTarget = 0;
        this._beamRank = -1;
        this._allRevealedAt = -1;
        this._stamp.node.active = false;
    }

    private pull(count: number) {
        if (!this.alive) return;
        this.clearCards();
        const ranks: number[] = [];
        for (let i = 0; i < count; i++) ranks.push(this.rollRank());
        // Pull ×10 random: bảo đảm ít nhất 1 SR
        if (count === 10 && this.str('rarity') === 'random' && ranks.every((r) => r === 0)) ranks[9] = 1;

        this._pulls += count;
        for (const r of ranks) {
            this._counts[r]++;
            this._pity = r >= 2 ? 0 : this._pity + 1;
        }
        let bestIdx = 0;
        for (let i = 1; i < ranks.length; i++) if (ranks[i] >= ranks[bestIdx]) bestIdx = i;

        const big = count === 1;
        const w = big ? BIG_W : SMALL_W;
        const h = big ? BIG_H : SMALL_H;
        const antic = this.num('anticipation');
        // Thứ tự lật: lần lượt, thẻ hiếm nhất để cuối
        const order: number[] = [];
        for (let i = 0; i < count; i++) if (i !== bestIdx) order.push(i);
        order.push(bestIdx);

        for (let i = 0; i < count; i++) {
            const x = big ? 0 : -264 + (i % 5) * 132;
            const y = big ? 10 : i < 5 ? 92 : -86;
            const glow = this.sprite('Glow', this._backLayer, 'glow', x, y, w * 2.1, h * 1.9);
            glow.color = new Color(255, 255, 255, 0);
            const face = this.sprite('Card', this._cardLayer, 'back', 0, 0, w, h);
            const node = face.node;
            node.setPosition(x, y, 0);
            node.setScale(0.01, 0.01, 1);
            const rank = ranks[i];
            const seq = order.indexOf(i);
            const isBest = i === bestIdx;
            const card: GachaCard = {
                node,
                face,
                glow,
                rank,
                state: 'popping',
                timer: 0.35 + i * 0.05 + (big ? 0.1 : 0.25 + seq * 0.16),
                shakeDur: big || isBest ? antic * (0.5 + rank * 0.35) : antic * 0.15,
                x,
                y,
                w,
                h,
                phase: Math.random() * 6,
                best: isBest && rank >= 2,
            };
            tween(node)
                .delay(i * 0.05)
                .call(() => playPop())
                .to(0.3, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
                .start();
            this._cards.push(card);
        }
        playWhoosh();
        this.refreshStats();
    }

    private startFlip(card: GachaCard) {
        // Hủy pop-in / tween cũ trước khi lật (skip sớm hoặc anticipation = 0)
        Tween.stopAllByTarget(card.node);
        card.node.setScale(1, 1, 1);
        card.state = 'flipping';
        card.node.angle = 0;
        const half = this.num('flipDuration') / 2;
        playFlip();
        tween(card.node)
            .to(half, { scale: new Vec3(0, 1.06, 1) }, { easing: 'quadIn' })
            .call(() => {
                card.face.spriteFrame = this._frames[card.rank];
            })
            .to(half, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .call(() => this.reveal(card))
            .start();
    }

    private reveal(card: GachaCard) {
        if (!this.alive) return;
        card.state = 'revealed';
        const rank = card.rank;
        const big = card.w === BIG_W;
        const color = RARITY_COLORS[rank];
        const n = Math.round((big ? 20 + rank * 22 : 6 + rank * 8) * this.num('burst'));
        this.spawnBurst(card.x, card.y, n, rank, big ? 1 : 0.6);
        tween(card.node)
            .to(0.08, { scale: new Vec3(1.12, 1.12, 1) }, { easing: 'quadOut' })
            .to(0.35, { scale: new Vec3(1, 1, 1) }, { easing: 'elasticOut' })
            .start();
        if (rank >= 2) this.applySheen(card);
        const featured = big || card.best;
        if (featured && rank >= 1) {
            this._beamRank = rank;
            this._beamTarget = rank >= 2 ? 1 : 0.55;
            this._beamX = card.x;
            this._beamY = card.y;
        }
        if (featured) {
            this._stamp.string = RARITIES[rank] + (rank >= 2 ? '!!' : rank === 1 ? '!' : '');
            this._stampColor.set(color);
            this._stamp.color = color;
            this._stamp.node.active = true;
            this._stamp.node.setPosition(big ? card.x : 0, big ? card.y - card.h / 2 - 34 : -205, 0);
            this._stampT = 0;
        }
        if (rank >= 2) {
            if (this.bool('screenFlash')) this._flashA = rank === 3 ? 0.9 : 0.6;
            this.ctx.fx.zoomPunch(rank === 3 ? 18 : 12);
            this.ctx.fx.addTrauma(rank === 3 ? 0.45 : 0.3);
            playImpact();
            playCoin();
        } else {
            playPop();
        }
        if (this._cards.every((c) => c.state === 'revealed')) this._allRevealedAt = this._time;
    }

    private makeSheenMaterial(source: Material, frame: SpriteFrame | null, light: Color): Material | null {
        if (!frame) return null;
        const material = new Material();
        material.copy(source);
        material.setProperty('uvRect', getSpriteFrameUVRect(frame, new Vec4()));
        material.setProperty('lightColor', light);
        material.setProperty('lightWidth', 0.16);
        material.setProperty('interval', 1.8);
        return material;
    }

    private applySheen(card: GachaCard) {
        if (!this.bool('sheen') || card.rank < 2 || !card.face.isValid) return;
        card.face.customMaterial = card.rank === 3 ? this._urSheen : this._ssrSheen;
    }

    private spawnBurst(x: number, y: number, count: number, rank: number, scale: number) {
        for (let i = 0; i < count; i++) {
            if (this._particles.length >= MAX_PARTICLES) break;
            let node = this._particlePool.get();
            let sp: Sprite;
            if (!node) {
                sp = this.sprite('P', this._frontLayer, 'star', 0, 0, 24, 24);
                node = sp.node;
            } else {
                node.setParent(this._frontLayer);
                sp = node.getComponent(Sprite)!;
            }
            // Hạt luôn nằm dưới flash overlay
            node.setSiblingIndex(this._flash.node.getSiblingIndex());
            node.active = true;
            const ang = Math.random() * Math.PI * 2;
            const spd = (220 + Math.random() * 420) * scale * (0.7 + rank * 0.15);
            const color = rank === 3 ? RARITY_COLORS[Math.floor(Math.random() * 4)] : Math.random() < 0.3 ? PALETTE.text : RARITY_COLORS[rank];
            node.setPosition(x, y, 0);
            this._particles.push({
                node,
                sprite: sp,
                x,
                y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd + 120 * scale,
                spin: (Math.random() - 0.5) * 900,
                t: 0,
                life: 0.6 + Math.random() * 0.6,
                size: (0.5 + Math.random() * 0.9) * (0.7 + scale * 0.5),
                color,
            });
        }
    }

    // ------------------------------------------------------------------ Params / actions

    protected onParamChanged(key: string, value: DemoParamValue): void {
        if (key === 'sheen') {
            for (const c of this._cards) {
                if (c.state !== 'revealed' || c.rank < 2) continue;
                if (value) this.applySheen(c);
                else c.face.customMaterial = null;
            }
        }
    }

    protected onAction(id: string): void {
        if (id === 'pull-1') this.pull(1);
        else if (id === 'pull-10') this.pull(10);
        this._autoTimer = 4.5;
    }

    protected onReplay(): void {
        this.pull(1);
    }

    public onPointerDown(_x: number, _y: number): void {
        // Click khi đang chờ → lật ngay các thẻ còn úp (skip); đã mở hết → pull mới
        const pending = this._cards.filter((c) => c.state === 'popping' || c.state === 'waiting' || c.state === 'shaking');
        if (pending.length > 0) {
            for (const c of pending) this.startFlip(c);
            return;
        }
        if (this._cards.every((c) => c.state === 'revealed')) this.pull(1);
        this._autoTimer = 4.5;
    }

    public getCodeSnippet(): string {
        return [
            '// Gacha card flip — Cocos Creator 3.7.3',
            `import { tween, Vec3 } from 'cc';`,
            '',
            `const half = ${fmtValue(this.num('flipDuration'))} / 2;`,
            '// 1) Anticipation: rung tăng dần trong update (angle = sin(t*40) * amp * k)',
            `//    thời lượng = ${fmtValue(this.num('anticipation'))}s × (0.5 + rank × 0.35)`,
            '// 2) Flip: scaleX 1 → 0, đổi mặt, 0 → 1 BackOut',
            'tween(card)',
            "    .to(half, { scale: new Vec3(0, 1.06, 1) }, { easing: 'quadIn' })",
            '    .call(() => (face.spriteFrame = frames[rank]))',
            "    .to(half, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })",
            '    .call(() => reveal(card)) // burst pooled + beams + flash + stamp',
            '    .start();',
            '',
            '// 3) SSR/UR: mỗi rank dùng chung một SpriteFrame và material đã cấu hình uvRect.',
            'face.customMaterial = rank === 3 ? urSheen : rank === 2 ? ssrSheen : null;',
        ].join('\n');
    }

    // ------------------------------------------------------------------ Frame loop

    protected onUpdate(dt: number): void {
        this._time += dt;
        const t = this._time;

        for (const c of this._cards) {
            switch (c.state) {
                case 'popping':
                case 'waiting':
                    c.timer -= dt;
                    if (c.state === 'popping' && c.timer < 0.25) c.state = 'waiting';
                    if (c.timer <= 0) {
                        if (c.shakeDur > 0.02) {
                            c.state = 'shaking';
                            c.timer = c.shakeDur;
                        } else {
                            this.startFlip(c);
                        }
                    }
                    break;
                case 'shaking': {
                    c.timer -= dt;
                    const k = 1 - Math.max(0, c.timer) / c.shakeDur;
                    // Rung tăng dần + hé lộ màu glow (tease độ hiếm)
                    const amp = (2 + c.rank * 2.5) * k;
                    c.node.angle = Math.sin(t * 46) * amp;
                    const s = 1 + Math.sin(t * 23) * 0.015 * k + k * 0.04;
                    c.node.setScale(s, s, 1);
                    this.setGlow(c, k * (0.35 + c.rank * 0.2), k);
                    if (c.timer <= 0) this.startFlip(c);
                    break;
                }
                case 'revealed': {
                    const fl = Math.sin(t * 2 + c.phase) * (c.w === BIG_W ? 6 : 3);
                    c.node.setPosition(c.x, c.y + fl, 0);
                    const pulse = 0.45 + c.rank * 0.15 + Math.sin(t * 3 + c.phase) * 0.1;
                    c.glow.node.setPosition(c.x, c.y + fl, 0);
                    this.setGlow(c, pulse, 1);
                    break;
                }
            }
        }

        // Tia sáng sau thẻ nổi bật
        this._beamA = damp(this._beamA, this._beamTarget, 5, dt);
        if (this._beamA > 0.01 && this._beamRank >= 0) {
            this._beams.node.active = true;
            this._beams2.node.active = true;
            this._beams.node.setPosition(this._beamX, this._beamY, 0);
            this._beams2.node.setPosition(this._beamX, this._beamY, 0);
            this._beams.node.angle = t * 18;
            this._beams2.node.angle = -t * 30;
            const s = 0.8 + this._beamA * 0.2 + Math.sin(t * 2) * 0.03;
            this._beams.node.setScale(s, s, 1);
            this.tintRank(this._beamRank, t, this._tmpColor);
            this._tmpColor.a = Math.round(this._beamA * 150);
            this._beams.color = this._tmpColor;
            this._tmpColor.a = Math.round(this._beamA * 110);
            this._beams2.color = this._tmpColor;
        } else {
            this._beams.node.active = false;
            this._beams2.node.active = false;
        }

        if (this._flashA > 0) {
            this._flashA = Math.max(0, this._flashA - dt * 3);
            this._tmpColor.set(255, 255, 255, Math.round(this._flashA * 255));
            this._flash.color = this._tmpColor;
        }

        if (this._stamp.node.active) {
            this._stampT += dt;
            const k = this._stampT;
            const s = k < 0.12 ? 2.4 - k * 11 : 1 + Math.sin(t * 6) * 0.03;
            this._stamp.node.setScale(s, s, 1);
            if (this._beamRank === 3) {
                this.tintRank(3, t, this._tmpColor);
                this._stamp.color = this._tmpColor;
            }
        }

        for (let i = this._particles.length - 1; i >= 0; i--) {
            const p = this._particles[i];
            p.t += dt;
            if (p.t >= p.life) {
                this._particles.splice(i, 1);
                if (p.node.isValid) this._particlePool.put(p.node);
                continue;
            }
            const drag = Math.exp(-2.2 * dt);
            p.vx *= drag;
            p.vy = p.vy * drag - 380 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.node.setPosition(p.x, p.y, 0);
            p.node.angle += p.spin * dt;
            const f = 1 - p.t / p.life;
            const sz = p.size * (0.3 + f * 0.7);
            p.node.setScale(sz, sz, 1);
            this._tmpColor.set(p.color.r, p.color.g, p.color.b, Math.round(Math.min(1, f * 1.6) * 255));
            p.sprite.color = this._tmpColor;
        }

        // Auto showcase: xen kẽ ×1 và ×10
        if (this.bool('autoPull') && this._allRevealedAt >= 0 && t - this._allRevealedAt > 2.6) {
            this._autoTimer -= dt;
            if (this._autoTimer <= 0) {
                this._autoCount++;
                this.pull(this._autoCount % 3 === 2 ? 10 : 1);
                this._autoTimer = 0;
            }
        }
    }

    private setGlow(c: GachaCard, alpha: number, tease: number) {
        // Lúc rung: glow từ trắng chuyển dần sang màu độ hiếm
        this.tintRank(c.rank, this._time, this._tmpColor);
        const w = 1 - tease;
        this._tmpColor.set(
            Math.round(this._tmpColor.r + (255 - this._tmpColor.r) * w),
            Math.round(this._tmpColor.g + (255 - this._tmpColor.g) * w),
            Math.round(this._tmpColor.b + (255 - this._tmpColor.b) * w),
            Math.round(Math.min(1, alpha) * 255)
        );
        c.glow.color = this._tmpColor;
    }

    /** Màu theo độ hiếm; UR xoay cầu vồng theo thời gian (không cấp phát). */
    private tintRank(rank: number, t: number, out: Color) {
        if (rank < 3) {
            out.set(RARITY_COLORS[rank]);
            return;
        }
        const h = (t * 0.4) % 1;
        const i = Math.floor(h * 6);
        const f = h * 6 - i;
        const q = 1 - f;
        let r = 1;
        let g = 1;
        let b = 1;
        switch (i % 6) {
            case 0: r = 1; g = f; b = 0; break;
            case 1: r = q; g = 1; b = 0; break;
            case 2: r = 0; g = 1; b = f; break;
            case 3: r = 0; g = q; b = 1; break;
            case 4: r = f; g = 0; b = 1; break;
            default: r = 1; g = 0; b = q; break;
        }
        out.set(Math.round(120 + r * 135), Math.round(120 + g * 135), Math.round(120 + b * 135), 255);
    }

    private refreshStats() {
        const [r, sr, ssr, ur] = this._counts;
        this._statsLabel.string = `pulls ${this._pulls}   ·   R ${r}   ·   SR ${sr}   ·   SSR ${ssr}   ·   UR ${ur}   ·   pity ${this._pity}/30   ·   rates R 60% · SR 28% · SSR 10% · UR 2%`;
    }

    protected onExit(): void {
        this._cards.length = 0;
        this._particles.length = 0;
        const ssrSheen = this._ssrSheen;
        const urSheen = this._urSheen;
        setTimeout(() => {
            ssrSheen?.destroy();
            urSheen?.destroy();
        }, 0);
        this._atlas?.destroy();
        this._atlas = null;
    }
}

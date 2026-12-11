import { Color, Graphics, Label, Node, NodePool, Sprite, Tween, tween, UITransform, Vec3 } from 'cc';
import { stopTrackedProxyTween, tweenNumber, tweenPunchScale, tweenQuadraticBezier, uiSquashStretch } from '../core/AnimationUtils';
import { playCoin, playFlip, playImpact, playPop, playWhoosh } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { AtlasEntry, CanvasAtlas, cssColor, roundRectPath } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { drawPanel, ensureOpacity, hexColor, makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

const PANEL_W = 300;
const PANEL_H = 290;
const COLS = [-315, 0, 315];
const ROWS = [150, -152];
const BAR_W = 240;
const BAR_H = 24;
const COIN_TEX_R = 24; // bán kính coin trong atlas (đơn vị logic)

const DIALOGUE = [
    'Hit-stop freezes time for 45ms, then the world snaps back. Feel that?',
    'Every tween here is cancel-safe: WeakMap proxies, isValid guards, clean onExit.',
    'Coins fly on a Bezier arc, pooled with NodePool. Zero garbage per frame!',
];

interface ButtonSpec {
    id: string;
    text: string;
    w: number;
    h: number;
    accent: string;
}

const BUTTONS: ButtonSpec[] = [
    { id: 'damage', text: '-25% HP', w: 120, h: 40, accent: '#ff4d5e' },
    { id: 'heal', text: 'Heal', w: 120, h: 40, accent: '#4be39a' },
    { id: 'add', text: '+500', w: 140, h: 40, accent: '#ffd65c' },
    { id: 'stagger', text: 'Replay Stagger', w: 160, h: 36, accent: '#2ee6ff' },
    { id: 'next', text: 'Next / Skip', w: 150, h: 36, accent: '#9b7bff' },
    { id: 'collect', text: 'Collect Coins', w: 160, h: 36, accent: '#ffd65c' },
];

export const UI_MICRO_META: DemoMeta = {
    id: 'ui-microinteractions',
    title: 'UI Micro-interactions Kit',
    category: 'ui-tween',
    description:
        'Bộ UI Juice tương tác trực tiếp trên canvas: thanh máu trễ (white-bar), lật thẻ 2.5D, nhảy số, lưới stagger, typewriter ngắt nhịp dấu câu và coin bay cung Bezier dùng NodePool. Toàn bộ shape động dùng chung 1 atlas runtime → Auto-Batching ≈ 4 draw call.',
    tags: ['Tween', 'UIOpacity', 'Stagger', 'Typewriter', 'NodePool', 'Bezier', 'Auto-Batching'],
    sourcePath: 'assets/scripts/demos/UIMicroInteractionsDemo.ts',
    skillRef: '.agents/skills/cocos-373-tween-and-juice/references/ui-microinteractions.md',
    params: [
        { type: 'action', key: 'hp-damage', label: '-25% HP', style: 'danger', group: 'HP Bar' },
        { type: 'action', key: 'hp-heal', label: 'Heal', group: 'HP Bar' },
        { type: 'action', key: 'flip', label: 'Flip Card', group: 'Card & Numbers' },
        { type: 'action', key: 'add-500', label: '+500', group: 'Card & Numbers' },
        { type: 'action', key: 'stagger', label: 'Replay Stagger', style: 'primary', group: 'Stagger Grid' },
        { type: 'slider', key: 'staggerDelay', label: 'Stagger Delay', min: 0.01, max: 0.15, step: 0.005, value: 0.045, unit: 's', group: 'Stagger Grid' },
        { type: 'action', key: 'type', label: 'Typewriter Next', group: 'Typewriter' },
        { type: 'slider', key: 'typeSpeed', label: 'Chars / sec', min: 8, max: 90, step: 1, value: 36, group: 'Typewriter' },
        { type: 'action', key: 'collect', label: 'Collect Coins', style: 'primary', group: 'Coin Collector' },
        { type: 'slider', key: 'coinCount', label: 'Coin Count', min: 3, max: 30, step: 1, value: 12, group: 'Coin Collector' },
    ],
};

const _pressScale = new Vec3(0.92, 0.92, 1);
const _oneScale = new Vec3(1, 1, 1);

/**
 * Demo #5 — UI Juice Kit. Mọi tween proxy đi qua WeakMap (AnimationUtils) và được Base dọn khi exit.
 *
 * Thứ tự render (tối ưu Auto-Batching 3.7.3):
 *   bgLayer     — 1 Graphics tĩnh (6 panel + khung hội thoại)            → 1 DC
 *   visualLayer — toàn bộ Sprite dùng chung 1 atlas canvas (bar, tile,
 *                 thẻ, rương, coin, nút)                                  → 1 DC
 *   labelLayer  — mọi Label ở CacheMode.CHAR (chung char atlas)           → 1 DC
 */
export class UIMicroInteractionsDemo extends BaseAnimationDemo {
    public readonly meta = UI_MICRO_META;

    private _atlas: CanvasAtlas | null = null;
    private _visual!: Node;
    private _labels!: Node;

    // HP
    private _hp = 100;
    private _hpGroup!: Node;
    private _hpFront!: Node;
    private _hpWhite!: Node;
    private _hpLabelHolder!: Node;
    private _hpLabel!: Label;
    private _hpShake = { t: 0 };

    // Card flip
    private _card!: Node;
    private _cardSprite!: Sprite;
    private _cardShadow!: Node;
    private _faceUp = false;
    private _flipping = false;

    // Rolling number
    private _coins = 0;
    private _coinLabel!: Label;
    private _coinIcon!: Node;
    private _plusLabel!: Label;

    // Stagger
    private _tiles: Node[] = [];

    // Typewriter
    private _typeLabel!: Label;
    private _typeArrow!: Node;
    private _lineIndex = 0;
    private _prefixes: string[] = [];
    private _pauses: number[] = [];
    private _shown = 0;
    private _typeAcc = 0;
    private _typePause = 0;
    private _arrowTime = 0;

    // Coins
    private _coinPool!: NodePool;
    private _chest!: Node;
    private _flyingCoins = 0;

    private _tmpVec = new Vec3();

    protected onEnter(_ctx: DemoContext): void {
        const root = this.root;
        this._coinPool = this.createPool();
        this._atlas = new CanvasAtlas(buildAtlasEntries());

        const bgLayer = makeGfx('bgLayer', root);
        this._visual = makeNode('visualLayer', root);
        this._labels = makeNode('labelLayer', root);

        const titles = ['DELAYED WHITE-BAR HP', 'CARD FLIP 2.5D', 'ROLLING NUMBER', 'STAGGERED CASCADE', 'TYPEWRITER', 'COIN COLLECTOR ARC'];
        for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 3; c++) {
                const x = COLS[c];
                const y = ROWS[r];
                drawPanel(bgLayer, x - PANEL_W / 2, y - PANEL_H / 2, PANEL_W, PANEL_H, 16);
                this.label(titles[r * 3 + c], 13, PALETTE.textDim, x, y + PANEL_H / 2 - 20, true);
            }
        }
        // Khung hội thoại typewriter là nền tĩnh → vẽ chung vào bgLayer
        bgLayer.fillColor = hexColor('#0a0f1e', 240);
        bgLayer.strokeColor = PALETTE.violet;
        bgLayer.lineWidth = 2;
        bgLayer.roundRect(COLS[1] - 130, ROWS[1] - 80, 260, 170, 12);
        bgLayer.fill();
        bgLayer.stroke();

        this.buildHp(COLS[0], ROWS[0]);
        this.buildCard(COLS[1], ROWS[0]);
        this.buildCounter(COLS[2], ROWS[0]);
        this.buildStagger(COLS[0], ROWS[1]);
        this.buildTypewriter(COLS[1], ROWS[1]);
        this.buildChest(COLS[2], ROWS[1]);

        this.playStagger(false);
        this.startLine(0);
    }

    // ------------------------------------------------------------------ Builders

    private sprite(name: string, frame: string, parent: Node, x: number, y: number, w: number, h: number, color?: Color): Sprite {
        const n = makeNode(name, parent, x, y);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.trim = false;
        sp.spriteFrame = this._atlas ? this._atlas.get(frame) : null;
        n.getComponent(UITransform)!.setContentSize(w, h);
        if (color) sp.color = color;
        return sp;
    }

    /** Label CHAR (dùng chung char atlas) đặt trong labelLayer. */
    private label(text: string, size: number, color: Color, x: number, y: number, bold = false, parent: Node = this._labels): Label {
        return makeLabel(parent, text, size, color, x, y, { bold, dynamic: true });
    }

    /** Nút = 1 Sprite (nền + viền + chữ nướng sẵn vào atlas) → batch chung với visualLayer. */
    private button(id: string, x: number, y: number, onClick: () => void): Node {
        const spec = BUTTONS.find((b) => b.id === id)!;
        const btn = this.sprite('Btn_' + spec.text, 'btn:' + id, this._visual, x, y, spec.w + 4, spec.h + 4).node;
        this.listen(btn, Node.EventType.TOUCH_START, (ev) => {
            ev.propagationStopped = true;
            Tween.stopAllByTarget(btn);
            tween(btn).to(0.07, { scale: _pressScale }, { easing: 'quadOut' }).start();
        });
        this.listen(btn, Node.EventType.TOUCH_END, (ev) => {
            ev.propagationStopped = true;
            Tween.stopAllByTarget(btn);
            tween(btn).to(0.24, { scale: _oneScale }, { easing: 'backOut' }).start();
            onClick();
        });
        this.listen(btn, Node.EventType.TOUCH_CANCEL, (ev) => {
            ev.propagationStopped = true;
            Tween.stopAllByTarget(btn);
            tween(btn).to(0.2, { scale: _oneScale }, { easing: 'backOut' }).start();
        });
        return btn;
    }

    // ------------------------------------------------------------------ HP bar

    private buildHp(cx: number, cy: number) {
        this._hpGroup = makeNode('HpGroup', this._visual, cx, cy + 30);
        this.sprite('HpFrame', 'barFrame', this._hpGroup, 0, 0, BAR_W + 12, BAR_H + 12);
        this._hpWhite = this.makeBar('HpWhite', hexColor('#fff4e0'));
        this._hpFront = this.makeBar('HpFront', hexColor('#ff4d5e'));
        // Label nằm ở labelLayer nhưng bám theo HpGroup mỗi frame (shake/squash) → không vỡ batch.
        this._hpLabelHolder = makeNode('HpLabelHolder', this._labels, cx, cy + 30);
        this._hpLabel = this.label('100 / 100', 15, PALETTE.text, 0, 0, true, this._hpLabelHolder);
        this.button('damage', cx - 70, cy - 60, () => this.damage());
        this.button('heal', cx + 70, cy - 60, () => this.heal());
    }

    private makeBar(name: string, color: Color): Node {
        // Neo mép trái → scaleX = tỉ lệ máu
        const sp = this.sprite(name, 'bar', this._hpGroup, -BAR_W / 2, 0, BAR_W, BAR_H, color);
        sp.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        return sp.node;
    }

    private damage() {
        if (this._hp <= 0) {
            uiSquashStretch(this._hpGroup, 1.06, 0.92, 0.2);
            return;
        }
        const prev = this._hp;
        this._hp = Math.max(0, this._hp - 25);
        const ratio = this._hp / 100;
        // Lớp đỏ tụt ngay, lớp trắng trễ 0.35s rồi trượt theo
        Tween.stopAllByTarget(this._hpFront);
        this._hpFront.setScale(ratio, 1, 1);
        Tween.stopAllByTarget(this._hpWhite);
        tween(this._hpWhite)
            .delay(0.35)
            .to(0.45, { scale: new Vec3(ratio, 1, 1) }, { easing: 'quadOut' })
            .start();
        this.trackProxyOwner(this._hpLabel);
        tweenNumber(this._hpLabel, prev, this._hp, 0.3, (v) => `${v} / 100`);
        this.shakeHp();
        this.ctx.fx.addTrauma(0.22);
        playImpact();
    }

    private heal() {
        const prev = this._hp;
        this._hp = Math.min(100, this._hp + 50);
        const ratio = this._hp / 100;
        // Lớp trắng (preview) nhảy trước, lớp đỏ hồi lên sau
        Tween.stopAllByTarget(this._hpWhite);
        this._hpWhite.setScale(ratio, 1, 1);
        Tween.stopAllByTarget(this._hpFront);
        tween(this._hpFront)
            .delay(0.2)
            .to(0.5, { scale: new Vec3(ratio, 1, 1) }, { easing: 'cubicOut' })
            .start();
        this.trackProxyOwner(this._hpLabel);
        tweenNumber(this._hpLabel, prev, this._hp, 0.5, (v) => `${v} / 100`);
        uiSquashStretch(this._hpGroup, 1.05, 0.94, 0.26);
        playPop();
    }

    private shakeHp() {
        const g = this._hpGroup;
        const bx = COLS[0];
        const by = ROWS[0] + 30;
        this._hpShake.t = 0;
        this.proxyTween(g, this._hpShake, (tw) =>
            tw.to(0.32, { t: 1 }, {
                onUpdate: () => {
                    if (!g.isValid) return;
                    const t = this._hpShake.t;
                    this._tmpVec.set(bx + Math.sin(t * 46) * (1 - t) * 9, by, 0);
                    g.setPosition(this._tmpVec);
                },
            })
        ).then(() => {
            if (g.isValid) g.setPosition(bx, by, 0);
        });
    }

    // ------------------------------------------------------------------ Card flip 2.5D

    private buildCard(cx: number, cy: number) {
        this._cardShadow = this.sprite('CardShadow', 'shadow', this._visual, cx, cy - 95, 124, 24).node;
        this._cardSprite = this.sprite('FlipCard', 'cardBack', this._visual, cx, cy - 8, 130, 176);
        this._card = this._cardSprite.node;
        this.listen(this._card, Node.EventType.TOUCH_END, (ev) => {
            ev.propagationStopped = true;
            this.flipCard();
        });
        this.label('click the card', 12, PALETTE.textDim, cx, cy - 118);
    }

    private flipCard() {
        if (this._flipping) return;
        this._flipping = true;
        const card = this._card;
        const baseY = ROWS[0] - 8;
        stopTrackedProxyTween(card);
        card.setScale(1, 1, 1);
        Tween.stopAllByTarget(card);
        Tween.stopAllByTarget(this._cardShadow);
        playFlip();
        tween(this._cardShadow)
            .to(0.16, { scale: new Vec3(0.6, 0.6, 1) }, { easing: 'quadIn' })
            .to(0.3, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .start();
        tween(card)
            .to(0.16, { scale: new Vec3(0, 1.08, 1), position: new Vec3(COLS[1], baseY + 18, 0) }, { easing: 'quadIn' })
            .call(() => {
                if (!card.isValid || !this._atlas) return;
                this._faceUp = !this._faceUp;
                this._cardSprite.spriteFrame = this._atlas.get(this._faceUp ? 'cardFront' : 'cardBack');
            })
            .to(0.3, { scale: new Vec3(1, 1, 1), position: new Vec3(COLS[1], baseY, 0) }, { easing: 'backOut' })
            .call(() => {
                this._flipping = false;
                if (this._faceUp && card.isValid) this.punch(card, 0.12, 0.3, 5);
            })
            .start();
    }

    // ------------------------------------------------------------------ Rolling number

    private buildCounter(cx: number, cy: number) {
        this._coinIcon = this.coinSprite('CoinIcon', this._visual, 20);
        this._coinIcon.setPosition(cx - 90, cy + 30, 0);
        this._coinLabel = this.label('0', 40, PALETTE.yellow, cx + 20, cy + 30, true);
        this._plusLabel = this.label('+500', 22, PALETTE.green, cx + 20, cy + 70, true);
        ensureOpacity(this._plusLabel.node).opacity = 0;
        this.button('add', cx, cy - 60, () => this.addCoins(500, true));
    }

    private coinSprite(name: string, parent: Node, radius: number): Node {
        const size = ((COIN_TEX_R * 2 + 2) * radius) / COIN_TEX_R;
        return this.sprite(name, 'coin', parent, 0, 0, size, size).node;
    }

    private addCoins(amount: number, showPlus: boolean) {
        const prev = this._coins;
        this._coins += amount;
        this.trackProxyOwner(this._coinLabel);
        tweenNumber(this._coinLabel, prev, this._coins, showPlus ? 0.7 : 0.2);
        this.punch(this._coinLabel.node, 0.25, 0.3, 5);
        if (showPlus) {
            playCoin();
            const n = this._plusLabel.node;
            const op = ensureOpacity(n);
            Tween.stopAllByTarget(n);
            Tween.stopAllByTarget(op);
            n.setPosition(COLS[2] + 20, ROWS[0] + 60, 0);
            op.opacity = 255;
            tween(n).to(0.6, { position: new Vec3(COLS[2] + 20, ROWS[0] + 100, 0) }, { easing: 'cubicOut' }).start();
            tween(op).delay(0.3).to(0.3, { opacity: 0 }).start();
        }
    }

    // ------------------------------------------------------------------ Stagger grid

    private buildStagger(cx: number, cy: number) {
        const colors = [PALETTE.cyan, PALETTE.pink, PALETTE.yellow, PALETTE.green, PALETTE.violet, PALETTE.orange];
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 4; c++) {
                const x = cx - 90 + c * 60;
                const y = cy + 60 - r * 60;
                const tile = this.sprite('Tile', 'round', this._visual, x, y, 48, 48, colors[(r * 4 + c) % colors.length]).node;
                ensureOpacity(tile);
                this.listen(tile, Node.EventType.TOUCH_END, (ev) => {
                    ev.propagationStopped = true;
                    uiSquashStretch(tile, 1.25, 0.8, 0.26);
                    playPop();
                });
                this._tiles.push(tile);
            }
        }
        this.button('stagger', cx, cy - 115, () => this.playStagger(true));
    }

    private playStagger(withSound: boolean) {
        if (withSound) playWhoosh();
        const step = this.num('staggerDelay');
        for (let i = 0; i < this._tiles.length; i++) {
            const tile = this._tiles[i];
            const r = Math.floor(i / 4);
            const c = i % 4;
            const x = COLS[0] - 90 + c * 60;
            const y = ROWS[1] + 60 - r * 60;
            const op = ensureOpacity(tile);
            Tween.stopAllByTarget(tile);
            Tween.stopAllByTarget(op);
            tile.setScale(0.2, 0.2, 1);
            tile.setPosition(x, y - 26, 0);
            op.opacity = 0;
            const d = (r + c) * step; // cascade theo đường chéo
            tween(tile)
                .delay(d)
                .to(0.42, { scale: new Vec3(1, 1, 1), position: new Vec3(x, y, 0) }, { easing: 'backOut' })
                .start();
            tween(op).delay(d).to(0.25, { opacity: 255 }).start();
        }
    }

    // ------------------------------------------------------------------ Typewriter

    private buildTypewriter(cx: number, cy: number) {
        // Vùng chạm vô hình (khung vẽ ở bgLayer)
        const hit = makeNode('DialogHit', this._visual, cx, cy + 5);
        hit.addComponent(UITransform).setContentSize(260, 170);
        this.listen(hit, Node.EventType.TOUCH_END, (ev) => {
            ev.propagationStopped = true;
            this.advanceTypewriter();
        });
        this.label('NAVI', 13, PALETTE.violet, cx - 100, cy + 104, true);
        this._typeLabel = makeLabel(this._labels, '', 16, PALETTE.text, cx - 116, cy + 76, { align: 'left', width: 232, dynamic: true, lineHeight: 22 });
        this._typeArrow = this.sprite('Arrow', 'arrow', this._visual, cx + 112, cy - 66, 16, 12).node;
        this.button('next', cx, cy - 115, () => this.advanceTypewriter());
    }

    private startLine(index: number) {
        this._lineIndex = index % DIALOGUE.length;
        const text = DIALOGUE[this._lineIndex];
        // Precompute prefix + pause khi bắt đầu dòng → update(dt) không tạo chuỗi mới
        this._prefixes.length = 0;
        this._pauses.length = 0;
        for (let i = 0; i <= text.length; i++) {
            this._prefixes.push(text.substring(0, i));
            const ch = i > 0 ? text.charAt(i - 1) : '';
            this._pauses.push(ch === ',' || ch === ':' ? 0.12 : ch === '.' || ch === '!' || ch === '?' ? 0.3 : 0);
        }
        this._shown = 0;
        this._typeAcc = 0;
        this._typePause = 0;
        this._typeLabel.string = '';
        this._typeArrow.active = false;
    }

    private advanceTypewriter() {
        if (this._shown < this._prefixes.length - 1) {
            this._shown = this._prefixes.length - 1;
            this._typeLabel.string = this._prefixes[this._shown];
        } else {
            this.startLine(this._lineIndex + 1);
            playPop();
        }
    }

    // ------------------------------------------------------------------ Coin collector

    private buildChest(cx: number, cy: number) {
        // Tâm ảnh rương ứng với y = +2 của bản vẽ gốc
        this._chest = this.sprite('Chest', 'chest', this._visual, cx, cy + 12, 126, 90).node;
        this.listen(this._chest, Node.EventType.TOUCH_END, (ev) => {
            ev.propagationStopped = true;
            this.collectCoins();
        });
        this.label('click the chest', 12, PALETTE.textDim, cx, cy - 50);
        this.button('collect', cx, cy - 115, () => this.collectCoins());
    }

    private collectCoins() {
        uiSquashStretch(this._chest, 1.18, 0.84, 0.28);
        playWhoosh();
        const count = Math.round(this.num('coinCount'));
        const sx = COLS[2];
        const sy = ROWS[1] + 20;
        const target = this._coinIcon.position;
        for (let i = 0; i < count; i++) {
            this.delay(i * 0.035, () => this.launchCoin(sx, sy, target.x, target.y));
        }
    }

    private launchCoin(sx: number, sy: number, tx: number, ty: number) {
        let coin = this._coinPool.get();
        if (!coin) coin = this.coinSprite('Coin', this._visual, 11);
        // Coin bay nằm cuối visualLayer → vẫn liền khối Sprite cùng atlas (1 batch).
        coin.setParent(this._visual);
        coin.setPosition(sx, sy, 0);
        coin.setScale(0.4, 0.4, 1);
        this._flyingCoins++;

        // Pha 1: bung ra ngẫu nhiên. Pha 2: cung Bezier về icon HUD.
        const a = Math.random() * Math.PI * 2;
        const burst = 40 + Math.random() * 50;
        const bx = sx + Math.cos(a) * burst;
        const by = sy + Math.sin(a) * burst + 30;
        const c = coin;
        tween(c)
            .to(0.22, { position: new Vec3(bx, by, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' })
            .call(() => {
                if (!this.alive || !c.isValid) return;
                const p0 = new Vec3(bx, by, 0);
                const p1 = new Vec3((bx + tx) * 0.5 + (Math.random() - 0.5) * 160, Math.max(by, ty) + 120 + Math.random() * 60, 0);
                const p2 = new Vec3(tx, ty, 0);
                this.trackProxyOwner(c);
                tweenQuadraticBezier(c, 0.55 + Math.random() * 0.2, p0, p1, p2, 'quadIn').then(() => {
                    if (!this.alive || !c.isValid) return;
                    c.removeFromParent();
                    this._coinPool.put(c);
                    this._flyingCoins--;
                    this.addCoins(10, false);
                    this.punch(this._coinIcon, 0.3, 0.18, 4);
                    playCoin();
                });
            })
            .start();
    }

    /** Punch scale an toàn khi gọi dồn dập: reset về 1 trước để origin không bị trôi. */
    private punch(node: Node, amount: number, duration: number, vibrato: number) {
        if (!node.isValid) return;
        node.setScale(1, 1, 1);
        this.trackProxyOwner(node);
        tweenPunchScale(node, new Vec3(amount, amount, 0), duration, vibrato);
    }

    // ------------------------------------------------------------------ Params / actions / update

    protected onParamChanged(key: string, _v: DemoParamValue): void {
        if (key === 'staggerDelay') this.playStagger(false);
    }

    protected onAction(id: string): void {
        switch (id) {
            case 'hp-damage':
                this.damage();
                break;
            case 'hp-heal':
                this.heal();
                break;
            case 'flip':
                this.flipCard();
                break;
            case 'add-500':
                this.addCoins(500, true);
                break;
            case 'stagger':
                this.playStagger(true);
                break;
            case 'type':
                this.advanceTypewriter();
                break;
            case 'collect':
                this.collectCoins();
                break;
        }
    }

    protected onReplay(): void {
        this._hp = 100;
        Tween.stopAllByTarget(this._hpFront);
        Tween.stopAllByTarget(this._hpWhite);
        this._hpFront.setScale(1, 1, 1);
        this._hpWhite.setScale(1, 1, 1);
        this._hpLabel.string = '100 / 100';
        this.playStagger(false);
        this.startLine(0);
        if (this._faceUp) this.flipCard();
    }

    public getCodeSnippet(): string {
        return [
            `// UI Micro-interactions — Cocos Creator 3.7.3 (${this.meta.sourcePath})`,
            `import { tween, Tween, Vec3 } from 'cc';`,
            '',
            '// Staggered cascade theo đường chéo',
            `const STAGGER_DELAY = ${fmtValue(this.num('staggerDelay'))}; // s`,
            'tiles.forEach((tile, i) => {',
            '    const r = Math.floor(i / 4), c = i % 4;',
            '    Tween.stopAllByTarget(tile);',
            '    tile.setScale(0.2, 0.2, 1);',
            '    tween(tile).delay((r + c) * STAGGER_DELAY)',
            "        .to(0.42, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();",
            '});',
            '',
            '// Typewriter chạy theo dt (tôn trọng Slow-Mo), prefix tính sẵn → 0 GC mỗi frame',
            `const CHARS_PER_SEC = ${fmtValue(this.num('typeSpeed'))};`,
            '',
            '// Coin collector: NodePool + Bezier bậc 2 (AnimationUtils.tweenQuadraticBezier)',
            `const COIN_COUNT = ${fmtValue(this.num('coinCount'))};`,
            '',
            '// Delayed white-bar HP',
            'Tween.stopAllByTarget(hpFront); hpFront.setScale(ratio, 1, 1);',
            "tween(hpWhite).delay(0.35).to(0.45, { scale: new Vec3(ratio, 1, 1) }, { easing: 'quadOut' }).start();",
        ].join('\n');
    }

    protected onUpdate(dt: number): void {
        // Label HP bám theo HpGroup (shake + squash) — copy, không cấp phát
        this._hpLabelHolder.setPosition(this._hpGroup.position);
        this._hpLabelHolder.setScale(this._hpGroup.scale);

        // Typewriter theo dt (tôn trọng Slow-Mo)
        const last = this._prefixes.length - 1;
        if (this._shown < last) {
            if (this._typePause > 0) {
                this._typePause -= dt;
            } else {
                this._typeAcc += dt * this.num('typeSpeed');
                while (this._typeAcc >= 1 && this._shown < last) {
                    this._typeAcc -= 1;
                    this._shown++;
                    const p = this._pauses[this._shown];
                    if (p > 0) {
                        this._typePause = p;
                        this._typeAcc = 0;
                        break;
                    }
                }
                this._typeLabel.string = this._prefixes[this._shown];
            }
            this._typeArrow.active = false;
        } else {
            this._arrowTime += dt;
            this._typeArrow.active = true;
            this._tmpVec.set(COLS[1] + 112, ROWS[1] - 66 + Math.abs(Math.sin(this._arrowTime * 6)) * 5, 0);
            this._typeArrow.setPosition(this._tmpVec);
        }
    }

    protected onExit(): void {
        this._tiles.length = 0;
        this._prefixes.length = 0;
        this._pauses.length = 0;
        this._atlas?.destroy();
        this._atlas = null;
    }
}

// ---------------------------------------------------------------------- Atlas art (canvas 2D, y hướng xuống)

function buildAtlasEntries(): AtlasEntry[] {
    const entries: AtlasEntry[] = [
        {
            name: 'round',
            w: 48,
            h: 48,
            draw: (c, w, h) => {
                c.fillStyle = '#ffffff';
                roundRectPath(c, 0, 0, w, h, 10);
                c.fill();
            },
        },
        {
            name: 'bar',
            w: BAR_W,
            h: BAR_H,
            draw: (c, w, h) => {
                c.fillStyle = '#ffffff';
                roundRectPath(c, 0, 0, w, h, 6);
                c.fill();
            },
        },
        {
            name: 'barFrame',
            w: BAR_W + 12,
            h: BAR_H + 12,
            draw: (c) => {
                roundRectPath(c, 2, 2, BAR_W + 8, BAR_H + 8, 8);
                c.fillStyle = '#0a0f1e';
                c.fill();
                c.lineWidth = 2;
                c.strokeStyle = '#4a5878';
                c.stroke();
            },
        },
        {
            name: 'shadow',
            w: 124,
            h: 24,
            draw: (c) => {
                c.fillStyle = 'rgba(0,0,0,0.35)';
                c.beginPath();
                c.ellipse(62, 12, 60, 10, 0, 0, Math.PI * 2);
                c.fill();
            },
        },
        {
            name: 'cardBack',
            w: 130,
            h: 176,
            draw: (c) => {
                roundRectPath(c, 3, 3, 124, 170, 12);
                c.fillStyle = '#1d2b52';
                c.fill();
                c.save();
                c.clip();
                c.strokeStyle = cssColor('#2ee6ff', 70 / 255);
                c.lineWidth = 2;
                c.beginPath();
                for (let i = -56; i <= 16; i += 12) {
                    // bản gốc: (i,-78) → (i+40,78) quanh tâm, y lật
                    c.moveTo(65 + i, 88 + 78);
                    c.lineTo(65 + i + 40, 88 - 78);
                }
                c.stroke();
                c.restore();
                roundRectPath(c, 3, 3, 124, 170, 12);
                c.lineWidth = 3;
                c.strokeStyle = '#2ee6ff';
                c.stroke();
                text(c, '?', 65, 88, 46, '#2ee6ff');
            },
        },
        {
            name: 'cardFront',
            w: 130,
            h: 176,
            draw: (c) => {
                roundRectPath(c, 3, 3, 124, 170, 12);
                c.fillStyle = '#3a1f5e';
                c.fill();
                c.lineWidth = 3;
                c.strokeStyle = '#ffd65c';
                c.stroke();
                c.fillStyle = cssColor('#ffd65c', 60 / 255);
                c.beginPath();
                c.arc(65, 88 - 12, 42, 0, Math.PI * 2);
                c.fill();
                text(c, '★', 65, 88 - 14, 54, '#ffd65c');
                text(c, 'LEGENDARY', 65, 88 + 56, 14, '#e8f0ff');
            },
        },
        {
            name: 'coin',
            w: COIN_TEX_R * 2 + 2,
            h: COIN_TEX_R * 2 + 2,
            draw: (c) => {
                const o = COIN_TEX_R + 1;
                const r = COIN_TEX_R;
                c.fillStyle = '#ffb23c';
                c.beginPath();
                c.arc(o, o, r, 0, Math.PI * 2);
                c.fill();
                c.fillStyle = '#ffd65c';
                c.beginPath();
                c.arc(o, o, r * 0.78, 0, Math.PI * 2);
                c.fill();
                c.strokeStyle = '#b86a00';
                c.lineWidth = Math.max(1.5, r * 0.12);
                c.beginPath();
                c.arc(o, o, r * 0.5, 0, Math.PI * 2);
                c.stroke();
            },
        },
        {
            name: 'chest',
            w: 126,
            h: 90,
            draw: (c) => {
                // Bản gốc quanh gốc (0,0), y hướng lên; tâm ảnh = (0, 2) → canvas (63, 45)
                const X = (x: number) => 63 + x;
                const Y = (y: number) => 45 - (y - 2);
                c.lineWidth = 3;
                c.strokeStyle = '#ffd65c';
                roundRectPath(c, X(-56), Y(20), 112, 60, 8);
                c.fillStyle = '#7a4a1e';
                c.fill();
                c.stroke();
                roundRectPath(c, X(-60), Y(44), 120, 30, 12);
                c.fillStyle = '#9a5e26';
                c.fill();
                c.stroke();
                roundRectPath(c, X(-10), Y(20), 20, 28, 4);
                c.fillStyle = '#ffd65c';
                c.fill();
            },
        },
        {
            name: 'arrow',
            w: 16,
            h: 12,
            draw: (c) => {
                c.fillStyle = '#9b7bff';
                c.beginPath();
                c.moveTo(1, 2);
                c.lineTo(15, 2);
                c.lineTo(8, 11);
                c.closePath();
                c.fill();
            },
        },
    ];
    for (const b of BUTTONS) {
        entries.push({
            name: 'btn:' + b.id,
            w: b.w + 4,
            h: b.h + 4,
            draw: (c) => {
                roundRectPath(c, 2, 2, b.w, b.h, Math.min(12, b.h / 2));
                c.fillStyle = cssColor('#18223d', 245 / 255);
                c.fill();
                c.lineWidth = 2;
                c.strokeStyle = b.accent;
                c.stroke();
                text(c, b.text, 2 + b.w / 2, 2 + b.h / 2, Math.min(16, Math.round(b.h * 0.4)), '#e8f0ff');
            },
        });
    }
    return entries;
}

function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string): void {
    c.fillStyle = color;
    c.font = `bold ${size}px Arial, Helvetica, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(s, x, y + size * 0.04);
}

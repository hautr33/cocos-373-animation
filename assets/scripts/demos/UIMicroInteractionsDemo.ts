import { Color, Graphics, Label, Node, NodePool, Tween, tween, UITransform, Vec3 } from 'cc';
import { stopTrackedProxyTween, tweenNumber, tweenPunchScale, tweenQuadraticBezier, uiSquashStretch } from '../core/AnimationUtils';
import { BaseAnimationDemo } from '../hub/BaseAnimationDemo';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { drawPanel, ensureOpacity, hexColor, makeButton, makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

const PANEL_W = 300;
const PANEL_H = 290;
const COLS = [-315, 0, 315];
const ROWS = [150, -152];
const BAR_W = 240;
const BAR_H = 24;

const DIALOGUE = [
    'Hit-stop freezes time for 45ms, then the world snaps back. Feel that?',
    'Every tween here is cancel-safe: WeakMap proxies, isValid guards, clean onExit.',
    'Coins fly on a Bezier arc, pooled with NodePool. Zero garbage per frame!',
];

export const UI_MICRO_META: DemoMeta = {
    id: 'ui-microinteractions',
    title: 'UI Micro-interactions Kit',
    category: 'ui-tween',
    description:
        'Bộ UI Juice tương tác trực tiếp trên canvas: thanh máu trễ (white-bar), lật thẻ 2.5D, nhảy số, lưới stagger, typewriter ngắt nhịp dấu câu và coin bay cung Bezier dùng NodePool.',
    tags: ['Tween', 'UIOpacity', 'Stagger', 'Typewriter', 'NodePool', 'Bezier'],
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

/**
 * Demo #5 — UI Juice Kit. Mọi tween proxy đi qua WeakMap (AnimationUtils) và được Base dọn khi exit.
 */
export class UIMicroInteractionsDemo extends BaseAnimationDemo {
    public readonly meta = UI_MICRO_META;

    // HP
    private _hp = 100;
    private _hpGroup!: Node;
    private _hpFront!: Node;
    private _hpWhite!: Node;
    private _hpLabel!: Label;
    private _hpShake = { t: 0 };

    // Card flip
    private _card!: Node;
    private _cardFront!: Node;
    private _cardBack!: Node;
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
        const panels = makeGfx('Panels', root);
        const titles = ['DELAYED WHITE-BAR HP', 'CARD FLIP 2.5D', 'ROLLING NUMBER', 'STAGGERED CASCADE', 'TYPEWRITER', 'COIN COLLECTOR ARC'];
        for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 3; c++) {
                const x = COLS[c];
                const y = ROWS[r];
                drawPanel(panels, x - PANEL_W / 2, y - PANEL_H / 2, PANEL_W, PANEL_H, 16);
                makeLabel(root, titles[r * 3 + c], 13, PALETTE.textDim, x, y + PANEL_H / 2 - 20, { bold: true });
            }
        }
        this.buildHp(COLS[0], ROWS[0]);
        this.buildCard(COLS[1], ROWS[0]);
        this.buildCounter(COLS[2], ROWS[0]);
        this.buildStagger(COLS[0], ROWS[1]);
        this.buildTypewriter(COLS[1], ROWS[1]);
        this.buildChest(COLS[2], ROWS[1]);

        this.playStagger();
        this.startLine(0);
    }

    // ------------------------------------------------------------------ HP bar

    private buildHp(cx: number, cy: number) {
        this._hpGroup = makeNode('HpGroup', this.root, cx, cy + 30);
        const bg = makeGfx('HpBg', this._hpGroup);
        bg.fillColor = hexColor('#0a0f1e');
        bg.strokeColor = hexColor('#4a5878');
        bg.lineWidth = 2;
        bg.roundRect(-BAR_W / 2 - 4, -BAR_H / 2 - 4, BAR_W + 8, BAR_H + 8, 8);
        bg.fill();
        bg.stroke();
        this._hpWhite = this.makeBar('HpWhite', hexColor('#fff4e0'));
        this._hpFront = this.makeBar('HpFront', hexColor('#ff4d5e'));
        this._hpLabel = makeLabel(this._hpGroup, '100 / 100', 15, PALETTE.text, 0, 0, { bold: true, dynamic: true });
        makeButton(this.root, '-25% HP', cx - 70, cy - 60, 120, 40, PALETTE.red, () => this.damage(), this.listen);
        makeButton(this.root, 'Heal', cx + 70, cy - 60, 120, 40, PALETTE.green, () => this.heal(), this.listen);
    }

    private makeBar(name: string, color: Color): Node {
        // Vẽ từ x = 0 → BAR_W, node đặt ở mép trái → scaleX = tỉ lệ máu
        const n = makeNode(name, this._hpGroup, -BAR_W / 2, 0);
        const g = n.addComponent(Graphics);
        g.fillColor = color;
        g.roundRect(0, -BAR_H / 2, BAR_W, BAR_H, 6);
        g.fill();
        return n;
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
        this._cardShadow = makeNode('CardShadow', this.root, cx, cy - 95);
        const sg = this._cardShadow.addComponent(Graphics);
        sg.fillColor = new Color(0, 0, 0, 90);
        sg.ellipse(0, 0, 60, 10);
        sg.fill();

        this._card = makeNode('FlipCard', this.root, cx, cy - 8);
        this._card.addComponent(UITransform).setContentSize(124, 170);
        this._cardBack = makeNode('Back', this._card);
        const bg = this._cardBack.addComponent(Graphics);
        bg.fillColor = hexColor('#1d2b52');
        bg.strokeColor = PALETTE.cyan;
        bg.lineWidth = 3;
        bg.roundRect(-62, -85, 124, 170, 12);
        bg.fill();
        bg.stroke();
        bg.strokeColor = hexColor('#2ee6ff', 70);
        bg.lineWidth = 2;
        for (let i = -56; i <= 16; i += 12) {
            bg.moveTo(i, -78);
            bg.lineTo(i + 40, 78);
        }
        bg.stroke();
        makeLabel(this._cardBack, '?', 46, PALETTE.cyan, 0, 0, { bold: true });

        this._cardFront = makeNode('Front', this._card);
        const fg = this._cardFront.addComponent(Graphics);
        fg.fillColor = hexColor('#3a1f5e');
        fg.strokeColor = PALETTE.yellow;
        fg.lineWidth = 3;
        fg.roundRect(-62, -85, 124, 170, 12);
        fg.fill();
        fg.stroke();
        fg.fillColor = hexColor('#ffd65c', 60);
        fg.circle(0, 12, 42);
        fg.fill();
        makeLabel(this._cardFront, '★', 54, PALETTE.yellow, 0, 14, { bold: true });
        makeLabel(this._cardFront, 'LEGENDARY', 14, PALETTE.text, 0, -56, { bold: true });
        this._cardFront.active = false;

        this.listen(this._card, Node.EventType.TOUCH_END, (ev) => {
            ev.propagationStopped = true;
            this.flipCard();
        });
        makeLabel(this.root, 'click the card', 12, PALETTE.textDim, cx, cy - 118);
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
        tween(this._cardShadow)
            .to(0.16, { scale: new Vec3(0.6, 0.6, 1) }, { easing: 'quadIn' })
            .to(0.3, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .start();
        tween(card)
            .to(0.16, { scale: new Vec3(0, 1.08, 1), position: new Vec3(COLS[1], baseY + 18, 0) }, { easing: 'quadIn' })
            .call(() => {
                if (!card.isValid) return;
                this._faceUp = !this._faceUp;
                this._cardFront.active = this._faceUp;
                this._cardBack.active = !this._faceUp;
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
        this._coinIcon = makeNode('CoinIcon', this.root, cx - 90, cy + 30);
        drawCoin(this._coinIcon.addComponent(Graphics), 20);
        this._coinLabel = makeLabel(this.root, '0', 40, PALETTE.yellow, cx + 20, cy + 30, { bold: true, dynamic: true });
        this._plusLabel = makeLabel(this.root, '+500', 22, PALETTE.green, cx + 20, cy + 70, { bold: true });
        ensureOpacity(this._plusLabel.node).opacity = 0;
        makeButton(this.root, '+500', cx, cy - 60, 140, 40, PALETTE.yellow, () => this.addCoins(500, true), this.listen);
    }

    private addCoins(amount: number, showPlus: boolean) {
        const prev = this._coins;
        this._coins += amount;
        this.trackProxyOwner(this._coinLabel);
        tweenNumber(this._coinLabel, prev, this._coins, showPlus ? 0.7 : 0.2);
        this.punch(this._coinLabel.node, 0.25, 0.3, 5);
        if (showPlus) {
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
                const tile = makeNode('Tile', this.root, x, y);
                tile.addComponent(UITransform).setContentSize(50, 50);
                const g = tile.addComponent(Graphics);
                g.fillColor = colors[(r * 4 + c) % colors.length];
                g.roundRect(-24, -24, 48, 48, 10);
                g.fill();
                ensureOpacity(tile);
                this.listen(tile, Node.EventType.TOUCH_END, (ev) => {
                    ev.propagationStopped = true;
                    uiSquashStretch(tile, 1.25, 0.8, 0.26);
                });
                this._tiles.push(tile);
            }
        }
        makeButton(this.root, 'Replay Stagger', cx, cy - 115, 160, 36, PALETTE.cyan, () => this.playStagger(), this.listen);
    }

    private playStagger() {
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
        const box = makeGfx('DialogBox', this.root, cx, cy);
        box.fillColor = hexColor('#0a0f1e', 240);
        box.strokeColor = PALETTE.violet;
        box.lineWidth = 2;
        box.roundRect(-130, -80, 260, 170, 12);
        box.fill();
        box.stroke();
        box.addComponent(UITransform).setContentSize(260, 170);
        this.listen(box.node, Node.EventType.TOUCH_END, (ev) => {
            ev.propagationStopped = true;
            this.advanceTypewriter();
        });
        makeLabel(this.root, 'NAVI', 13, PALETTE.violet, cx - 100, cy + 104, { bold: true });
        this._typeLabel = makeLabel(this.root, '', 16, PALETTE.text, cx - 116, cy + 76, { align: 'left', width: 232, dynamic: true, lineHeight: 22 });
        this._typeArrow = makeNode('Arrow', this.root, cx + 112, cy - 66);
        const ag = this._typeArrow.addComponent(Graphics);
        ag.fillColor = PALETTE.violet;
        ag.moveTo(-7, 4);
        ag.lineTo(7, 4);
        ag.lineTo(0, -5);
        ag.close();
        ag.fill();
        makeButton(this.root, 'Next / Skip', cx, cy - 115, 150, 36, PALETTE.violet, () => this.advanceTypewriter(), this.listen);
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
        }
    }

    // ------------------------------------------------------------------ Coin collector

    private buildChest(cx: number, cy: number) {
        this._chest = makeNode('Chest', this.root, cx, cy + 10);
        this._chest.addComponent(UITransform).setContentSize(120, 90);
        const g = this._chest.addComponent(Graphics);
        g.fillColor = hexColor('#7a4a1e');
        g.strokeColor = PALETTE.yellow;
        g.lineWidth = 3;
        g.roundRect(-56, -40, 112, 60, 8);
        g.fill();
        g.stroke();
        g.fillColor = hexColor('#9a5e26');
        g.roundRect(-60, 14, 120, 30, 12);
        g.fill();
        g.stroke();
        g.fillColor = PALETTE.yellow;
        g.roundRect(-10, -8, 20, 28, 4);
        g.fill();
        this.listen(this._chest, Node.EventType.TOUCH_END, (ev) => {
            ev.propagationStopped = true;
            this.collectCoins();
        });
        makeLabel(this.root, 'click the chest', 12, PALETTE.textDim, cx, cy - 50);
        makeButton(this.root, 'Collect Coins', cx, cy - 115, 160, 36, PALETTE.yellow, () => this.collectCoins(), this.listen);
    }

    private collectCoins() {
        uiSquashStretch(this._chest, 1.18, 0.84, 0.28);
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
        if (!coin) {
            coin = new Node('Coin');
            coin.layer = this.root.layer;
            drawCoin(coin.addComponent(Graphics), 11);
        }
        coin.setParent(this.root);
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
        if (key === 'staggerDelay') this.playStagger();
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
                this.playStagger();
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
        this.playStagger();
        this.startLine(0);
        if (this._faceUp) this.flipCard();
    }

    protected onUpdate(dt: number): void {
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
    }
}

function drawCoin(g: Graphics, r: number) {
    g.fillColor = hexColor('#ffb23c');
    g.circle(0, 0, r);
    g.fill();
    g.fillColor = hexColor('#ffd65c');
    g.circle(0, 0, r * 0.78);
    g.fill();
    g.strokeColor = hexColor('#b86a00');
    g.lineWidth = Math.max(1.5, r * 0.12);
    g.circle(0, 0, r * 0.5);
    g.stroke();
}

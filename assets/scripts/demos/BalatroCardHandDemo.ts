import { Color, EventMouse, EventTouch, Graphics, Label, math, Node, NodePool, Sprite, Tween, tween, UIOpacity, UITransform, Vec3 } from 'cc';
import { damp, SecondOrderDynamics1D, stopTrackedProxyTween, tweenPunchScale, tweenQuadraticBezier, uiSquashStretch } from '../core/AnimationUtils';
import { playCoin, playFlip, playImpact, playPop } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { CanvasAtlas, cssColor, roundRectPath } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { ensureOpacity, makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

export const BALATRO_CARD_HAND_META: DemoMeta = {
    id: 'balatro-card-hand',
    title: 'Deckbuilder Card Hand & Score Slam',
    category: 'casual-card',
    description:
        'Quạt bài theo cung tròn với Second-Order Spring, kéo thả + mũi tên Bezier nhắm vùng chơi, velocity lean và hiệu ứng cộng điểm Base × Mult kiểu Balatro dùng CanvasAtlas + NodePool.',
    tags: ['Card Fan', 'Second-Order Spring', 'Drag & Bezier', 'Score Slam', 'CanvasAtlas', 'NodePool'],
    sourcePath: 'assets/scripts/demos/BalatroCardHandDemo.ts',
    skillRef: '.agents/skills/cocos-373-tween-and-juice/references/ui-microinteractions.md',
    params: [
        { type: 'action', key: 'deal', label: 'Deal Hand', style: 'primary', group: 'Deck' },
        { type: 'action', key: 'play-best', label: 'Play Card', group: 'Deck' },
        { type: 'action', key: 'score-slam', label: 'x2 Mult Slam', group: 'Deck' },
        { type: 'slider', key: 'fanSpread', label: 'Fan Spread', min: 48, max: 128, step: 2, value: 86, unit: 'px', group: 'Hand Fan' },
        { type: 'slider', key: 'hoverLift', label: 'Hover Lift', min: 20, max: 80, step: 2, value: 48, unit: 'px', group: 'Hand Fan' },
        { type: 'slider', key: 'arcCurve', label: 'Arc Curve', min: 0, max: 1.5, step: 0.05, value: 0.75, group: 'Hand Fan' },
        { type: 'toggle', key: 'autoPlay', label: 'Auto Showcase', value: true, group: 'Playback' },
    ],
};

interface CardSpec {
    name: string;
    rank: string;
    chips: number;
    mult: number;
    accent: string;
    bgTop: string;
    bgBot: string;
}

const CARD_SPECS: CardSpec[] = [
    { name: 'SLASH', rank: 'A♠', chips: 45, mult: 1, accent: '#2ee6ff', bgTop: '#133152', bgBot: '#0b182d' },
    { name: 'BOLT', rank: 'K♦', chips: 60, mult: 1, accent: '#ffd65c', bgTop: '#4a3512', bgBot: '#1d1508' },
    { name: 'FLAME', rank: 'Q♥', chips: 75, mult: 2, accent: '#ff5c9a', bgTop: '#4d1433', bgBot: '#1f0917' },
    { name: 'NOVA', rank: 'J♣', chips: 90, mult: 2, accent: '#9b7bff', bgTop: '#2f1a5e', bgBot: '#140c2b' },
    { name: 'CRIT', rank: '10★', chips: 120, mult: 3, accent: '#4be39a', bgTop: '#104436', bgBot: '#091f19' },
];

const CARD_W = 114;
const CARD_H = 160;
const PLAY_X = 0;
const PLAY_Y = 82;
const HAND_Y = -175;
const DECK_X = -355;
const DECK_Y = -175;
const PLAY_THRESHOLD_Y = -45;
const HAND_SIZE = 5;

interface CardSlot {
    idx: number;
    spec: CardSpec;
    node: Node;
    sprite: Sprite;
    inHand: boolean;
    played: boolean;
    flightId: number;
    dragging: boolean;
    hovered: boolean;
    sx: SecondOrderDynamics1D;
    sy: SecondOrderDynamics1D;
    sang: SecondOrderDynamics1D;
    sscl: SecondOrderDynamics1D;
    dragX: number;
    dragY: number;
    dragTilt: number;
}

interface Spark {
    node: Node;
    vx: number;
    vy: number;
    rot: number;
    life: number;
    maxLife: number;
}

/**
 * Demo #7 — Casual & Card: Quạt bài, kéo thả mũi tên Bezier, cộng điểm Base × Mult kiểu Balatro.
 * Toàn bộ hình thẻ vẽ vào 1 CanvasAtlas để auto-batching (~8–12 Draw Calls).
 */
export class BalatroCardHandDemo extends BaseAnimationDemo {
    public readonly meta = BALATRO_CARD_HAND_META;

    private _atlas: CanvasAtlas | null = null;
    private _arrowGfx!: Graphics;
    private _cardLayer!: Node;
    private _fxLayer!: Node;
    private _labelLayer!: Node;
    private _scoreNode!: Node;
    private _scoreLabel!: Label;
    private _formulaLabel!: Label;
    private _hintLabel!: Label;
    private _deckNode!: Node;

    private _cards: CardSlot[] = [];
    private _handScratch: CardSlot[] = [];
    private _activeDrag: CardSlot | null = null;
    private _dragOffX = 0;
    private _dragOffY = 0;
    private _lastDragX = 0;

    private _chips = 0;
    private _mult = 1;
    private _totalScore = 0;
    private _displayedScore = 0;
    private _shownScore = 0;
    private _autoTimer = 1.6;
    private _redealTimer = -1;
    private _playedCount = 0;

    private _sparkPool!: NodePool;
    private _textPool!: NodePool;
    private _sparks: Spark[] = [];
    private _tmpVec = new Vec3();
    private _tmpColor = new Color();

    protected onEnter(_ctx: DemoContext): void {
        this.buildAtlas();

        const root = this.root;
        const bgLayer = makeNode('BgLayer', root);
        const bgGfx = makeGfx('TableBg', bgLayer);
        bgGfx.strokeColor = cssColorToColor('#2ee6ff', 36);
        bgGfx.lineWidth = 2;
        bgGfx.circle(0, HAND_Y - 260, 420);
        bgGfx.stroke();

        this._arrowGfx = makeGfx('TargetArrow', bgLayer);

        this._cardLayer = makeNode('CardLayer', root);
        this._fxLayer = makeNode('FxLayer', root);
        this._labelLayer = makeNode('LabelLayer', root);

        this._sparkPool = this.createPool();
        this._textPool = this.createPool();

        // Play Zone
        const zone = makeNode('PlayZone', this._cardLayer, PLAY_X, PLAY_Y);
        const zoneSp = zone.addComponent(Sprite);
        zoneSp.sizeMode = Sprite.SizeMode.CUSTOM;
        zoneSp.spriteFrame = this._atlas!.get('playzone');
        zone.getComponent(UITransform)!.setContentSize(280, 184);
        makeLabel(this._labelLayer, 'DROP CARD HERE TO PLAY', 12, PALETTE.textDim, PLAY_X, PLAY_Y - 106, { bold: true, dynamic: true });

        // Deck pile (click to deal)
        this._deckNode = makeNode('DeckPile', this._cardLayer, DECK_X, DECK_Y);
        this._deckNode.addComponent(UITransform).setContentSize(CARD_W, CARD_H);
        const deckSp = this._deckNode.addComponent(Sprite);
        deckSp.sizeMode = Sprite.SizeMode.CUSTOM;
        deckSp.spriteFrame = this._atlas!.get('deck');
        this._deckNode.getComponent(UITransform)!.setContentSize(CARD_W, CARD_H);
        this.listen(this._deckNode, Node.EventType.TOUCH_END, (ev) => {
            ev.propagationStopped = true;
            this.dealHand();
        });
        makeLabel(this._labelLayer, 'DEAL', 13, PALETTE.yellow, DECK_X, DECK_Y - 96, { bold: true, dynamic: true });

        // Score HUD
        this._scoreNode = makeNode('ScoreHud', this._labelLayer, 0, 246);
        this._scoreLabel = makeLabel(this._scoreNode, 'SCORE: 0', 30, PALETTE.yellow, 0, 12, { bold: true, dynamic: true });
        this._formulaLabel = makeLabel(this._scoreNode, 'CHIPS 0  ×  MULT x1', 15, PALETTE.cyan, 0, -20, { bold: true, dynamic: true });
        this._hintLabel = makeLabel(this._labelLayer, 'Drag a card up or click Play Card', 12, PALETTE.textDim, 0, -288, { dynamic: true });

        this.createCards();
        this.dealHand();
    }

    private buildAtlas() {
        const entries = CARD_SPECS.map((spec, i) => ({
            name: `card_${i}`,
            w: CARD_W,
            h: CARD_H,
            draw: (c: CanvasRenderingContext2D, w: number, h: number) => drawCardFace(c, w, h, spec),
        }));
        entries.push({
            name: 'deck',
            w: CARD_W,
            h: CARD_H,
            draw: (c: CanvasRenderingContext2D, w: number, h: number) => drawDeckBack(c, w, h),
        });
        entries.push({
            name: 'playzone',
            w: 280,
            h: 184,
            draw: (c: CanvasRenderingContext2D, w: number, h: number) => drawPlayZone(c, w, h),
        });
        entries.push({
            name: 'spark',
            w: 18,
            h: 18,
            draw: (c: CanvasRenderingContext2D, w: number, h: number) => {
                c.fillStyle = '#ffffff';
                c.beginPath();
                c.moveTo(w / 2, 1);
                c.lineTo(w - 1, h / 2);
                c.lineTo(w / 2, h - 1);
                c.lineTo(1, h / 2);
                c.closePath();
                c.fill();
            },
        });
        this._atlas = new CanvasAtlas(entries, 2, 1024);
    }

    private createCards() {
        for (let i = 0; i < HAND_SIZE; i++) {
            const spec = CARD_SPECS[i % CARD_SPECS.length];
            const node = makeNode(`Card_${i}`, this._cardLayer, DECK_X, DECK_Y);
            node.addComponent(UITransform).setContentSize(CARD_W, CARD_H);
            const sp = node.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.spriteFrame = this._atlas!.get(`card_${i}`);
            node.getComponent(UITransform)!.setContentSize(CARD_W, CARD_H);

            const slot: CardSlot = {
                idx: i,
                spec,
                node,
                sprite: sp,
                inHand: false,
                played: false,
                flightId: 0,
                dragging: false,
                hovered: false,
                sx: new SecondOrderDynamics1D(5.2, 0.62, 0.2, DECK_X),
                sy: new SecondOrderDynamics1D(5.2, 0.62, 0.2, DECK_Y),
                sang: new SecondOrderDynamics1D(5.5, 0.6, 0.2, 0),
                sscl: new SecondOrderDynamics1D(6.0, 0.55, 0.3, 0.4),
                dragX: DECK_X,
                dragY: DECK_Y,
                dragTilt: 0,
            };

            this.listen(node, Node.EventType.TOUCH_START, (ev) => this.onCardStart(slot, ev));
            this.listen(node, Node.EventType.TOUCH_MOVE, (ev) => this.onCardMove(slot, ev));
            this.listen(node, Node.EventType.TOUCH_END, (ev) => this.onCardEnd(slot, ev));
            this.listen(node, Node.EventType.TOUCH_CANCEL, (ev) => this.onCardEnd(slot, ev));
            this.listen(node, Node.EventType.MOUSE_ENTER, () => {
                if (!slot.dragging && slot.inHand) slot.hovered = true;
            });
            this.listen(node, Node.EventType.MOUSE_LEAVE, () => {
                slot.hovered = false;
            });
            this._cards.push(slot);
        }
    }

    // ------------------------------------------------------------------ Actions

    public dealHand() {
        this.clearDelays();
        this._redealTimer = -1;
        this._activeDrag = null;
        this._arrowGfx.clear();
        this._chips = 0;
        this._mult = 1;
        this._playedCount = 0;
        this._formulaLabel.string = 'CHIPS 0  ×  MULT x1';
        uiSquashStretch(this._deckNode, 1.12, 0.88, 0.22);

        for (let i = 0; i < this._cards.length; i++) {
            const c = this._cards[i];
            c.flightId++;
            stopTrackedProxyTween(c.node);
            Tween.stopAllByTarget(c.node);
            const op = ensureOpacity(c.node);
            Tween.stopAllByTarget(op);
            op.opacity = 255;
            c.inHand = false;
            c.played = false;
            c.dragging = false;
            c.hovered = false;
            c.node.active = true;
            c.node.setPosition(DECK_X, DECK_Y, 0);
            c.node.setScale(0.35, 0.35, 1);
            c.node.angle = -14;
            c.sx.reset(DECK_X);
            c.sy.reset(DECK_Y);
            c.sang.reset(-14);
            c.sscl.reset(0.35);

            this.delay(i * 0.065, () => {
                if (!this.alive || !c.node.isValid) return;
                c.inHand = true;
                c.node.setSiblingIndex(i + 2);
                playFlip();
            });
        }
        this._autoTimer = 2.4;
    }

    private playCard(slot: CardSlot) {
        if (!slot.inHand || slot.played || !this.alive) return;
        slot.inHand = false;
        slot.played = true;
        const flightId = ++slot.flightId;
        slot.dragging = false;
        slot.hovered = false;
        this._playedCount++;
        this._arrowGfx.clear();
        playFlip();

        const p0 = slot.node.position.clone();
        const slotX = PLAY_X + ((this._playedCount - 1) % 3 - 1) * 44;
        const p2 = new Vec3(slotX, PLAY_Y + (Math.random() - 0.5) * 10, 0);
        const p1 = new Vec3((p0.x + p2.x) * 0.5, Math.max(p0.y, p2.y) + 95, 0);
        slot.node.setSiblingIndex(20 + this._playedCount);

        this.trackProxyOwner(slot.node);
        tweenQuadraticBezier(slot.node, 0.24, p0, p1, p2, 'expoOut').then(() => {
            if (!this.alive || !slot.node.isValid || slot.flightId !== flightId) return;
            this.scoreCard(slot.spec, p2.x, p2.y);
            const op = ensureOpacity(slot.node);
            tween(op)
                .delay(0.55)
                .to(0.25, { opacity: 0 })
                .call(() => {
                    if (slot.node.isValid) slot.node.active = false;
                })
                .start();
        });

        tween(slot.node).to(0.18, { angle: (Math.random() - 0.5) * 12, scale: new Vec3(0.92, 0.92, 1) }, { easing: 'backOut' }).start();

        if (this._playedCount === this._cards.length) {
            this._redealTimer = 1.35;
        }
    }

    private scoreCard(spec: CardSpec, x: number, y: number) {
        this._chips += spec.chips;
        this._mult += spec.mult - 1;
        const gained = this._chips * this._mult;
        this._totalScore += gained;

        this._formulaLabel.string = `CHIPS ${this._chips}  ×  MULT x${this._mult}`;

        this.trackProxyOwner(this._scoreNode);
        this._scoreNode.setScale(1, 1, 1);
        tweenPunchScale(this._scoreNode, new Vec3(0.22, 0.22, 0), 0.28, 6);

        this.ctx.fx.addTrauma(0.32);
        this.ctx.fx.zoomPunch(12);
        this.emitSparks(x, y, 14, spec.accent);
        this.spawnFloatText(x, y + 54, `+${gained} (${spec.name})`, spec.accent);
        playCoin();
    }

    private triggerMultSlam() {
        this._mult *= 2;
        const bonus = Math.max(100, this._chips * this._mult);
        this._totalScore += bonus;
        this._formulaLabel.string = `CHIPS ${this._chips}  ×  MULT x${this._mult}`;
        this._scoreNode.setScale(1, 1, 1);
        this.trackProxyOwner(this._scoreNode);
        tweenPunchScale(this._scoreNode, new Vec3(0.34, 0.34, 0), 0.34, 7);
        this.ctx.fx.addTrauma(0.48);
        this.ctx.fx.zoomPunch(18);
        this.emitSparks(PLAY_X, PLAY_Y, 22, '#ffd65c');
        this.spawnFloatText(PLAY_X, PLAY_Y + 60, `x2 SLAM +${bonus}!`, '#ffd65c');
        playImpact();
    }

    // ------------------------------------------------------------------ Input

    private onCardStart(slot: CardSlot, ev: EventTouch) {
        if (!slot.inHand || slot.played) return;
        ev.propagationStopped = true;
        this._autoTimer = 4.0;
        this._activeDrag = slot;
        slot.dragging = true;
        slot.hovered = false;
        slot.node.setSiblingIndex(40);
        const ui = ev.getUILocation();
        const p = this.ctx.uiToStage(ui.x, ui.y, this._tmpVec);
        this._dragOffX = slot.node.position.x - p.x;
        this._dragOffY = slot.node.position.y - p.y;
        slot.dragX = slot.node.position.x;
        slot.dragY = slot.node.position.y;
        this._lastDragX = slot.dragX;
        slot.dragTilt = 0;
        playPop();
    }

    private onCardMove(slot: CardSlot, ev: EventTouch) {
        if (!slot.dragging) return;
        ev.propagationStopped = true;
        const ui = ev.getUILocation();
        const p = this.ctx.uiToStage(ui.x, ui.y, this._tmpVec);
        slot.dragX = p.x + this._dragOffX;
        slot.dragY = p.y + this._dragOffY;
    }

    private onCardEnd(slot: CardSlot, ev: EventTouch) {
        if (!slot.dragging) return;
        ev.propagationStopped = true;
        slot.dragging = false;
        if (this._activeDrag === slot) this._activeDrag = null;
        this._arrowGfx.clear();

        if (slot.dragY > PLAY_THRESHOLD_Y) {
            this.playCard(slot);
        } else {
            slot.sx.reset(slot.node.position.x);
            slot.sy.reset(slot.node.position.y);
            slot.sang.reset(slot.node.angle);
            slot.sscl.reset(slot.node.scale.x);
        }
    }

    // ------------------------------------------------------------------ VFX Pool

    private emitSparks(x: number, y: number, count: number, hex: string) {
        const c = cssColorToColor(hex, 255);
        for (let i = 0; i < count; i++) {
            let n = this._sparkPool.get();
            if (!n) {
                n = makeNode('Spark', this._fxLayer);
                const sp = n.addComponent(Sprite);
                sp.sizeMode = Sprite.SizeMode.CUSTOM;
                sp.spriteFrame = this._atlas!.get('spark');
                n.getComponent(UITransform)!.setContentSize(14, 14);
            } else {
                n.setParent(this._fxLayer);
            }
            n.getComponent(Sprite)!.color = c;
            n.setPosition(x, y, 0);
            const s = 0.6 + Math.random() * 0.8;
            n.setScale(s, s, 1);
            const a = Math.random() * Math.PI * 2;
            const spd = 160 + Math.random() * 320;
            this._sparks.push({
                node: n,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd + 110,
                rot: (Math.random() - 0.5) * 520,
                life: 0,
                maxLife: 0.4 + Math.random() * 0.25,
            });
        }
    }

    private spawnFloatText(x: number, y: number, text: string, hex: string) {
        let n = this._textPool.get();
        if (!n) {
            n = makeNode('FloatScore', this._labelLayer);
            const lbl = n.addComponent(Label);
            lbl.fontSize = 20;
            lbl.lineHeight = 26;
            lbl.isBold = true;
            lbl.cacheMode = Label.CacheMode.CHAR;
            n.addComponent(UIOpacity);
        } else {
            n.setParent(this._labelLayer);
        }
        const lbl = n.getComponent(Label)!;
        const op = n.getComponent(UIOpacity)!;
        Tween.stopAllByTarget(n);
        Tween.stopAllByTarget(op);
        lbl.string = text;
        lbl.color = cssColorToColor(hex, 255);
        op.opacity = 255;
        n.setPosition(x, y, 0);
        n.setScale(0.3, 0.3, 1);

        tween(n)
            .to(0.14, { scale: new Vec3(1.16, 1.16, 1) }, { easing: 'backOut' })
            .to(0.55, { position: new Vec3(x, y + 62, 0), scale: new Vec3(1, 1, 1) }, { easing: 'cubicOut' })
            .start();
        tween(op)
            .delay(0.32)
            .to(0.35, { opacity: 0 })
            .call(() => {
                if (n && n.isValid) {
                    n.removeFromParent();
                    this._textPool.put(n);
                }
            })
            .start();
    }

    // ------------------------------------------------------------------ Update

    protected onUpdate(dt: number): void {
        if (dt > 0 && this._displayedScore !== this._totalScore) {
            this._displayedScore = damp(this._displayedScore, this._totalScore, 9, dt);
            if (Math.abs(this._totalScore - this._displayedScore) < 0.5) this._displayedScore = this._totalScore;
            const shown = Math.round(this._displayedScore);
            if (shown !== this._shownScore) {
                this._shownScore = shown;
                this._scoreLabel.string = `SCORE: ${shown.toLocaleString()}`;
            }
        }

        if (this._redealTimer > 0) {
            this._redealTimer -= dt;
            if (this._redealTimer <= 0) this.dealHand();
        }

        const handCards = this._handScratch;
        handCards.length = 0;
        for (let i = 0; i < this._cards.length; i++) {
            const card = this._cards[i];
            if (card.inHand && !card.played) handCards.push(card);
        }

        if (dt > 0 && this._redealTimer < 0 && this.bool('autoPlay') && !this._activeDrag) {
            this._autoTimer -= dt;
            if (this._autoTimer <= 0) {
                this._autoTimer = 2.6;
                if (handCards.length > 0) {
                    const index = Math.floor(Math.random() * handCards.length);
                    this.playCard(handCards[index]);
                    for (let i = index + 1; i < handCards.length; i++) handCards[i - 1] = handCards[i];
                    handCards.length--;
                }
            }
        }

        const spread = this.num('fanSpread');
        const lift = this.num('hoverLift');
        const curve = this.num('arcCurve');

        const n = handCards.length;
        let hoveredIdx = -1;
        for (let i = 0; i < n; i++) {
            if (handCards[i].hovered) {
                hoveredIdx = i;
                break;
            }
        }

        for (let i = 0; i < n; i++) {
            const c = handCards[i];
            if (c.dragging) {
                const vx = dt > 1e-5 ? (c.dragX - this._lastDragX) / dt : 0;
                this._lastDragX = c.dragX;
                c.dragTilt = damp(c.dragTilt, math.clamp(-vx * 0.025, -22, 22), 18, dt);
                c.node.setPosition(c.dragX, c.dragY, 0);
                c.node.angle = c.dragTilt;
                c.node.setScale(1.12, 1.12, 1);
                this.drawTargetArrow(c.dragX, c.dragY);
                continue;
            }

            const rel = i - (n - 1) * 0.5;
            let push = 0;
            if (hoveredIdx >= 0 && i !== hoveredIdx) {
                push = (i < hoveredIdx ? -1 : 1) * 22;
            }
            const targetX = rel * spread + push;
            const targetY = HAND_Y - rel * rel * 11 * curve + (c.hovered ? lift : 0);
            const targetAng = c.hovered ? 0 : -rel * 6.5 * curve;
            const targetScl = c.hovered ? 1.15 : 1.0;

            const x = c.sx.update(dt, targetX);
            const y = c.sy.update(dt, targetY);
            const ang = c.sang.update(dt, targetAng);
            const scl = c.sscl.update(dt, targetScl);
            c.node.setPosition(x, y, 0);
            c.node.angle = ang;
            c.node.setScale(scl, scl, 1);
        }

        // Sparks
        for (let i = this._sparks.length - 1; i >= 0; i--) {
            const s = this._sparks[i];
            s.life += dt;
            if (s.life >= s.maxLife || !s.node.isValid) {
                if (s.node.isValid) {
                    s.node.removeFromParent();
                    this._sparkPool.put(s.node);
                }
                this._sparks.splice(i, 1);
                continue;
            }
            s.vy -= 680 * dt;
            const p = s.node.position;
            this._tmpVec.set(p.x + s.vx * dt, p.y + s.vy * dt, 0);
            s.node.setPosition(this._tmpVec);
            s.node.angle += s.rot * dt;
            const k = 1 - s.life / s.maxLife;
            s.node.setScale(k, k, 1);
        }
    }

    private drawTargetArrow(sx: number, sy: number) {
        const g = this._arrowGfx;
        g.clear();
        const ready = sy > PLAY_THRESHOLD_Y;
        const cx = (sx + PLAY_X) * 0.5;
        const cy = Math.max(sy, PLAY_Y) + 95;
        this._tmpColor.set(ready ? 75 : 46, ready ? 227 : 230, ready ? 154 : 255, ready ? 235 : 150);
        g.fillColor = this._tmpColor;

        const dots = 12;
        for (let i = 1; i <= dots; i++) {
            const t = i / dots;
            const inv = 1 - t;
            const x = inv * inv * sx + 2 * inv * t * cx + t * t * PLAY_X;
            const y = inv * inv * sy + 2 * inv * t * cy + t * t * PLAY_Y;
            g.circle(x, y, 3.5 + t * 2.5);
        }
        g.fill();
    }

    // ------------------------------------------------------------------ Param / Snippet / Exit

    protected onParamChanged(_key: string, _v: DemoParamValue): void {}

    protected onAction(id: string): void {
        if (id === 'deal') this.dealHand();
        else if (id === 'play-best') {
            const avail = this._cards.filter((c) => c.inHand && !c.played);
            if (avail.length > 0) this.playCard(avail[avail.length - 1]);
            else this.dealHand();
        } else if (id === 'score-slam') {
            this.triggerMultSlam();
        }
    }

    protected onReplay(): void {
        this._totalScore = 0;
        this._displayedScore = 0;
        this._shownScore = 0;
        this._scoreLabel.string = 'SCORE: 0';
        this.dealHand();
    }

    public getCodeSnippet(): string {
        return [
            `// Deckbuilder Hand Fan + Drag Bezier — Cocos Creator 3.7.3 (${this.meta.sourcePath})`,
            `const FAN_SPREAD = ${fmtValue(this.num('fanSpread'))};`,
            `const HOVER_LIFT = ${fmtValue(this.num('hoverLift'))};`,
            `const ARC_CURVE = ${fmtValue(this.num('arcCurve'))};`,
            '',
            '// Mỗi lá bài có Second-Order Spring riêng (f = 5.2, z = 0.62, r = 0.2)',
            'const rel = index - (handCount - 1) * 0.5;',
            'const targetX = rel * FAN_SPREAD + spreadPush;',
            'const targetY = HAND_Y - rel * rel * 11 * ARC_CURVE + (hovered ? HOVER_LIFT : 0);',
            'const targetAngle = hovered ? 0 : -rel * 6.5 * ARC_CURVE;',
            'card.setPosition(springX.update(dt, targetX), springY.update(dt, targetY), 0);',
            '',
            '// Khi thả lá bài -> bay theo Quadratic Bezier vào Play Zone rồi Score Slam',
            'tweenQuadraticBezier(card, 0.24, p0, ctrl, playPos, "expoOut");',
        ].join('\n');
    }

    protected onExit(): void {
        this._activeDrag = null;
        this._cards.length = 0;
        this._sparks.length = 0;
        this._atlas?.destroy();
        this._atlas = null;
    }
}

function cssColorToColor(hex: string, alpha = 255): Color {
    const h = hex.replace('#', '');
    return new Color(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), alpha);
}

function drawCardFace(c: CanvasRenderingContext2D, w: number, h: number, spec: CardSpec) {
    roundRectPath(c, 3, 3, w - 6, h - 6, 12);
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, spec.bgTop);
    gr.addColorStop(1, spec.bgBot);
    c.fillStyle = gr;
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = spec.accent;
    c.stroke();

    c.fillStyle = spec.accent;
    c.font = 'bold 15px Helvetica, Arial, sans-serif';
    c.textAlign = 'left';
    c.fillText(spec.rank, 12, 24);

    // Emblem
    c.beginPath();
    c.arc(w / 2, h * 0.44, 24, 0, Math.PI * 2);
    c.fillStyle = cssColor(spec.accent.replace('#', ''), 0.2);
    c.fill();
    c.lineWidth = 2;
    c.stroke();

    c.fillStyle = '#e8f0ff';
    c.textAlign = 'center';
    c.font = 'bold 16px Helvetica, Arial, sans-serif';
    c.fillText(spec.name, w / 2, h * 0.48);

    c.fillStyle = '#ffd65c';
    c.font = 'bold 13px Helvetica, Arial, sans-serif';
    c.fillText(`+${spec.chips} ×${spec.mult}`, w / 2, h - 18);
}

function drawDeckBack(c: CanvasRenderingContext2D, w: number, h: number) {
    roundRectPath(c, 3, 3, w - 6, h - 6, 12);
    c.fillStyle = '#182444';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = '#ffd65c';
    c.stroke();

    roundRectPath(c, 11, 11, w - 22, h - 22, 8);
    c.lineWidth = 1.5;
    c.strokeStyle = 'rgba(255, 214, 92, 0.45)';
    c.stroke();

    c.fillStyle = '#ffd65c';
    c.font = 'bold 20px Helvetica, Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('DECK', w / 2, h / 2);
}

function drawPlayZone(c: CanvasRenderingContext2D, w: number, h: number) {
    roundRectPath(c, 4, 4, w - 8, h - 8, 18);
    c.fillStyle = 'rgba(19, 26, 46, 0.72)';
    c.fill();
    c.setLineDash([10, 8]);
    c.lineWidth = 2.5;
    c.strokeStyle = 'rgba(46, 230, 255, 0.55)';
    c.stroke();
    c.setLineDash([]);
}

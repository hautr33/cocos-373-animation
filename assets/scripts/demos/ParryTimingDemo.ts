import { Color, Graphics, Label, Node, NodePool, Sprite, UITransform } from 'cc';
import { triggerHitStop } from '../core/AnimationUtils';
import { playImpact, playPop, playSlash, playWhoosh } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { CanvasAtlas, roundRectPath } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { drawPanel, hexColor, makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

export const PARRY_TIMING_META: DemoMeta = {
    id: 'parry-perfect-timing',
    title: 'Parry Perfect-Timing Flash',
    category: 'combat-juice',
    description:
        'Click đúng lúc đòn tới: PERFECT (± cửa sổ ms) → slow-mo 0.3s, flash + vignette, vòng sáng, phản đòn bay ngược; BLOCK → đẩy lùi + tia lửa; MISS → bị trúng đòn. Thanh timing hiển thị cửa sổ Perfect/Good và vết bấm. Auto Parry mô phỏng người chơi với độ chuẩn chỉnh được.',
    tags: ['Parry', 'Timing Window', 'Slow-Mo', 'Hit-Stop', 'Vignette', 'CanvasAtlas'],
    sourcePath: 'assets/scripts/demos/ParryTimingDemo.ts',
    skillRef: '.agents/skills/cocos-373-tween-and-juice/SKILL.md',
    params: [
        { type: 'toggle', key: 'autoParry', label: 'Auto Parry (bot)', value: true, group: 'Play', hint: 'Tắt để tự click Stage đúng lúc' },
        { type: 'slider', key: 'botSkill', label: 'Bot Skill', min: 0, max: 1, step: 0.05, value: 0.6, group: 'Play' },
        { type: 'slider', key: 'tempo', label: 'Attack Tempo', min: 0.5, max: 2, step: 0.05, value: 1, unit: 'x', group: 'Play' },
        { type: 'action', key: 'attack', label: 'Attack Now', style: 'primary', group: 'Play' },
        { type: 'slider', key: 'perfectWindow', label: 'Perfect Window', min: 30, max: 200, step: 5, value: 80, unit: 'ms', group: 'Timing' },
        { type: 'slider', key: 'goodWindow', label: 'Good Window', min: 100, max: 400, step: 10, value: 220, unit: 'ms', group: 'Timing' },
        { type: 'toggle', key: 'slowMo', label: 'Slow-Mo on Perfect', value: true, group: 'Juice' },
        { type: 'toggle', key: 'vignette', label: 'Flash + Vignette', value: true, group: 'Juice' },
        { type: 'toggle', key: 'counter', label: 'Counter Reflect', value: true, group: 'Juice' },
    ],
};

type Phase = 'gap' | 'windup' | 'flight' | 'hold' | 'reflect' | 'deflect' | 'done';
type Outcome = 'perfect' | 'good' | 'miss' | 'early';

const ENEMY_X = -300;
const PLAYER_X = 250;
const ACTOR_Y = -10;
const BAR_Y = -205;
const BAR_W = 600;
const BAR_RANGE_MS = 450; // thanh timing biểu diễn ±450ms quanh thời điểm va chạm
const MAX_TICKS = 10;
const MAX_SPARKS = 40;

const COL_PERFECT = hexColor('#ffd65c');
const COL_GOOD = hexColor('#2ee6ff');
const COL_MISS = hexColor('#ff4d5e');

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

interface Tick {
    node: Node;
    sprite: Sprite;
    age: number;
}

/**
 * Demo — Combat Juice: Parry Perfect-Timing Flash.
 * - Đo lệch thời gian theo đồng hồ game (dt đã scale) → Slow-Mo / Pause của Hub vẫn công bằng.
 * - Slow-mo dùng triggerHitStop (time scale toàn cục, hẹn giờ thời gian thực).
 * - Mọi hình là Sprite từ 1 CanvasAtlas; chỉ thanh timing là Graphics (vẽ lại khi đổi cửa sổ).
 */
export class ParryTimingDemo extends BaseAnimationDemo {
    public readonly meta = PARRY_TIMING_META;

    private _atlas: CanvasAtlas | null = null;
    private _visual!: Node;
    private _labels!: Node;
    private _barGfx!: Graphics;

    private _enemy!: Node;
    private _enemyFlash!: Sprite;
    private _player!: Node;
    private _playerFlash!: Sprite;
    private _orb!: Node;
    private _orbSprite!: Sprite;
    private _timingRing!: Node;
    private _timingRingSprite!: Sprite;
    private _burst!: Node;
    private _burstSprite!: Sprite;
    private _vignette!: Sprite;
    private _flashOverlay!: Sprite;
    private _marker!: Node;
    private _telegraph!: Label;
    private _stamp!: Label;
    private _deltaLabel!: Label;
    private _statsLabel!: Label;

    private _sparkPool!: NodePool;
    private _sparks: Spark[] = [];
    private _ticks: Tick[] = [];

    private _time = 0;
    private _phase: Phase = 'gap';
    private _phaseT = 0;
    private _launchTime = 0;
    private _impactTime = 0;
    private _flightTime = 0.9;
    private _resolved = false;
    private _botInputAt = -1;
    private _orbX = 0;
    private _orbY = 0;
    private _orbVx = 0;
    private _orbVy = 0;

    private _enemyKnock = 0;
    private _enemyKnockVel = 0;
    private _enemyFlashA = 0;
    private _playerKnock = 0;
    private _playerKnockVel = 0;
    private _playerFlashA = 0;
    private _playerFlashColor = new Color(255, 255, 255, 255);
    private _burstT = 1;
    private _vignetteA = 0;
    private _overlayA = 0;
    private _stampT = 1;

    private _perfect = 0;
    private _good = 0;
    private _miss = 0;
    private _streak = 0;
    private _best = 0;

    private _tmpColor = new Color();

    protected onEnter(_ctx: DemoContext): void {
        this.buildAtlas();
        const bg = makeGfx('Panels', this.root);
        drawPanel(bg, -450, -300, 900, 580, 18);
        bg.strokeColor = PALETTE.grid;
        bg.lineWidth = 2;
        bg.moveTo(-430, ACTOR_Y - 62);
        bg.lineTo(430, ACTOR_Y - 62);
        bg.stroke();
        this._barGfx = makeGfx('TimingBar', this.root, 0, BAR_Y);
        this.drawBar();

        this._visual = makeNode('VisualLayer', this.root);
        this._labels = makeNode('LabelLayer', this.root);

        this._enemy = makeNode('Enemy', this._visual, ENEMY_X, ACTOR_Y);
        this.sprite('Body', this._enemy, 'enemy', 0, 0, 120, 130);
        this._enemyFlash = this.sprite('Flash', this._enemy, 'enemyWhite', 0, 0, 120, 130);
        this._enemyFlash.color = new Color(255, 255, 255, 0);

        this._player = makeNode('Player', this._visual, PLAYER_X, ACTOR_Y);
        this.sprite('Body', this._player, 'player', 0, 0, 110, 130);
        this._playerFlash = this.sprite('Flash', this._player, 'playerWhite', 0, 0, 110, 130);
        this._playerFlash.color = new Color(255, 255, 255, 0);

        this._timingRingSprite = this.sprite('TimingRing', this._visual, 'ring', PLAYER_X - 30, ACTOR_Y, 120, 120);
        this._timingRing = this._timingRingSprite.node;
        this._timingRing.active = false;
        this._orbSprite = this.sprite('Orb', this._visual, 'orb', 0, 0, 46, 46);
        this._orb = this._orbSprite.node;
        this._orb.active = false;
        this._burstSprite = this.sprite('Burst', this._visual, 'ring', PLAYER_X - 30, ACTOR_Y, 120, 120);
        this._burst = this._burstSprite.node;
        this._burst.active = false;

        this._sparkPool = this.createPool();

        // Marker trên thanh timing + overlay toàn màn hình (cùng atlas → cùng batch)
        this._marker = this.sprite('Marker', this._visual, 'marker', 0, BAR_Y + 22, 18, 14).node;
        this._vignette = this.sprite('Vignette', this._visual, 'vignette', 0, 0, 2600, 1800);
        this._vignette.color = new Color(255, 255, 255, 0);
        this._flashOverlay = this.sprite('FlashOverlay', this._visual, 'white', 0, 0, 2600, 1800);
        this._flashOverlay.color = new Color(255, 255, 255, 0);

        const L = this._labels;
        makeLabel(L, 'PARRY · PERFECT TIMING', 18, PALETTE.text, -430, 262, { bold: true, align: 'left', dynamic: true, width: 420 });
        makeLabel(L, 'Click the stage when the orb meets the shield', 13, PALETTE.textDim, -430, 236, { align: 'left', dynamic: true, width: 420 });
        this._telegraph = makeLabel(L, '!', 46, PALETTE.red, ENEMY_X, ACTOR_Y + 105, { bold: true, dynamic: true });
        this._telegraph.node.active = false;
        this._stamp = makeLabel(L, '', 44, COL_PERFECT, 0, 120, { bold: true, dynamic: true });
        this._stamp.node.active = false;
        this._deltaLabel = makeLabel(L, '', 14, PALETTE.textDim, 0, 78, { dynamic: true });
        makeLabel(L, 'EARLY', 12, PALETTE.textDim, -BAR_W / 2 + 22, BAR_Y - 26, { bold: true, dynamic: true });
        makeLabel(L, 'LATE', 12, PALETTE.textDim, BAR_W / 2 - 20, BAR_Y - 26, { bold: true, dynamic: true });
        makeLabel(L, 'IMPACT', 12, PALETTE.textDim, 0, BAR_Y - 26, { bold: true, dynamic: true });
        this._statsLabel = makeLabel(L, '', 13, PALETTE.textDim, -430, -262, { align: 'left', dynamic: true, width: 860 });

        this.enterPhase('gap');
        this._phaseT = 0.4;
        this.refreshStats();
    }

    // ------------------------------------------------------------------ Atlas

    private buildAtlas() {
        const enemy = (c: CanvasRenderingContext2D, w: number, h: number, white: boolean) => {
            // Thân giáp đỏ hình khiên ngược + mắt + kiếm
            c.fillStyle = white ? '#ffffff' : '#b8324a';
            c.beginPath();
            c.moveTo(w * 0.2, h * 0.25);
            c.lineTo(w * 0.8, h * 0.25);
            c.lineTo(w * 0.72, h * 0.95);
            c.lineTo(w * 0.28, h * 0.95);
            c.closePath();
            c.fill();
            c.beginPath();
            c.arc(w * 0.5, h * 0.22, w * 0.2, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = white ? '#ffffff' : '#e0c06a';
            c.fillRect(w * 0.82, h * 0.05, 8, h * 0.6);
            c.fillRect(w * 0.74, h * 0.6, 24, 7);
            if (!white) {
                c.fillStyle = '#ffd65c';
                c.beginPath();
                c.arc(w * 0.56, h * 0.2, 5, 0, Math.PI * 2);
                c.fill();
                c.strokeStyle = '#5e1424';
                c.lineWidth = 3;
                c.strokeRect(w * 0.3, h * 0.42, w * 0.4, h * 0.2);
            }
        };
        const player = (c: CanvasRenderingContext2D, w: number, h: number, white: boolean) => {
            // Hiệp sĩ xanh + khiên lớn phía trái (hướng về kẻ địch)
            c.fillStyle = white ? '#ffffff' : '#2b4f8c';
            roundRectPath(c, w * 0.42, h * 0.3, w * 0.4, h * 0.65, 12);
            c.fill();
            c.beginPath();
            c.arc(w * 0.62, h * 0.2, w * 0.16, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = white ? '#ffffff' : '#2ee6ff';
            c.beginPath();
            c.moveTo(w * 0.05, h * 0.3);
            c.lineTo(w * 0.42, h * 0.3);
            c.lineTo(w * 0.42, h * 0.65);
            c.lineTo(w * 0.235, h * 0.85);
            c.lineTo(w * 0.05, h * 0.65);
            c.closePath();
            c.fill();
            if (!white) {
                c.strokeStyle = '#e8f0ff';
                c.lineWidth = 3;
                c.stroke();
                c.fillStyle = '#e8f0ff';
                c.fillRect(w * 0.22, h * 0.36, 6, h * 0.36);
                c.fillRect(w * 0.13, h * 0.47, w * 0.22, 6);
            }
        };
        this._atlas = new CanvasAtlas([
            { name: 'enemy', w: 120, h: 130, draw: (c, w, h) => enemy(c, w, h, false) },
            { name: 'enemyWhite', w: 120, h: 130, draw: (c, w, h) => enemy(c, w, h, true) },
            { name: 'player', w: 110, h: 130, draw: (c, w, h) => player(c, w, h, false) },
            { name: 'playerWhite', w: 110, h: 130, draw: (c, w, h) => player(c, w, h, true) },
            {
                name: 'orb',
                w: 46,
                h: 46,
                draw: (c, w) => {
                    const g = c.createRadialGradient(w / 2, w / 2, 1, w / 2, w / 2, w / 2);
                    g.addColorStop(0, 'rgba(255,255,255,1)');
                    g.addColorStop(0.35, 'rgba(255,255,255,0.9)');
                    g.addColorStop(1, 'rgba(255,255,255,0)');
                    c.fillStyle = g;
                    c.fillRect(0, 0, w, w);
                },
            },
            {
                name: 'ring',
                w: 120,
                h: 120,
                draw: (c, w) => {
                    c.strokeStyle = '#ffffff';
                    c.lineWidth = 5;
                    c.beginPath();
                    c.arc(w / 2, w / 2, w / 2 - 4, 0, Math.PI * 2);
                    c.stroke();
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
                // Ô 260×180 ↔ sprite 2600×1800 (10 đơn vị/px): gradient nằm trong khung stage 960×640 (96×64px),
                // ngoài khung tối đặc → phủ kín mọi tỉ lệ màn hình mà vẫn giữ hình dạng vignette quanh stage.
                name: 'vignette',
                w: 260,
                h: 180,
                draw: (c, w, h) => {
                    c.save();
                    // CanvasAtlas không clip từng ô → tự clip để không tô sang frame bên cạnh
                    c.beginPath();
                    c.rect(0, 0, w, h);
                    c.clip();
                    c.translate(w / 2, h / 2);
                    c.scale(1, 64 / 96);
                    const g = c.createRadialGradient(0, 0, 96 * 0.18, 0, 0, 96 * 0.62);
                    g.addColorStop(0, 'rgba(0,0,0,0)');
                    g.addColorStop(1, 'rgba(0,0,0,0.92)');
                    c.fillStyle = g;
                    c.fillRect(-w, -h * 2, w * 2, h * 4);
                    c.restore();
                },
            },
            { name: 'white', w: 8, h: 8, draw: (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); } },
            {
                name: 'marker',
                w: 18,
                h: 14,
                draw: (c, w, h) => {
                    c.fillStyle = '#ffffff';
                    c.beginPath();
                    c.moveTo(0, 0);
                    c.lineTo(w, 0);
                    c.lineTo(w / 2, h);
                    c.closePath();
                    c.fill();
                },
            },
            { name: 'tick', w: 6, h: 26, draw: (c, w, h) => { c.fillStyle = '#ffffff'; roundRectPath(c, 0, 0, w, h, 3); c.fill(); } },
        ]);
    }

    private sprite(name: string, parent: Node, frame: string, x: number, y: number, w: number, h: number): Sprite {
        const n = makeNode(name, parent, x, y);
        n.addComponent(UITransform).setContentSize(w, h);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = this._atlas!.get(frame);
        return sp;
    }

    /** Thanh timing: vùng Good (cyan) và Perfect (vàng) quanh thời điểm va chạm. Chỉ vẽ lại khi đổi cửa sổ. */
    private drawBar() {
        const g = this._barGfx;
        g.clear();
        const half = BAR_W / 2;
        const px = (ms: number) => (ms / BAR_RANGE_MS) * half;
        g.fillColor = hexColor('#0d1428', 255);
        g.roundRect(-half, -10, BAR_W, 20, 8);
        g.fill();
        const good = Math.min(this.num('goodWindow'), BAR_RANGE_MS);
        const perfect = Math.min(this.num('perfectWindow'), good);
        g.fillColor = hexColor('#2ee6ff', 90);
        g.rect(-px(good), -10, px(good) * 2, 20);
        g.fill();
        g.fillColor = hexColor('#ffd65c', 200);
        g.rect(-px(perfect), -10, px(perfect) * 2, 20);
        g.fill();
        g.strokeColor = PALETTE.panelStroke;
        g.lineWidth = 2;
        g.roundRect(-half, -10, BAR_W, 20, 8);
        g.stroke();
        g.strokeColor = PALETTE.text;
        g.moveTo(0, -14);
        g.lineTo(0, 14);
        g.stroke();
    }

    // ------------------------------------------------------------------ Attack cycle

    private enterPhase(p: Phase) {
        this._phase = p;
        this._phaseT = 0;
        switch (p) {
            case 'gap':
                this._phaseT = 0.7 / this.num('tempo');
                this._orb.active = false;
                this._timingRing.active = false;
                break;
            case 'windup':
                this._telegraph.node.active = true;
                this._phaseT = 0.45 / this.num('tempo');
                playWhoosh();
                break;
            case 'flight': {
                this._telegraph.node.active = false;
                this._flightTime = 0.95 / this.num('tempo');
                this._launchTime = this._time;
                this._impactTime = this._time + this._flightTime;
                this._resolved = false;
                this._orb.active = true;
                this._orbSprite.color = PALETTE.red;
                this._timingRing.active = true;
                this._enemyKnockVel -= 200;
                // Bot bấm lệch theo phân phối chuẩn quanh thời điểm va chạm
                if (this.bool('autoParry')) {
                    const sigma = 0.26 - 0.235 * this.num('botSkill');
                    this._botInputAt = this._impactTime + gaussian() * sigma;
                } else {
                    this._botInputAt = -1;
                }
                break;
            }
        }
    }

    private input(fromBot: boolean) {
        if (!this.alive) return;
        if (!fromBot) playPop();
        if (this._phase !== 'flight' && this._phase !== 'hold') return;
        if (this._resolved) return;
        const deltaMs = (this._time - this._impactTime) * 1000;
        const good = this.num('goodWindow');
        // Clamp như drawBar(): perfect không được rộng hơn good (tránh bấm muộn quá good vẫn ăn PERFECT)
        const perfect = Math.min(this.num('perfectWindow'), good);
        this.addTick(deltaMs, Math.abs(deltaMs) <= perfect ? COL_PERFECT : Math.abs(deltaMs) <= good ? COL_GOOD : COL_MISS);
        if (deltaMs < -good) this.resolve('early', deltaMs);
        else if (Math.abs(deltaMs) <= perfect) this.resolve('perfect', deltaMs);
        else if (Math.abs(deltaMs) <= good) this.resolve('good', deltaMs);
    }

    private resolve(outcome: Outcome, deltaMs: number) {
        this._resolved = true;
        this._botInputAt = -1;
        this._timingRing.active = false;
        const sign = deltaMs >= 0 ? '+' : '';
        const timing = Math.abs(deltaMs) < 1000 ? `${sign}${Math.round(deltaMs)} ms ${deltaMs < 0 ? '(early)' : '(late)'}` : '';
        switch (outcome) {
            case 'perfect': {
                this._perfect++;
                this._streak++;
                this._best = Math.max(this._best, this._streak);
                this.showStamp('PERFECT!', COL_PERFECT);
                this.spawnSparks(PLAYER_X - 40, ACTOR_Y, 16, COL_PERFECT, 520);
                this.burstAt(PLAYER_X - 40, ACTOR_Y, COL_PERFECT);
                if (this.bool('slowMo')) triggerHitStop(300, 0.25);
                if (this.bool('vignette')) {
                    this._overlayA = 0.75;
                    this._vignetteA = 1;
                }
                this.ctx.fx.zoomPunch(14);
                this._playerFlashA = 0.8;
                this._playerFlashColor.set(255, 240, 180, 255);
                playImpact();
                if (this.bool('counter')) {
                    this._phase = 'reflect';
                    this._orbX = PLAYER_X - 40;
                    this._orbY = ACTOR_Y;
                    this._orbSprite.color = COL_PERFECT;
                    this._phaseT = 0;
                } else {
                    this._orb.active = false;
                    this._phase = 'done';
                    this._phaseT = 0.5;
                }
                break;
            }
            case 'good':
                this._good++;
                this._streak++;
                this._best = Math.max(this._best, this._streak);
                this.showStamp('BLOCK', COL_GOOD);
                this.spawnSparks(PLAYER_X - 40, ACTOR_Y, 8, PALETTE.text, 320);
                this._playerKnockVel += 380;
                this.ctx.fx.addTrauma(0.15);
                playSlash();
                // Đạn bị gạt chéo lên rồi mờ dần
                this._phase = 'deflect';
                this._orbVx = 120;
                this._orbVy = 520;
                this._phaseT = 0;
                break;
            default:
                this._miss++;
                this._streak = 0;
                this.showStamp(outcome === 'early' ? 'TOO EARLY' : 'MISS', COL_MISS);
                if (outcome === 'early') {
                    // Bấm quá sớm: khóa parry, đòn vẫn sẽ trúng
                    this._resolved = true;
                    this._phase = this._phase === 'hold' ? 'hold' : 'flight';
                    this._deltaLabel.string = timing;
                    this.refreshStats();
                    return;
                }
                this.hitPlayer();
                break;
        }
        this._deltaLabel.string = timing;
        this.refreshStats();
    }

    private hitPlayer() {
        this._orb.active = false;
        this.spawnSparks(PLAYER_X - 30, ACTOR_Y, 10, COL_MISS, 360);
        this._playerFlashA = 1;
        this._playerFlashColor.set(255, 77, 94, 255);
        this._playerKnockVel += 600;
        this.ctx.fx.addTrauma(0.4);
        playImpact();
        this._phase = 'done';
        this._phaseT = 0.5;
    }

    private showStamp(text: string, color: Color) {
        this._stamp.string = text;
        this._stamp.color = color;
        this._stamp.node.active = true;
        this._stampT = 0;
    }

    private burstAt(x: number, y: number, color: Color) {
        this._burst.active = true;
        this._burst.setPosition(x, y, 0);
        this._burstSprite.color = color;
        this._burstT = 0;
    }

    private addTick(deltaMs: number, color: Color) {
        let tick: Tick;
        if (this._ticks.length >= MAX_TICKS) {
            tick = this._ticks.shift()!;
        } else {
            const sp = this.sprite('Tick', this._visual, 'tick', 0, BAR_Y, 6, 26);
            tick = { node: sp.node, sprite: sp, age: 0 };
            // Dưới vignette/flash overlay
            sp.node.setSiblingIndex(this._vignette.node.getSiblingIndex());
        }
        const clamped = Math.max(-BAR_RANGE_MS, Math.min(BAR_RANGE_MS, deltaMs));
        tick.node.setPosition((clamped / BAR_RANGE_MS) * (BAR_W / 2), BAR_Y, 0);
        tick.sprite.color = color;
        tick.age = 0;
        this._ticks.push(tick);
    }

    private spawnSparks(x: number, y: number, count: number, color: Color, speed: number) {
        for (let i = 0; i < count; i++) {
            if (this._sparks.length >= MAX_SPARKS) break;
            let node = this._sparkPool.get();
            let sp: Sprite;
            if (!node) {
                sp = this.sprite('Spark', this._visual, 'spark', 0, 0, 32, 8);
                node = sp.node;
            } else {
                node.setParent(this._visual);
                sp = node.getComponent(Sprite)!;
            }
            // Giữ overlay luôn trên cùng trong layer
            node.setSiblingIndex(this._vignette.node.getSiblingIndex());
            node.active = true;
            // Bắn về phía kẻ địch (trái) với độ tỏa rộng
            const ang = Math.PI + (Math.random() - 0.5) * 2.4;
            const v = speed * (0.4 + Math.random() * 0.8);
            node.setPosition(x, y, 0);
            node.angle = (ang * 180) / Math.PI;
            sp.color = color;
            this._sparks.push({ node, sprite: sp, x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, t: 0, life: 0.25 + Math.random() * 0.25 });
        }
    }

    // ------------------------------------------------------------------ Params / actions

    protected onParamChanged(key: string, _value: DemoParamValue): void {
        if (key === 'perfectWindow' || key === 'goodWindow') this.drawBar();
        if (key === 'autoParry' && !this.bool('autoParry')) this._botInputAt = -1;
    }

    protected onAction(id: string): void {
        if (id === 'attack' && (this._phase === 'gap' || this._phase === 'done')) this.enterPhase('windup');
    }

    protected onReplay(): void {
        this._perfect = this._good = this._miss = this._streak = 0;
        for (const t of this._ticks) if (t.node.isValid) t.node.destroy();
        this._ticks.length = 0;
        this._deltaLabel.string = '';
        this.refreshStats();
        this.enterPhase('windup');
    }

    public onPointerDown(_x: number, _y: number): void {
        this.input(false);
    }

    public getCodeSnippet(): string {
        return [
            '// Parry timing — Cocos Creator 3.7.3 (đo theo đồng hồ game, dt đã scale)',
            `const PERFECT_MS = ${fmtValue(this.num('perfectWindow'))};`,
            `const GOOD_MS = ${fmtValue(this.num('goodWindow'))};`,
            '',
            'onInput() {',
            '    const deltaMs = (this.time - this.impactTime) * 1000; // âm = sớm, dương = muộn',
            "    if (deltaMs < -GOOD_MS) return this.resolve('early');   // khóa parry đòn này",
            '    if (Math.abs(deltaMs) <= PERFECT_MS) {',
            this.bool('slowMo') ? '        triggerHitStop(300, 0.25); // slow-mo 0.3s thời gian thực' : '        // slow-mo tắt',
            '        this.ctx.fx.zoomPunch(14);',
            "        return this.resolve('perfect');",
            '    }',
            "    if (Math.abs(deltaMs) <= GOOD_MS) return this.resolve('good');",
            '}',
            '',
            '// update(dt): nếu chưa resolve và deltaMs > GOOD_MS → miss (bị trúng đòn)',
        ].join('\n');
    }

    // ------------------------------------------------------------------ Frame loop

    protected onUpdate(dt: number): void {
        this._time += dt;
        const t = this._time;

        // Bot parry
        if (this._botInputAt > 0 && t >= this._botInputAt) {
            this._botInputAt = -1;
            this.input(true);
        }

        switch (this._phase) {
            case 'gap':
            case 'done':
                this._phaseT -= dt;
                if (this._phaseT <= 0) this.enterPhase(this._phase === 'done' ? 'gap' : 'windup');
                break;
            case 'windup': {
                this._phaseT -= dt;
                const k = 1 - this._phaseT / (0.45 / this.num('tempo'));
                this._enemy.setScale(1 - 0.12 * k, 1 + 0.08 * k, 1);
                this._telegraph.node.setScale(1 + Math.sin(k * Math.PI * 4) * 0.15, 1 + Math.sin(k * Math.PI * 4) * 0.15, 1);
                if (this._phaseT <= 0) {
                    this._enemy.setScale(1.1, 0.92, 1);
                    this.enterPhase('flight');
                }
                break;
            }
            case 'flight': {
                const k = Math.min(1, (t - this._launchTime) / this._flightTime);
                const sx = ENEMY_X + 60;
                const ex = PLAYER_X - 40;
                this._orbX = sx + (ex - sx) * k;
                this._orbY = ACTOR_Y + Math.sin(k * Math.PI) * 50;
                if (k >= 1) this._phase = 'hold';
                this.updateTimingRing(t);
                break;
            }
            case 'hold': {
                // Đòn đang ép vào khiên: còn trong cửa sổ Good (muộn) thì vẫn parry được
                this._orbX = PLAYER_X - 40 + Math.sin(t * 80) * 2;
                this._orbY = ACTOR_Y;
                const lateMs = (t - this._impactTime) * 1000;
                if (lateMs > this.num('goodWindow') || this._resolved) {
                    if (!this._resolved) {
                        this.addTick(lateMs, COL_MISS);
                        this.resolve('miss', lateMs);
                    } else {
                        this.hitPlayer(); // đã bấm quá sớm
                    }
                }
                this.updateTimingRing(t);
                break;
            }
            case 'reflect': {
                this._phaseT += dt / 0.32;
                const k = Math.min(1, this._phaseT);
                const sx = PLAYER_X - 40;
                const ex = ENEMY_X + 40;
                this._orbX = sx + (ex - sx) * k;
                this._orbY = ACTOR_Y + Math.sin(k * Math.PI) * 30;
                if (k >= 1) {
                    this._orb.active = false;
                    this._enemyFlashA = 1;
                    this._enemyKnockVel -= 700;
                    this.spawnSparks(ENEMY_X + 40, ACTOR_Y, 10, COL_PERFECT, 300);
                    this.ctx.fx.addTrauma(0.35);
                    playImpact();
                    this._phase = 'done';
                    this._phaseT = 0.6;
                }
                break;
            }
            case 'deflect':
                this._phaseT += dt;
                this._orbVy -= 1400 * dt;
                this._orbX += this._orbVx * dt;
                this._orbY += this._orbVy * dt;
                this._tmpColor.set(255, 255, 255, Math.round(Math.max(0, 1 - this._phaseT / 0.5) * 255));
                this._orbSprite.color = this._tmpColor;
                if (this._phaseT > 0.5) {
                    this._orb.active = false;
                    this._phase = 'done';
                    this._phaseT = 0.3;
                }
                break;
        }
        if (this._orb.active) {
            this._orb.setPosition(this._orbX, this._orbY, 0);
            const pulse = 1 + Math.sin(t * 30) * 0.08;
            this._orb.setScale(pulse, pulse, 1);
        }
        if (this._phase !== 'windup') this._enemy.setScale(1, 1, 1);

        // Marker thanh timing theo delta hiện tại
        if (this._phase === 'flight' || this._phase === 'hold') {
            const deltaMs = (t - this._impactTime) * 1000;
            const c = Math.max(-BAR_RANGE_MS, Math.min(BAR_RANGE_MS, deltaMs));
            this._marker.active = true;
            this._marker.setPosition((c / BAR_RANGE_MS) * (BAR_W / 2), BAR_Y + 22, 0);
        } else {
            this._marker.active = false;
        }

        this.updateActors(dt);
        this.updateFx(dt);
    }

    private updateTimingRing(t: number) {
        const remain = Math.max(0, this._impactTime - t) / this._flightTime;
        const s = 0.75 + remain * 2.2;
        this._timingRing.setScale(s, s, 1);
        const near = 1 - Math.min(1, remain * 3);
        this._tmpColor.set(255, Math.round(255 - near * 41), Math.round(255 - near * 163), Math.round(120 + near * 135));
        this._timingRingSprite.color = this._tmpColor;
    }

    private updateActors(dt: number) {
        this._enemyKnockVel += (-240 * this._enemyKnock - 16 * this._enemyKnockVel) * dt;
        this._enemyKnock += this._enemyKnockVel * dt;
        this._enemy.setPosition(ENEMY_X + this._enemyKnock * 0.08, ACTOR_Y, 0);
        this._enemy.angle = this._enemyKnock * 0.03;
        this._playerKnockVel += (-240 * this._playerKnock - 16 * this._playerKnockVel) * dt;
        this._playerKnock += this._playerKnockVel * dt;
        this._player.setPosition(PLAYER_X + this._playerKnock * 0.06, ACTOR_Y, 0);
        this._player.angle = -this._playerKnock * 0.03;

        if (this._enemyFlashA > 0) {
            this._enemyFlashA = Math.max(0, this._enemyFlashA - dt * 5);
            this._tmpColor.set(255, 255, 255, Math.round(this._enemyFlashA * 255));
            this._enemyFlash.color = this._tmpColor;
        }
        if (this._playerFlashA > 0) {
            this._playerFlashA = Math.max(0, this._playerFlashA - dt * 4);
            const c = this._playerFlashColor;
            this._tmpColor.set(c.r, c.g, c.b, Math.round(this._playerFlashA * 255));
            this._playerFlash.color = this._tmpColor;
        }
    }

    private updateFx(dt: number) {
        if (this._burst.active) {
            this._burstT += dt / 0.4;
            if (this._burstT >= 1) this._burst.active = false;
            else {
                const s = 0.5 + this._burstT * 2.8;
                this._burst.setScale(s, s, 1);
                const c = this._burstSprite.color;
                this._tmpColor.set(c.r, c.g, c.b, Math.round((1 - this._burstT) * 255));
                this._burstSprite.color = this._tmpColor;
            }
        }
        if (this._overlayA > 0) {
            this._overlayA = Math.max(0, this._overlayA - dt * 4);
            this._tmpColor.set(255, 255, 255, Math.round(this._overlayA * 255));
            this._flashOverlay.color = this._tmpColor;
        }
        if (this._vignetteA > 0) {
            this._vignetteA = Math.max(0, this._vignetteA - dt * 1.6);
            this._tmpColor.set(255, 255, 255, Math.round(Math.min(1, this._vignetteA * 1.4) * 220));
            this._vignette.color = this._tmpColor;
        }
        if (this._stamp.node.active) {
            this._stampT += dt;
            const k = this._stampT;
            const s = k < 0.1 ? 2.2 - k * 12 : 1 + Math.max(0, 0.25 - (k - 0.1)) * 0.4;
            this._stamp.node.setScale(s, s, 1);
            this._stamp.node.setPosition(0, 120 + Math.min(k, 0.8) * 12, 0);
            if (k > 0.9) {
                const a = Math.max(0, 1 - (k - 0.9) / 0.3);
                const c = this._stamp.color;
                this._tmpColor.set(c.r, c.g, c.b, Math.round(a * 255));
                this._stamp.color = this._tmpColor;
                if (a <= 0) this._stamp.node.active = false;
            }
        }
        for (let i = this._sparks.length - 1; i >= 0; i--) {
            const s = this._sparks[i];
            s.t += dt;
            if (s.t >= s.life) {
                this._sparks.splice(i, 1);
                if (s.node.isValid) this._sparkPool.put(s.node);
                continue;
            }
            const drag = Math.exp(-5 * dt);
            s.vx *= drag;
            s.vy = s.vy * drag - 300 * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.node.setPosition(s.x, s.y, 0);
            const f = 1 - s.t / s.life;
            s.node.setScale(0.4 + f, 0.5 + f * 0.6, 1);
        }
        for (const tick of this._ticks) {
            tick.age += dt;
            const a = Math.max(60, 255 - tick.age * 40);
            const c = tick.sprite.color;
            if (c.a !== Math.round(a)) {
                this._tmpColor.set(c.r, c.g, c.b, Math.round(a));
                tick.sprite.color = this._tmpColor;
            }
        }
    }

    private refreshStats() {
        const total = this._perfect + this._good + this._miss;
        const acc = total > 0 ? Math.round(((this._perfect + this._good) / total) * 100) : 0;
        this._statsLabel.string = `PERFECT ${this._perfect}   ·   BLOCK ${this._good}   ·   MISS ${this._miss}   ·   streak ${this._streak} (best ${this._best})   ·   success ${acc}%`;
    }

    protected onExit(): void {
        this._sparks.length = 0;
        this._ticks.length = 0;
        this._atlas?.destroy();
        this._atlas = null;
    }
}

/** Box-Muller: phân phối chuẩn N(0, 1). */
function gaussian(): number {
    let u = 0;
    while (u === 0) u = Math.random();
    const v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

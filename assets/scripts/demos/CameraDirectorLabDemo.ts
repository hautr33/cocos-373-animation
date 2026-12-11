import { Color, Graphics, Label, Mask, math, Node, Sprite, UITransform } from 'cc';
import { damp } from '../core/AnimationUtils';
import { playImpact, playWhoosh } from '../core/SoundSynth';
import { BaseAnimationDemo, fmtValue } from '../hub/BaseAnimationDemo';
import { CanvasAtlas, roundRectPath } from '../hub/CanvasAtlas';
import { DemoContext, DemoMeta, DemoParamValue } from '../hub/DemoTypes';
import { makeGfx, makeLabel, makeNode, PALETTE } from '../hub/StageKit';

export const CAMERA_DIRECTOR_META: DemoMeta = {
    id: 'camera-director-lab',
    title: 'Camera Director & Cinema Wipes',
    category: 'camera-transitions',
    description:
        'Virtual 2D Camera kiểu Cinemachine: Smooth Follow + Look-Ahead + Deadzone, Multi-Target Framing tự tính zoom theo bounding box, Parallax 5 lớp, Directional Recoil Kick, Letterbox điện ảnh và 4 hiệu ứng Screen Wipe.',
    tags: ['Smooth Follow', 'Look-Ahead', 'Multi-Target', 'Parallax', 'Letterbox', 'Screen Wipe'],
    sourcePath: 'assets/scripts/demos/CameraDirectorLabDemo.ts',
    skillRef: '.agents/skills/cocos-373-procedural-motion/SKILL.md',
    params: [
        {
            type: 'select',
            key: 'mode',
            label: 'Camera Mode',
            value: 'follow-lookahead',
            group: 'Camera Mode',
            options: [
                { value: 'follow-lookahead', label: 'Follow + Look-Ahead' },
                { value: 'multi-target', label: 'Multi-Target Framing' },
                { value: 'boss-intro', label: 'Boss Intro Cutscene' },
            ],
        },
        {
            type: 'select',
            key: 'wipeStyle',
            label: 'Wipe Transition',
            value: 'iris',
            group: 'Transitions',
            options: [
                { value: 'iris', label: 'Iris Circle' },
                { value: 'diagonal', label: 'Diagonal Wipe' },
                { value: 'blinds', label: 'Cinema Blinds' },
                { value: 'diamond', label: 'Diamond Shutter' },
            ],
        },
        { type: 'action', key: 'trigger-wipe', label: 'Play Transition', style: 'primary', group: 'Transitions' },
        { type: 'action', key: 'recoil-kick', label: 'Directional Recoil', group: 'Camera Juice' },
        { type: 'slider', key: 'followDamp', label: 'Follow Damping', min: 1.5, max: 16, step: 0.5, value: 6, group: 'Rig Tuning' },
        {
            type: 'slider',
            key: 'lookAhead',
            label: 'Look-Ahead',
            min: 0,
            max: 180,
            step: 5,
            value: 95,
            unit: 'px',
            group: 'Rig Tuning',
            visibleWhen: { key: 'mode', values: ['follow-lookahead'] },
        },
        {
            type: 'slider',
            key: 'deadzone',
            label: 'Deadzone Box',
            min: 0,
            max: 120,
            step: 5,
            value: 48,
            unit: 'px',
            group: 'Rig Tuning',
            visibleWhen: { key: 'mode', values: ['follow-lookahead'] },
        },
        {
            type: 'slider',
            key: 'zoomPadding',
            label: 'Framing Padding',
            min: 80,
            max: 260,
            step: 10,
            value: 150,
            unit: 'px',
            group: 'Rig Tuning',
            visibleWhen: { key: 'mode', values: ['multi-target'] },
        },
        { type: 'toggle', key: 'letterbox', label: 'Cinema Letterbox', value: false, group: 'Overlays' },
        { type: 'toggle', key: 'showGuides', label: 'Show Rig Guides', value: true, group: 'Overlays' },
        { type: 'toggle', key: 'autoMove', label: 'Auto Patrol', value: true, group: 'Playback' },
    ],
};

const VIEW_W = 860;
const VIEW_H = 500;
const VIEW_Y = 12;
const LETTERBOX_H = 58;
const GROUND_Y = -145;
const BOSS_X = 480;
const BOSS_Y = -20;

interface ParallaxTile {
    node: Node;
    baseX: number;
    baseY: number;
    depth: number;
}

/**
 * Demo #9 — Camera, Transitions & Cinematics.
 * Virtual camera rig (WorldRig) bên trong viewport 860×500 dùng 1 CanvasAtlas + 2 Graphics (guides + wipe).
 */
export class CameraDirectorLabDemo extends BaseAnimationDemo {
    public readonly meta = CAMERA_DIRECTOR_META;

    private _atlas: CanvasAtlas | null = null;
    private _viewport!: Node;
    private _worldRig!: Node;
    private _parallaxLayer!: Node;
    private _actorLayer!: Node;
    private _worldGfx!: Graphics;
    private _guideGfx!: Graphics;
    private _wipeGfx!: Graphics;
    private _frameGfx!: Graphics;

    private _heroA!: Node;
    private _heroB!: Node;
    private _heroC!: Node;
    private _bossNode!: Node;
    private _topBar!: Node;
    private _botBar!: Node;
    private _topBarTr!: UITransform;
    private _botBarTr!: UITransform;
    private _bossBanner!: Label;
    private _hudLabel!: Label;

    private _tiles: ParallaxTile[] = [];
    private _time = 0;

    // Actor positions (world coords)
    private _ax = -180;
    private _ay = -20;
    private _avx = 0;
    private _avy = 0;
    private _bx = 90;
    private _by = 60;
    private _cx = 220;
    private _cy = -55;

    // Virtual camera state
    private _camX = -100;
    private _camY = 0;
    private _camZoom = 1;
    private _recoilX = 0;
    private _recoilY = 0;
    private _recoilVx = 0;
    private _recoilVy = 0;
    private _recoilAngle = 0;
    private _barHeight = 0;

    // Pointer steering
    private _pointerDown = false;
    private _pointerWorldX = 0;
    private _pointerWorldY = 0;

    // Cutscene & Wipe timers
    private _cutsceneT = 0;
    private _wipeT = -1; // >= 0 khi đang chạy transition
    private _wipeDuration = 1.15;
    private _hudAccum = 0;

    private _tmpColor = new Color();

    protected onEnter(_ctx: DemoContext): void {
        this.buildAtlas();

        // Viewport cắt gọn trong khung cinema 860×500
        this._viewport = makeNode('Viewport', this.root, 0, VIEW_Y);
        this._viewport.addComponent(UITransform).setContentSize(VIEW_W, VIEW_H);
        const mask = this._viewport.addComponent(Mask);
        mask.type = Mask.Type.GRAPHICS_RECT;

        // Nền trời sâu
        const sky = this.makeAtlasSprite('solid', this._viewport, 0, 0, VIEW_W + 4, VIEW_H + 4);
        sky.getComponent(Sprite)!.color = new Color(10, 15, 30, 255);

        this._parallaxLayer = makeNode('ParallaxLayer', this._viewport);
        this.buildParallax();

        this._worldRig = makeNode('WorldRig', this._viewport);
        this._worldGfx = makeGfx('WorldFloor', this._worldRig);
        this.drawWorldFloor();

        this._actorLayer = makeNode('Actors', this._worldRig);
        this._bossNode = this.makeAtlasSprite('boss', this._actorLayer, BOSS_X, BOSS_Y, 126, 126);
        this._heroC = this.makeAtlasSprite('heroC', this._actorLayer, this._cx, this._cy, 46, 46);
        this._heroB = this.makeAtlasSprite('heroB', this._actorLayer, this._bx, this._by, 46, 46);
        this._heroA = this.makeAtlasSprite('heroA', this._actorLayer, this._ax, this._ay, 56, 56);

        this._guideGfx = makeGfx('GuideOverlay', this._viewport);
        this._wipeGfx = makeGfx('WipeOverlay', this._viewport);

        // Cinema Letterbox bars (đỉnh & đáy viewport)
        this._topBar = this.makeAtlasSprite('solid', this._viewport, 0, VIEW_H * 0.5, VIEW_W + 6, 1);
        this._topBarTr = this._topBar.getComponent(UITransform)!;
        this._topBarTr.setAnchorPoint(0.5, 1);
        this._topBar.getComponent(Sprite)!.color = new Color(3, 5, 10, 255);

        this._botBar = this.makeAtlasSprite('solid', this._viewport, 0, -VIEW_H * 0.5, VIEW_W + 6, 1);
        this._botBarTr = this._botBar.getComponent(UITransform)!;
        this._botBarTr.setAnchorPoint(0.5, 0);
        this._botBar.getComponent(Sprite)!.color = new Color(3, 5, 10, 255);

        this._bossBanner = makeLabel(this._viewport, 'OVERLORD MK-IV  //  SECTOR BOSS', 22, PALETTE.red, 0, 138, {
            bold: true,
            dynamic: true,
        });
        this._bossBanner.node.setScale(0.01, 0.01, 1);

        // Khung viền ngoài viewport (vẽ trên root để không bị Mask cắt)
        this._frameGfx = makeGfx('CinemaFrame', this.root, 0, VIEW_Y);
        this._frameGfx.strokeColor = PALETTE.panelStroke;
        this._frameGfx.lineWidth = 2;
        this._frameGfx.rect(-VIEW_W * 0.5, -VIEW_H * 0.5, VIEW_W, VIEW_H);
        this._frameGfx.stroke();

        this._hudLabel = makeLabel(
            this.root,
            'CAM (0, 0) · ZOOM 1.00x · Drag on stage to steer Hero',
            13,
            PALETTE.textDim,
            0,
            -272,
            { dynamic: true }
        );

        this.resetState();
    }

    private buildAtlas(): void {
        this._atlas = new CanvasAtlas([
            {
                name: 'solid',
                w: 32,
                h: 32,
                draw(c, w, h) {
                    c.fillStyle = '#ffffff';
                    c.fillRect(0, 0, w, h);
                },
            },
            {
                name: 'stars',
                w: 240,
                h: 130,
                draw(c, w, h) {
                    const g = c.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, 90);
                    g.addColorStop(0, 'rgba(46,230,255,0.12)');
                    g.addColorStop(1, 'rgba(46,230,255,0)');
                    c.fillStyle = g;
                    c.fillRect(0, 0, w, h);
                    const pts = [
                        [18, 22, 1.5], [52, 85, 2], [95, 34, 1.4], [138, 62, 2.2], [176, 20, 1.5],
                        [212, 92, 1.8], [32, 110, 1.4], [116, 108, 1.6], [190, 48, 2.1], [228, 30, 1.3],
                    ];
                    c.fillStyle = 'rgba(220,245,255,0.75)';
                    for (const [px, py, pr] of pts) {
                        c.beginPath();
                        c.arc(px, py, pr, 0, Math.PI * 2);
                        c.fill();
                    }
                },
            },
            {
                name: 'mountain',
                w: 320,
                h: 140,
                draw(c, w, h) {
                    const g = c.createLinearGradient(0, 0, 0, h);
                    g.addColorStop(0, '#1e2c52');
                    g.addColorStop(1, '#0c1326');
                    c.fillStyle = g;
                    c.beginPath();
                    c.moveTo(0, h);
                    c.lineTo(42, 46);
                    c.lineTo(95, 88);
                    c.lineTo(165, 16);
                    c.lineTo(232, 74);
                    c.lineTo(280, 36);
                    c.lineTo(w, h);
                    c.closePath();
                    c.fill();
                    c.strokeStyle = 'rgba(96,165,250,0.35)';
                    c.lineWidth = 2;
                    c.stroke();
                },
            },
            {
                name: 'city',
                w: 280,
                h: 120,
                draw(c, w, h) {
                    const towers = [
                        [10, 44, 38], [54, 18, 44], [104, 56, 36], [148, 28, 52], [208, 40, 42],
                    ];
                    for (const [tx, ty, tw] of towers) {
                        c.fillStyle = '#141f3d';
                        c.fillRect(tx, ty, tw, h - ty);
                        c.strokeStyle = 'rgba(155,123,255,0.35)';
                        c.lineWidth = 1.5;
                        c.strokeRect(tx, ty, tw, h - ty);
                        c.fillStyle = 'rgba(46,230,255,0.45)';
                        for (let wy = ty + 10; wy < h - 14; wy += 14) {
                            c.fillRect(tx + 7, wy, tw - 14, 4);
                        }
                    }
                },
            },
            {
                name: 'pillar',
                w: 44,
                h: 130,
                draw(c, w, h) {
                    roundRectPath(c, 8, 12, w - 16, h - 18, 6);
                    c.fillStyle = '#1b2b52';
                    c.fill();
                    c.strokeStyle = '#38bdf8';
                    c.lineWidth = 2;
                    c.stroke();
                    c.fillStyle = 'rgba(46,230,255,0.6)';
                    c.fillRect(19, 24, 6, h - 42);
                },
            },
            {
                name: 'heroA',
                w: 56,
                h: 56,
                draw(c, w, h) {
                    const cx = w * 0.5;
                    const cy = h * 0.5;
                    const g = c.createRadialGradient(cx, cy, 4, cx, cy, 26);
                    g.addColorStop(0, 'rgba(46,230,255,0.45)');
                    g.addColorStop(1, 'rgba(46,230,255,0)');
                    c.fillStyle = g;
                    c.beginPath();
                    c.arc(cx, cy, 26, 0, Math.PI * 2);
                    c.fill();

                    c.beginPath();
                    c.moveTo(w - 6, cy);
                    c.lineTo(12, 10);
                    c.lineTo(20, cy);
                    c.lineTo(12, h - 10);
                    c.closePath();
                    c.fillStyle = '#2ee6ff';
                    c.fill();
                    c.strokeStyle = '#ffffff';
                    c.lineWidth = 2;
                    c.stroke();
                },
            },
            {
                name: 'heroB',
                w: 46,
                h: 46,
                draw(c, w, h) {
                    c.beginPath();
                    c.arc(w * 0.5, h * 0.5, 16, 0, Math.PI * 2);
                    c.fillStyle = '#ff5c9a';
                    c.fill();
                    c.strokeStyle = '#ffd1e3';
                    c.lineWidth = 2.5;
                    c.stroke();
                    c.fillStyle = '#ffffff';
                    c.beginPath();
                    c.arc(w * 0.5 + 4, h * 0.5, 5, 0, Math.PI * 2);
                    c.fill();
                },
            },
            {
                name: 'heroC',
                w: 46,
                h: 46,
                draw(c, w, h) {
                    c.save();
                    c.translate(w * 0.5, h * 0.5);
                    c.rotate(Math.PI * 0.25);
                    roundRectPath(c, -13, -13, 26, 26, 5);
                    c.fillStyle = '#ffd65c';
                    c.fill();
                    c.strokeStyle = '#fff3c4';
                    c.lineWidth = 2.5;
                    c.stroke();
                    c.restore();
                },
            },
            {
                name: 'boss',
                w: 120,
                h: 120,
                draw(c, w, h) {
                    const cx = w * 0.5;
                    const cy = h * 0.5;
                    const g = c.createRadialGradient(cx, cy, 8, cx, cy, 56);
                    g.addColorStop(0, 'rgba(255,77,94,0.85)');
                    g.addColorStop(0.55, 'rgba(255,77,94,0.25)');
                    g.addColorStop(1, 'rgba(255,77,94,0)');
                    c.fillStyle = g;
                    c.beginPath();
                    c.arc(cx, cy, 56, 0, Math.PI * 2);
                    c.fill();

                    c.strokeStyle = '#ff4d5e';
                    c.lineWidth = 4;
                    c.beginPath();
                    c.arc(cx, cy, 38, 0, Math.PI * 2);
                    c.stroke();

                    c.beginPath();
                    for (let i = 0; i < 6; i++) {
                        const a = (i * Math.PI) / 3;
                        const px = cx + Math.cos(a) * 26;
                        const py = cy + Math.sin(a) * 26;
                        if (i === 0) c.moveTo(px, py);
                        else c.lineTo(px, py);
                    }
                    c.closePath();
                    c.fillStyle = '#471019';
                    c.fill();
                    c.strokeStyle = '#ffd65c';
                    c.lineWidth = 2.5;
                    c.stroke();

                    c.fillStyle = '#ff9a3c';
                    c.beginPath();
                    c.arc(cx, cy, 10, 0, Math.PI * 2);
                    c.fill();
                },
            },
        ]);
    }

    private makeAtlasSprite(name: string, parent: Node, x: number, y: number, w: number, h: number): Node {
        const n = makeNode(name, parent, x, y);
        n.addComponent(UITransform).setContentSize(w, h);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = this._atlas?.get(name) ?? null;
        return n;
    }

    private buildParallax(): void {
        this._tiles.length = 0;
        // Layer 1 (0.15x): Stars
        for (let i = -2; i <= 2; i++) {
            this._tiles.push({
                node: this.makeAtlasSprite('stars', this._parallaxLayer, i * 240, 120, 240, 130),
                baseX: i * 240,
                baseY: 120,
                depth: 0.15,
            });
        }
        // Layer 2 (0.32x): Mountains
        for (let i = -2; i <= 2; i++) {
            this._tiles.push({
                node: this.makeAtlasSprite('mountain', this._parallaxLayer, i * 310, GROUND_Y + 62, 320, 140),
                baseX: i * 310,
                baseY: GROUND_Y + 62,
                depth: 0.32,
            });
        }
        // Layer 3 (0.55x): City silhouettes
        for (let i = -2; i <= 3; i++) {
            this._tiles.push({
                node: this.makeAtlasSprite('city', this._parallaxLayer, i * 270, GROUND_Y + 46, 280, 120),
                baseX: i * 270,
                baseY: GROUND_Y + 46,
                depth: 0.55,
            });
        }
        // Layer 4 (0.82x): Floating crystal pillars
        for (let i = -3; i <= 4; i++) {
            const px = i * 210 + 40;
            const py = GROUND_Y + 66;
            this._tiles.push({
                node: this.makeAtlasSprite('pillar', this._parallaxLayer, px, py, 36, 110),
                baseX: px,
                baseY: py,
                depth: 0.82,
            });
        }
    }

    private drawWorldFloor(): void {
        const g = this._worldGfx;
        g.clear();
        // Mặt sàn nền thế giới (-900..1100)
        g.fillColor = this._tmpColor.set(16, 24, 46, 240);
        g.rect(-1000, GROUND_Y - 180, 2200, 180);
        g.fill();

        g.strokeColor = this._tmpColor.set(46, 230, 255, 160);
        g.lineWidth = 2;
        g.moveTo(-1000, GROUND_Y);
        g.lineTo(1200, GROUND_Y);
        g.stroke();

        // Vạch chia khoảng cách trên mặt đất để cảm nhận rõ tốc độ camera & zoom
        g.strokeColor = this._tmpColor.set(56, 86, 140, 130);
        g.lineWidth = 1.5;
        for (let x = -960; x <= 1160; x += 80) {
            g.moveTo(x, GROUND_Y);
            g.lineTo(x, GROUND_Y - 22);
            g.moveTo(x, GROUND_Y - 180);
            g.lineTo(x + 60, GROUND_Y);
        }
        g.stroke();
    }

    private resetState(): void {
        this._time = 0;
        this._ax = -200;
        this._ay = -20;
        this._avx = 0;
        this._avy = 0;
        this._bx = 60;
        this._by = 55;
        this._cx = 160;
        this._cy = -60;
        this._camX = -140;
        this._camY = 0;
        this._camZoom = 1;
        this._recoilX = 0;
        this._recoilY = 0;
        this._recoilVx = 0;
        this._recoilVy = 0;
        this._recoilAngle = 0;
        this._cutsceneT = 0;
        this._bossBanner.node.setScale(0.01, 0.01, 1);
    }

    protected onParamChanged(key: string, _value: DemoParamValue): void {
        if (key === 'mode') {
            this._cutsceneT = 0;
            this._bossBanner.node.setScale(0.01, 0.01, 1);
            if (this.str('mode') === 'boss-intro') {
                this._ax = -240;
                this._ay = -30;
                this._camX = this._ax;
                this._camY = this._ay;
                this._camZoom = 1.0;
                playWhoosh();
            }
        }
    }

    protected onAction(actionId: string): void {
        if (actionId === 'trigger-wipe') {
            this._wipeT = 0;
            playWhoosh();
        } else if (actionId === 'recoil-kick') {
            const ang = Math.atan2(this._avy || 0.25, this._avx || 1);
            // Giật ngược hướng bắn + đẩy camera nhẹ
            this._recoilVx -= Math.cos(ang) * 420;
            this._recoilVy -= Math.sin(ang) * 300;
            this._recoilAngle = (Math.random() > 0.5 ? 1 : -1) * 2.4;
            this.ctx.fx.addTrauma(0.28);
            this.ctx.fx.zoomPunch(14);
            playImpact();
        }
    }

    protected onReplay(): void {
        this.resetState();
        this._wipeT = 0;
        playWhoosh();
    }

    public onPointerDown(x: number, y: number): void {
        this._pointerDown = true;
        this.updatePointerWorld(x, y);
    }

    public onPointerMove(x: number, y: number, isDown: boolean): void {
        this._pointerDown = isDown;
        if (isDown) this.updatePointerWorld(x, y);
    }

    public onPointerUp(_x: number, _y: number): void {
        this._pointerDown = false;
    }

    private updatePointerWorld(stageX: number, stageY: number): void {
        const z = Math.max(0.4, this._camZoom);
        this._pointerWorldX = math.clamp(this._camX + stageX / z, -520, 560);
        this._pointerWorldY = math.clamp(this._camY + (stageY - VIEW_Y) / z, GROUND_Y + 34, 180);
    }

    protected onUpdate(dt: number): void {
        this._time += dt;
        const mode = this.str('mode');
        const followDamp = this.num('followDamp');

        // 1. Cập nhật vị trí nhân vật theo chế độ
        const prevAx = this._ax;
        const prevAy = this._ay;
        if (mode === 'boss-intro') {
            this._ax = damp(this._ax, -240, 5, dt);
            this._ay = damp(this._ay, -28 + Math.sin(this._time * 3.2) * 8, 5, dt);
        } else if (this._pointerDown) {
            this._ax = damp(this._ax, this._pointerWorldX, 8, dt);
            this._ay = damp(this._ay, this._pointerWorldY, 8, dt);
        } else if (this.bool('autoMove')) {
            const speed = mode === 'multi-target' ? 0.85 : 1.05;
            const tx = Math.sin(this._time * speed) * 280;
            const ty = -10 + Math.sin(this._time * speed * 2) * 78;
            this._ax = damp(this._ax, tx, 6.5, dt);
            this._ay = damp(this._ay, ty, 6.5, dt);
        }
        if (dt > 1e-5) {
            this._avx = (this._ax - prevAx) / dt;
            this._avy = (this._ay - prevAy) / dt;
        }

        // B & C bay hỗ trợ
        this._bx = damp(this._bx, Math.cos(this._time * 0.9 + 1.4) * 210, 4, dt);
        this._by = damp(this._by, 48 + Math.sin(this._time * 1.6) * 85, 4, dt);
        this._cx = damp(this._cx, Math.sin(this._time * 0.65 - 0.8) * 260, 4, dt);
        this._cy = damp(this._cy, -55 + Math.cos(this._time * 1.3) * 65, 4, dt);

        this._heroA.setPosition(this._ax, this._ay, 0);
        if (this._avx * this._avx + this._avy * this._avy > 25) {
            this._heroA.angle = Math.atan2(this._avy, this._avx) * (180 / Math.PI);
        }
        this._heroB.setPosition(this._bx, this._by, 0);
        this._heroC.setPosition(this._cx, this._cy, 0);
        this._bossNode.setPosition(BOSS_X, BOSS_Y + Math.sin(this._time * 2.2) * 10, 0);
        this._bossNode.angle = this._time * 22;

        const showExtras = mode === 'multi-target';
        this._heroB.active = showExtras;
        this._heroC.active = showExtras;
        this._bossNode.active = mode === 'boss-intro';

        // 2. Tính target camera & zoom
        let targetX = this._camX;
        let targetY = this._camY;
        let targetZoom = 1.0;
        let deadTargetX = this._ax;
        let deadTargetY = this._ay;
        let wantLetterbox = this.bool('letterbox');

        if (mode === 'follow-lookahead') {
            const laDist = this.num('lookAhead');
            const vMag = Math.hypot(this._avx, this._avy);
            const laScale = Math.min(1, vMag / 260);
            const lx = vMag > 5 ? (this._avx / vMag) * laDist * laScale : 0;
            const ly = vMag > 5 ? (this._avy / vMag) * laDist * 0.65 * laScale : 0;
            deadTargetX = this._ax + lx;
            deadTargetY = this._ay + ly;

            const dz = this.num('deadzone');
            if (deadTargetX > this._camX + dz) targetX = deadTargetX - dz;
            else if (deadTargetX < this._camX - dz) targetX = deadTargetX + dz;

            if (deadTargetY > this._camY + dz * 0.7) targetY = deadTargetY - dz * 0.7;
            else if (deadTargetY < this._camY - dz * 0.7) targetY = deadTargetY + dz * 0.7;

            targetX = math.clamp(targetX, -280, 280);
            targetY = math.clamp(targetY, -75, 115);
            targetZoom = 1.02 - laScale * 0.06;
        } else if (mode === 'multi-target') {
            const minX = Math.min(this._ax, this._bx, this._cx);
            const maxX = Math.max(this._ax, this._bx, this._cx);
            const minY = Math.min(this._ay, this._by, this._cy);
            const maxY = Math.max(this._ay, this._by, this._cy);
            targetX = (minX + maxX) * 0.5;
            targetY = (minY + maxY) * 0.5;

            const pad = this.num('zoomPadding');
            const spanX = Math.max(180, maxX - minX + pad * 2);
            const spanY = Math.max(140, maxY - minY + pad * 1.45);
            targetZoom = math.clamp(Math.min(VIEW_W / spanX, VIEW_H / spanY), 0.58, 1.32);
        } else {
            // boss-intro cutscene timeline (5.2s vòng lặp)
            this._cutsceneT += dt;
            if (this._cutsceneT > 5.2) {
                this._cutsceneT = 0;
                playWhoosh();
            }
            const t = this._cutsceneT;
            wantLetterbox = wantLetterbox || t < 4.4;
            if (t < 1.0) {
                targetX = -160;
                targetY = -20;
                targetZoom = 1.05;
            } else if (t < 3.6) {
                targetX = BOSS_X - 40;
                targetY = BOSS_Y + 8;
                targetZoom = 1.34;
            } else {
                targetX = -140;
                targetY = -10;
                targetZoom = 1.0;
            }
            const showTitle = t > 1.35 && t < 3.35;
            const bs = damp(this._bossBanner.node.scale.x, showTitle ? 1 : 0.01, 12, dt);
            this._bossBanner.node.setScale(bs, bs, 1);
            this._bossBanner.node.active = bs > 0.04;
        }
        if (mode !== 'boss-intro') {
            this._bossBanner.node.active = false;
        }

        // Damped camera follow + spring recoil kick
        this._camX = damp(this._camX, targetX, followDamp, dt);
        this._camY = damp(this._camY, targetY, followDamp, dt);
        this._camZoom = damp(this._camZoom, targetZoom, Math.max(2, followDamp * 0.7), dt);

        this._recoilVx = damp(this._recoilVx, -this._recoilX * 14, 14, dt);
        this._recoilVy = damp(this._recoilVy, -this._recoilY * 14, 14, dt);
        this._recoilX = damp(this._recoilX + this._recoilVx * dt, 0, 9, dt);
        this._recoilY = damp(this._recoilY + this._recoilVy * dt, 0, 9, dt);
        this._recoilAngle = damp(this._recoilAngle, 0, 10, dt);

        const renderCamX = this._camX + this._recoilX;
        const renderCamY = this._camY + this._recoilY;

        this._worldRig.setScale(this._camZoom, this._camZoom, 1);
        this._worldRig.setPosition(-renderCamX * this._camZoom, -renderCamY * this._camZoom, 0);
        this._worldRig.angle = this._recoilAngle;

        // 3. Parallax 5 lớp (tỉ lệ theo chiều sâu)
        for (let i = 0; i < this._tiles.length; i++) {
            const tile = this._tiles[i];
            const px = tile.baseX - renderCamX * tile.depth;
            const py = tile.baseY - renderCamY * (tile.depth * 0.55);
            const pScale = 1 + (this._camZoom - 1) * tile.depth;
            tile.node.setPosition(px * pScale, py * pScale, 0);
            tile.node.setScale(pScale, pScale, 1);
        }

        // 4. Letterbox điện ảnh
        this._barHeight = damp(this._barHeight, wantLetterbox ? LETTERBOX_H : 0, 10, dt);
        const bh = Math.max(0.5, this._barHeight);
        if (Math.abs(bh - this._topBarTr.height) > 0.01) {
            this._topBarTr.setContentSize(VIEW_W + 6, bh);
            this._botBarTr.setContentSize(VIEW_W + 6, bh);
        }
        this._topBar.active = this._barHeight > 0.6;
        this._botBar.active = this._barHeight > 0.6;

        // 5. Vẽ Rig Guides & Screen Wipe
        this.drawGuides(mode, deadTargetX, deadTargetY, renderCamX, renderCamY);
        this.updateWipe(dt);

        // 6. Telemetry HUD (cập nhật ~12 Hz để tiết kiệm string alloc)
        this._hudAccum += dt;
        if (this._hudAccum >= 0.08) {
            this._hudAccum = 0;
            this._hudLabel.string = `CAM (${Math.round(renderCamX)}, ${Math.round(renderCamY)}) · ZOOM ${this._camZoom.toFixed(2)}x · MODE: ${mode.toUpperCase()}`;
        }
    }

    private drawGuides(mode: string, lookX: number, lookY: number, camX: number, camY: number): void {
        const g = this._guideGfx;
        g.clear();
        if (!this.bool('showGuides')) return;

        const z = this._camZoom;
        // Tâm khung ngắm camera
        g.strokeColor = this._tmpColor.set(255, 255, 255, 75);
        g.lineWidth = 1.5;
        g.moveTo(-14, 0);
        g.lineTo(14, 0);
        g.moveTo(0, -14);
        g.lineTo(0, 14);
        g.stroke();

        if (mode === 'follow-lookahead') {
            const dz = this.num('deadzone') * z;
            const dzy = dz * 0.7;
            if (dz > 2) {
                g.strokeColor = this._tmpColor.set(96, 165, 250, 160);
                g.lineWidth = 1.5;
                g.rect(-dz, -dzy, dz * 2, dzy * 2);
                g.stroke();
            }
            // Tia look-ahead từ Hero A tới điểm ngắm
            const hx = (this._ax - camX) * z;
            const hy = (this._ay - camY) * z;
            const lx = (lookX - camX) * z;
            const ly = (lookY - camY) * z;
            g.strokeColor = this._tmpColor.set(255, 214, 92, 210);
            g.lineWidth = 2;
            g.moveTo(hx, hy);
            g.lineTo(lx, ly);
            g.stroke();
            g.fillColor = PALETTE.yellow;
            g.circle(lx, ly, 4.5);
            g.fill();
        } else if (mode === 'multi-target') {
            const minX = (Math.min(this._ax, this._bx, this._cx) - camX) * z;
            const maxX = (Math.max(this._ax, this._bx, this._cx) - camX) * z;
            const minY = (Math.min(this._ay, this._by, this._cy) - camY) * z;
            const maxY = (Math.max(this._ay, this._by, this._cy) - camY) * z;
            g.strokeColor = this._tmpColor.set(75, 227, 154, 185);
            g.lineWidth = 1.8;
            g.rect(minX - 24, minY - 24, maxX - minX + 48, maxY - minY + 48);
            g.stroke();
        }
    }

    private updateWipe(dt: number): void {
        const g = this._wipeGfx;
        g.clear();
        if (this._wipeT < 0) return;

        this._wipeT += dt;
        const p = this._wipeT / this._wipeDuration;
        if (p >= 1) {
            this._wipeT = -1;
            return;
        }
        // 0 → 1 (đóng kín) ở p=0.45, giữ 0.1, rồi 1 → 0 (mở ra)
        let closeAmt = 0;
        if (p < 0.45) closeAmt = math.clamp01(p / 0.45);
        else if (p < 0.55) closeAmt = 1;
        else closeAmt = 1 - math.clamp01((p - 0.55) / 0.45);
        // Smoothstep
        closeAmt = closeAmt * closeAmt * (3 - 2 * closeAmt);

        const style = this.str('wipeStyle');
        const hw = VIEW_W * 0.5 + 4;
        const hh = VIEW_H * 0.5 + 4;
        g.fillColor = this._tmpColor.set(5, 8, 16, 250);

        if (style === 'iris') {
            const maxR = Math.hypot(hw, hh) + 12;
            const innerR = Math.max(0, maxR * (1 - closeAmt));
            if (innerR <= 2) {
                g.rect(-hw, -hh, hw * 2, hh * 2);
                g.fill();
            } else {
                const segs = 48;
                for (let i = 0; i < segs; i++) {
                    const a0 = (i / segs) * Math.PI * 2;
                    const a1 = ((i + 1) / segs) * Math.PI * 2;
                    const c0 = Math.cos(a0);
                    const s0 = Math.sin(a0);
                    const c1 = Math.cos(a1);
                    const s1 = Math.sin(a1);
                    g.moveTo(c0 * innerR, s0 * innerR);
                    g.lineTo(c0 * maxR, s0 * maxR);
                    g.lineTo(c1 * maxR, s1 * maxR);
                    g.lineTo(c1 * innerR, s1 * innerR);
                    g.close();
                }
                g.fill();
            }
        } else if (style === 'diagonal') {
            const skew = 220;
            const span = (hw + skew) * 2 * closeAmt;
            const left = -hw - skew;
            g.moveTo(left, -hh);
            g.lineTo(left + span, -hh);
            g.lineTo(left + span + skew, hh);
            g.lineTo(left + skew, hh);
            g.close();
            g.fill();
        } else if (style === 'blinds') {
            const rows = 8;
            const rowH = (hh * 2) / rows;
            for (let i = 0; i < rows; i++) {
                const y = -hh + i * rowH;
                const h = rowH * closeAmt + 0.5;
                g.rect(-hw, y, hw * 2, h);
            }
            g.fill();
        } else {
            // diamond grid 6x4
            const cols = 6;
            const rows = 4;
            const cw = (hw * 2) / cols;
            const ch = (hh * 2) / rows;
            const rx = cw * 0.55 * closeAmt;
            const ry = ch * 0.55 * closeAmt;
            if (rx > 0.5) {
                for (let r = 0; r < rows; r++) {
                    for (let c = 0; c < cols; c++) {
                        const cx = -hw + (c + 0.5) * cw;
                        const cy = -hh + (r + 0.5) * ch;
                        g.moveTo(cx, cy + ry);
                        g.lineTo(cx + rx, cy);
                        g.lineTo(cx, cy - ry);
                        g.lineTo(cx - rx, cy);
                        g.close();
                    }
                }
                g.fill();
            }
        }
    }

    public getCodeSnippet(): string {
        return [
            `// ${this.meta.title} — Cocos Creator 3.7.3 (Zero-GC Camera Rig)`,
            `import { math } from 'cc';`,
            `import { damp } from './AnimationUtils';`,
            ``,
            `const followDamp = ${fmtValue(this.num('followDamp'))};`,
            `const lookAhead = ${fmtValue(this.num('lookAhead'))};`,
            `const deadzone = ${fmtValue(this.num('deadzone'))};`,
            `const zoomPadding = ${fmtValue(this.num('zoomPadding'))};`,
            ``,
            `// 1. Follow + Look-Ahead + Deadzone`,
            `const targetLookX = actor.x + dirX * lookAhead;`,
            `let camTargetX = camX;`,
            `if (targetLookX > camX + deadzone) camTargetX = targetLookX - deadzone;`,
            `else if (targetLookX < camX - deadzone) camTargetX = targetLookX + deadzone;`,
            `camX = damp(camX, camTargetX, followDamp, dt);`,
            ``,
            `// 2. Multi-Target Framing (Bounding Box Zoom)`,
            `const spanX = Math.max(180, maxX - minX + zoomPadding * 2);`,
            `const targetZoom = math.clamp(VIEW_W / spanX, 0.58, 1.32);`,
            `camZoom = damp(camZoom, targetZoom, followDamp * 0.7, dt);`,
        ].join('\n');
    }

    protected onExit(): void {
        this._tiles.length = 0;
        this._atlas?.destroy();
        this._atlas = null;
    }
}

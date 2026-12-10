import {
    _decorator,
    Camera,
    Color,
    Component,
    EventTouch,
    Graphics,
    Label,
    math,
    Node,
    NodePool,
    Tween,
    tween,
    UIOpacity,
    UITransform,
    Vec3,
} from 'cc';
import {
    cancelHitStop,
    damp,
    SecondOrderDynamicsVec3,
    stopTrackedProxyTween,
    triggerHitStop,
    tweenNumber,
    tweenPunchScale,
    tweenQuadraticBezier,
    uiPopIn,
    uiSquashStretch,
} from '../core/AnimationUtils';

const { ccclass } = _decorator;

interface VerletNode {
    x: number;
    y: number;
    oldX: number;
    oldY: number;
}

interface SparkItem {
    node: Node;
    opacity: UIOpacity;
    vx: number;
    vy: number;
    rotSpeed: number;
    life: number;
    maxLife: number;
}

interface ShockwaveRing {
    x: number;
    y: number;
    radius: number;
    maxRadius: number;
    life: number;
    maxLife: number;
    color: Color;
}

interface SlashSample {
    x: number;
    y: number;
    age: number;
}

/**
 * Animation Showcase #01: "Cyber Dash & Impact Juice"
 * Phối hợp 100% bằng code trên Cocos Creator 3.7.3:
 * - Bezier Dash + Anticipation + Velocity Squash & Lean
 * - Verlet Flowing Cape (8 đốt)
 * - Second-Order Spring Companion Orb (f=3.2, z=0.45, r=0.2)
 * - Pooled Ghost Trail + Tapered Ribbon Slash + Shockwave Ring
 * - 50ms Hit-Stop + Trauma Camera Shake + Zoom Punch + Pooled Sparks & Crit Text
 */
@ccclass('FirstAnimationDemo')
export class FirstAnimationDemo extends Component {
    private _canvasTrans: UITransform | null = null;
    private _camera: Camera | null = null;
    private _cameraNode: Node | null = null;
    private _cameraBasePos = new Vec3(0, 0, 1000);
    private _prevOrthoOffset = 0;
    private _orthoOffset = 0;

    // Layer & Actors
    private _arenaBgGfx!: Graphics;
    private _shockwaveGfx!: Graphics;
    private _slashGfx!: Graphics;
    private _capeGfx!: Graphics;
    private _heroRoot!: Node;
    private _heroVisual!: Node;
    private _orbNode!: Node;

    // HUD
    private _headerNode!: Node;
    private _comboLabel!: Label;
    private _statusLabel!: Label;
    private _autoBtnLabel!: Label;
    private _comboCount = 0;
    private _autoDemo = true;
    private _autoTimer = 1.6;

    // Dash & Motion State
    private _isDashing = false;
    private _dashDirection = 1;
    private _lastHeroPos = new Vec3();
    private _heroScale = new Vec3(1, 1, 1);
    private _heroAngle = 0;
    private _ghostSpawnTimer = 0;
    private _elapsed = 0;

    // Procedural Subsystems
    private _orbSpring!: SecondOrderDynamicsVec3;
    private _orbTarget = new Vec3();
    private _capePoints: VerletNode[] = [];
    private _slashSamples: SlashSample[] = [];
    private _leftPts: { x: number; y: number }[] = [];
    private _rightPts: { x: number; y: number }[] = [];
    private _shockwaves: ShockwaveRing[] = [];
    private _sparks: SparkItem[] = [];

    // Pools
    private _ghostPool = new NodePool();
    private _activeGhosts = new Set<Node>();
    private _sparkPool = new NodePool();
    private _floatTextPool = new NodePool();
    private _activeFloatTexts = new Set<Node>();

    // Camera Trauma
    private _trauma = 0;
    private _shakeTime = 0;

    // Reusable Temp Vectors (Zero-GC in update)
    private _tmpVec3 = new Vec3();
    private _tmpStart = new Vec3();
    private _tmpCtrl = new Vec3();
    private _tmpEnd = new Vec3();
    private _tmpUiLoc = new Vec3();

    onLoad() {
        this._canvasTrans = this.node.getComponent(UITransform);
        const camNode = this.node.getChildByName('Camera');
        if (camNode) {
            this._cameraNode = camNode;
            this._cameraBasePos.set(camNode.position);
            this._camera = camNode.getComponent(Camera);
        }

        this.buildSceneHierarchy();
        this.initCape();
        this._orbSpring = new SecondOrderDynamicsVec3(3.2, 0.45, 0.2, new Vec3(-70, 50, 0));
        this._lastHeroPos.set(this._heroRoot.position);

        this.node.on(Node.EventType.TOUCH_END, this.onArenaTouch, this);
    }

    start() {
        uiPopIn(this._headerNode, 0.42);
        this.scheduleOnce(() => {
            if (this.isValid) {
                this.triggerDashStrike(160, 40);
            }
        }, 0.6);
    }

    private buildSceneHierarchy() {
        // 1. Arena background grid & glowing center ring
        const bgNode = this.createNode('ArenaBG', this.node);
        this._arenaBgGfx = bgNode.addComponent(Graphics);
        this.drawArenaBackground();

        // 2. Shockwave & Ribbon Slash layers
        const shockNode = this.createNode('ShockwaveLayer', this.node);
        this._shockwaveGfx = shockNode.addComponent(Graphics);

        const slashNode = this.createNode('SlashLayer', this.node);
        this._slashGfx = slashNode.addComponent(Graphics);

        // 3. Cape layer (behind hero)
        const capeNode = this.createNode('CapeLayer', this.node);
        this._capeGfx = capeNode.addComponent(Graphics);

        // 4. Hero Root + Visual Child (for Velocity Squash & Lean)
        this._heroRoot = this.createNode('HeroRoot', this.node);
        this._heroRoot.setPosition(-140, -10, 0);

        this._heroVisual = this.createNode('HeroVisual', this._heroRoot);
        const heroGfx = this._heroVisual.addComponent(Graphics);
        this.drawHeroBody(heroGfx, new Color(46, 226, 255, 255), new Color(16, 42, 76, 255));

        // 5. Spring-driven Energy Companion Orb
        this._orbNode = this.createNode('CompanionOrb', this.node);
        this._orbNode.setPosition(-200, 40, 0);
        const orbGfx = this._orbNode.addComponent(Graphics);
        orbGfx.fillColor = new Color(255, 210, 75, 70);
        orbGfx.circle(0, 0, 18);
        orbGfx.fill();
        orbGfx.fillColor = new Color(255, 232, 130, 255);
        orbGfx.circle(0, 0, 9);
        orbGfx.fill();

        // 6. Header & HUD
        this._headerNode = this.createNode('HeaderUI', this.node);
        this._headerNode.setPosition(0, 240, 0);

        const titleNode = this.createNode('Title', this._headerNode);
        titleNode.setPosition(0, 18, 0);
        const titleLbl = titleNode.addComponent(Label);
        titleLbl.string = 'COCOS 3.7.3 — PROCEDURAL & JUICE DEMO';
        titleLbl.fontSize = 26;
        titleLbl.lineHeight = 32;
        titleLbl.isBold = true;
        titleLbl.color = new Color(235, 246, 255, 255);

        const subNode = this.createNode('Subtitle', this._headerNode);
        subNode.setPosition(0, -12, 0);
        this._statusLabel = subNode.addComponent(Label);
        this._statusLabel.string = 'Tap anywhere to Dash Strike • Verlet Cape • 2nd-Order Orb • Hit-Stop';
        this._statusLabel.fontSize = 15;
        this._statusLabel.lineHeight = 20;
        this._statusLabel.color = new Color(135, 198, 255, 230);

        const comboNode = this.createNode('ComboLabel', this._headerNode);
        comboNode.setPosition(0, -44, 0);
        this._comboLabel = comboNode.addComponent(Label);
        this._comboLabel.string = 'STRIKES: 0';
        this._comboLabel.fontSize = 20;
        this._comboLabel.lineHeight = 26;
        this._comboLabel.isBold = true;
        this._comboLabel.color = new Color(255, 214, 92, 255);

        // 7. Interactive Bottom Control Bar
        this.createActionButton('BtnDash', -170, -255, 'DASH STRIKE', new Color(36, 175, 235, 255), () => {
            const targetX = this._heroRoot.position.x > 0 ? -180 : 180;
            const targetY = (Math.random() * 2 - 1) * 90;
            this.triggerDashStrike(targetX, targetY);
        });

        this.createActionButton('BtnSpring', 0, -255, 'SPRING BURST', new Color(235, 92, 130, 255), () => {
            this.triggerSpringBurst();
        });

        this._autoBtnLabel = this.createActionButton('BtnAuto', 170, -255, 'AUTO: ON', new Color(64, 196, 138, 255), () => {
            this._autoDemo = !this._autoDemo;
            this._autoBtnLabel.string = this._autoDemo ? 'AUTO: ON' : 'AUTO: OFF';
        });
    }

    private createNode(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = parent.layer;
        n.setParent(parent);
        return n;
    }

    private drawArenaBackground() {
        const g = this._arenaBgGfx;
        g.clear();

        // Subtle tactical grid
        g.strokeColor = new Color(40, 62, 102, 75);
        g.lineWidth = 1;
        for (let x = -480; x <= 480; x += 60) {
            g.moveTo(x, -320);
            g.lineTo(x, 320);
        }
        for (let y = -300; y <= 300; y += 60) {
            g.moveTo(-480, y);
            g.lineTo(480, y);
        }
        g.stroke();

        // Center arena halo rings
        g.strokeColor = new Color(56, 185, 255, 65);
        g.lineWidth = 2;
        g.circle(0, 0, 175);
        g.stroke();

        g.strokeColor = new Color(255, 110, 165, 45);
        g.lineWidth = 1.5;
        g.circle(0, 0, 250);
        g.stroke();
    }

    private drawHeroBody(g: Graphics, glowColor: Color, bodyColor: Color) {
        g.clear();
        // Outer aura
        g.fillColor = new Color(glowColor.r, glowColor.g, glowColor.b, 48);
        g.circle(0, 0, 34);
        g.fill();

        // Main capsule body
        g.fillColor = bodyColor;
        g.strokeColor = glowColor;
        g.lineWidth = 3;
        g.roundRect(-18, -22, 36, 44, 14);
        g.fill();
        g.stroke();

        // Visor
        g.fillColor = glowColor;
        g.roundRect(-8, 4, 22, 9, 4);
        g.fill();
    }

    private createActionButton(
        name: string,
        x: number,
        y: number,
        text: string,
        accent: Color,
        onClick: () => void
    ): Label {
        const btn = this.createNode(name, this.node);
        btn.setPosition(x, y, 0);
        const trans = btn.addComponent(UITransform);
        trans.setContentSize(150, 44);

        const g = btn.addComponent(Graphics);
        g.fillColor = new Color(22, 32, 56, 235);
        g.strokeColor = accent;
        g.lineWidth = 2;
        g.roundRect(-75, -22, 150, 44, 10);
        g.fill();
        g.stroke();

        const lblNode = this.createNode('Label', btn);
        const lbl = lblNode.addComponent(Label);
        lbl.string = text;
        lbl.fontSize = 15;
        lbl.lineHeight = 20;
        lbl.isBold = true;
        lbl.color = new Color(240, 248, 255, 255);

        btn.on(Node.EventType.TOUCH_START, (ev: EventTouch) => {
            ev.propagationStopped = true;
            Tween.stopAllByTarget(btn);
            tween(btn).to(0.07, { scale: new Vec3(0.9, 0.9, 1) }, { easing: 'quadOut' }).start();
        });

        btn.on(Node.EventType.TOUCH_END, (ev: EventTouch) => {
            ev.propagationStopped = true;
            Tween.stopAllByTarget(btn);
            tween(btn).to(0.22, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
            onClick();
        });

        btn.on(Node.EventType.TOUCH_CANCEL, (ev: EventTouch) => {
            ev.propagationStopped = true;
            Tween.stopAllByTarget(btn);
            tween(btn).to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        });

        return lbl;
    }

    private initCape() {
        const p = this._heroRoot.position;
        this._capePoints.length = 0;
        for (let i = 0; i < 8; i++) {
            this._capePoints.push({ x: p.x - i * 10, y: p.y - i * 4, oldX: p.x - i * 10, oldY: p.y - i * 4 });
        }
    }

    private onArenaTouch(event: EventTouch) {
        if (!this._canvasTrans) return;
        const uiLoc = event.getUILocation();
        this._tmpUiLoc.set(uiLoc.x, uiLoc.y, 0);
        this._canvasTrans.convertToNodeSpaceAR(this._tmpUiLoc, this._tmpEnd);

        const clampedX = math.clamp(this._tmpEnd.x, -400, 400);
        const clampedY = math.clamp(this._tmpEnd.y, -180, 175);
        this.triggerDashStrike(clampedX, clampedY);
    }

    public triggerDashStrike(targetX: number, targetY: number) {
        if (this._isDashing || !this._heroRoot.isValid) return;
        this._isDashing = true;
        this._autoTimer = 2.6;

        this._tmpStart.set(this._heroRoot.position);
        const dx = targetX - this._tmpStart.x;
        const dy = targetY - this._tmpStart.y;
        this._dashDirection = dx >= 0 ? 1 : -1;
        this._heroVisual.setScale(this._dashDirection, 1, 1);

        // Control point curves high for Disney Arc principle
        const arcLift = (dy >= 0 ? 1 : -1) * 75 + (Math.random() > 0.5 ? 55 : -55);
        this._tmpCtrl.set(
            (this._tmpStart.x + targetX) * 0.5,
            (this._tmpStart.y + targetY) * 0.5 + arcLift,
            0
        );
        this._tmpEnd.set(targetX, targetY, 0);

        const startCopy = this._tmpStart.clone();
        const ctrlCopy = this._tmpCtrl.clone();
        const endCopy = this._tmpEnd.clone();

        // Layer 1: Anticipation crouch before launch
        Tween.stopAllByTarget(this._heroVisual);
        tween(this._heroVisual)
            .to(0.07, { scale: new Vec3(this._dashDirection * 0.82, 1.22, 1) }, { easing: 'quadIn' })
            .call(() => {
                if (!this.isValid) return;
                // Layer 2: Quadratic Bezier Dash
                tweenQuadraticBezier(this._heroRoot, 0.25, startCopy, ctrlCopy, endCopy, 'expoOut')
                    .then(() => {
                        if (!this.isValid) return;
                        this._isDashing = false;
                        this.onDashImpact(endCopy.x, endCopy.y);
                    });
            })
            .start();
    }

    private onDashImpact(x: number, y: number) {
        // 1. Hit-Stop (45ms real-time freeze) + Trauma Shake + Zoom Punch
        triggerHitStop(45, 0.05);
        this._trauma = math.clamp01(this._trauma + 0.52);
        this._orthoOffset -= 18;

        // 2. Hero landing Squash & Stretch
        uiSquashStretch(this._heroVisual, this._dashDirection * 1.26, 0.78, 0.24);

        // 3. Shockwave Ring
        this._shockwaves.push({
            x,
            y,
            radius: 14,
            maxRadius: 125,
            life: 0,
            maxLife: 0.38,
            color: new Color(75, 232, 255, 255),
        });

        // 4. Pooled Ballistic Sparks
        this.emitSparks(x, y, 16);

        // 5. Pooled Floating Crit Text
        const dmg = 180 + Math.floor(Math.random() * 240);
        this.spawnFloatingText(x, y + 36, `CRIT ${dmg}!`);

        // 6. Combo Counter Tween
        const prevCombo = this._comboCount;
        this._comboCount++;
        tweenNumber(this._comboLabel, prevCombo, this._comboCount, 0.28, (v) => `STRIKES: ${v}`);
        uiSquashStretch(this._comboLabel.node, 1.18, 0.88, 0.2);
    }

    public triggerSpringBurst() {
        const pos = this._heroRoot.position;
        tweenPunchScale(this._heroVisual, new Vec3(this._dashDirection * 0.42, 0.42, 0), 0.34, 7);
        this._trauma = math.clamp01(this._trauma + 0.42);
        this._orthoOffset -= 14;
        this._shockwaves.push({
            x: pos.x,
            y: pos.y,
            radius: 16,
            maxRadius: 155,
            life: 0,
            maxLife: 0.45,
            color: new Color(255, 110, 175, 255),
        });
        this.emitSparks(pos.x, pos.y, 22);
        this.spawnFloatingText(pos.x, pos.y + 42, 'SPRING BURST!');
    }

    private spawnGhost(x: number, y: number) {
        let ghost = this._ghostPool.get();
        if (!ghost) {
            ghost = new Node('GhostSilhouette');
            ghost.layer = this.node.layer;
            const g = ghost.addComponent(Graphics);
            this.drawHeroBody(g, new Color(70, 220, 255, 200), new Color(35, 120, 210, 160));
            ghost.addComponent(UIOpacity);
        }

        const op = ghost.getComponent(UIOpacity)!;
        Tween.stopAllByTarget(op);
        op.opacity = 165;

        ghost.setParent(this.node);
        ghost.setSiblingIndex(this._heroRoot.getSiblingIndex());
        ghost.setPosition(x, y, 0);
        ghost.setScale(this._heroVisual.scale);
        ghost.angle = this._heroVisual.angle;
        this._activeGhosts.add(ghost);

        tween(op)
            .to(0.22, { opacity: 0 }, { easing: 'quadOut' })
            .call(() => {
                this._activeGhosts.delete(ghost!);
                if (ghost && ghost.isValid) {
                    ghost.removeFromParent();
                    this._ghostPool.put(ghost);
                }
            })
            .start();
    }

    private emitSparks(x: number, y: number, count: number) {
        const palette = [
            new Color(255, 228, 92, 255),
            new Color(75, 232, 255, 255),
            new Color(255, 115, 175, 255),
        ];

        for (let i = 0; i < count; i++) {
            let node = this._sparkPool.get();
            if (!node) {
                node = new Node('Spark');
                node.layer = this.node.layer;
                node.addComponent(Graphics);
                node.addComponent(UIOpacity);
            }

            const g = node.getComponent(Graphics)!;
            const col = palette[i % palette.length];
            g.clear();
            g.fillColor = col;
            g.roundRect(-7, -2.5, 14, 5, 2);
            g.fill();

            const op = node.getComponent(UIOpacity)!;
            op.opacity = 255;

            node.setParent(this.node);
            node.setPosition(x, y, 0);
            const angle = Math.random() * Math.PI * 2;
            const speed = 220 + Math.random() * 340;
            node.angle = (angle * 180) / Math.PI;

            this._sparks.push({
                node,
                opacity: op,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed + 90,
                rotSpeed: (Math.random() * 2 - 1) * 480,
                life: 0,
                maxLife: 0.34 + Math.random() * 0.24,
            });
        }
    }

    private spawnFloatingText(x: number, y: number, text: string) {
        let node = this._floatTextPool.get();
        if (!node) {
            node = new Node('FloatingText');
            node.layer = this.node.layer;
            const lbl = node.addComponent(Label);
            lbl.fontSize = 20;
            lbl.lineHeight = 24;
            lbl.isBold = true;
            node.addComponent(UIOpacity);
        }

        const lbl = node.getComponent(Label)!;
        const op = node.getComponent(UIOpacity)!;
        Tween.stopAllByTarget(node);
        Tween.stopAllByTarget(op);

        lbl.string = text;
        lbl.color = new Color(255, 232, 110, 255);
        op.opacity = 255;

        node.setParent(this.node);
        node.setPosition(x, y, 0);
        node.setScale(0.3, 0.3, 1);
        this._activeFloatTexts.add(node);

        tween(node)
            .to(0.14, { scale: new Vec3(1.15, 1.15, 1) }, { easing: 'backOut' })
            .to(0.45, { position: new Vec3(x, y + 54, 0), scale: new Vec3(1, 1, 1) }, { easing: 'cubicOut' })
            .start();

        tween(op)
            .delay(0.28)
            .to(0.3, { opacity: 0 })
            .call(() => {
                this._activeFloatTexts.delete(node!);
                if (node && node.isValid) {
                    node.removeFromParent();
                    this._floatTextPool.put(node);
                }
            })
            .start();
    }

    update(dt: number) {
        const clampedDt = Math.min(dt, 0.05);
        this._elapsed += clampedDt;

        // 1. Auto Demo Timer
        if (this._autoDemo && !this._isDashing) {
            this._autoTimer -= clampedDt;
            if (this._autoTimer <= 0) {
                const nextX = this._heroRoot.position.x > 0 ? -170 - Math.random() * 110 : 170 + Math.random() * 110;
                const nextY = (Math.random() * 2 - 1) * 110;
                this.triggerDashStrike(nextX, nextY);
            }
        }

        // 2. Idle breathing + Velocity-driven Squash/Lean during dash
        const hPos = this._heroRoot.position;
        const vx = clampedDt > 1e-5 ? (hPos.x - this._lastHeroPos.x) / clampedDt : 0;
        const vy = clampedDt > 1e-5 ? (hPos.y - this._lastHeroPos.y) / clampedDt : 0;
        this._lastHeroPos.set(hPos);

        if (this._isDashing) {
            const speed = Math.hypot(vx, vy);
            const stretch = math.clamp01(speed / 1200) * 0.24;
            const targetSX = this._dashDirection * (1 + stretch);
            const targetSY = 1 / (1 + stretch);
            const targetAngle = math.clamp((-vx / 1400) * 18, -18, 18);

            this._heroScale.x = damp(this._heroScale.x, targetSX, 22, clampedDt);
            this._heroScale.y = damp(this._heroScale.y, targetSY, 22, clampedDt);
            this._heroAngle = damp(this._heroAngle, targetAngle, 22, clampedDt);
            this._heroVisual.setScale(this._heroScale);
            this._heroVisual.angle = this._heroAngle;

            this._ghostSpawnTimer += clampedDt;
            if (this._ghostSpawnTimer >= 0.03) {
                this._ghostSpawnTimer = 0;
                this.spawnGhost(hPos.x, hPos.y);
            }
            this._slashSamples.push({ x: hPos.x, y: hPos.y, age: 0 });
        } else {
            const breatheY = 1 + Math.sin(this._elapsed * 3.5) * 0.035;
            this._heroScale.x = damp(this._heroScale.x, this._dashDirection / breatheY, 10, clampedDt);
            this._heroScale.y = damp(this._heroScale.y, breatheY, 10, clampedDt);
            this._heroAngle = damp(this._heroAngle, 0, 12, clampedDt);
            this._heroVisual.setScale(this._heroScale);
            this._heroVisual.angle = this._heroAngle;
        }

        // 3. Second-Order Spring Companion Orb orbiting hero
        this._orbTarget.set(
            hPos.x - this._dashDirection * 52 + Math.cos(this._elapsed * 2.4) * 18,
            hPos.y + 42 + Math.sin(this._elapsed * 3.6) * 14,
            0
        );
        const orbPos = this._orbSpring.update(clampedDt, this._orbTarget);
        this._orbNode.setPosition(orbPos);

        // 4. Verlet Cape Simulation & Render
        this.updateAndDrawCape(clampedDt, hPos.x - this._dashDirection * 12, hPos.y + 4);

        // 5. Ribbon Slash Trail Render
        this.updateAndDrawSlash(clampedDt);

        // 6. Shockwave Rings Render
        this.updateAndDrawShockwaves(clampedDt);

        // 7. Ballistic Sparks Update
        this.updateSparks(clampedDt);

        // 8. Trauma Camera Shake + Incremental OrthoHeight Zoom Punch
        this.updateCameraJuice(clampedDt);
    }

    private updateAndDrawCape(dt: number, anchorX: number, anchorY: number) {
        const pts = this._capePoints;
        const dtSq = dt * dt;
        const windX = -this._dashDirection * 180 + Math.sin(this._elapsed * 5.2) * 90;

        for (let i = 1; i < pts.length; i++) {
            const p = pts[i];
            const vx = (p.x - p.oldX) * 0.96;
            const vy = (p.y - p.oldY) * 0.96;
            p.oldX = p.x;
            p.oldY = p.y;
            p.x += vx + windX * dtSq;
            p.y += vy - 680 * dtSq;
        }

        const segLen = 9.5;
        for (let iter = 0; iter < 5; iter++) {
            pts[0].x = anchorX;
            pts[0].y = anchorY;
            for (let i = 0; i < pts.length - 1; i++) {
                const a = pts[i];
                const b = pts[i + 1];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const dist = Math.hypot(dx, dy) || 0.001;
                const diff = (segLen - dist) / dist;
                if (i === 0) {
                    b.x += dx * diff;
                    b.y += dy * diff;
                } else {
                    a.x -= dx * diff * 0.5;
                    a.y -= dy * diff * 0.5;
                    b.x += dx * diff * 0.5;
                    b.y += dy * diff * 0.5;
                }
            }
        }

        const g = this._capeGfx;
        g.clear();
        for (let i = 0; i < pts.length - 1; i++) {
            const ratio = 1 - i / pts.length;
            g.strokeColor = new Color(255, Math.round(70 + ratio * 75), Math.round(130 + ratio * 40), 235);
            g.lineWidth = 4 + ratio * 10;
            g.moveTo(pts[i].x, pts[i].y);
            g.lineTo(pts[i + 1].x, pts[i + 1].y);
            g.stroke();
        }
    }

    private updateAndDrawSlash(dt: number) {
        for (let i = this._slashSamples.length - 1; i >= 0; i--) {
            this._slashSamples[i].age += dt;
            if (this._slashSamples[i].age >= 0.22) {
                this._slashSamples.splice(i, 1);
            }
        }

        const g = this._slashGfx;
        g.clear();
        if (this._slashSamples.length < 2) return;

        this._leftPts.length = 0;
        this._rightPts.length = 0;
        for (let i = 0; i < this._slashSamples.length; i++) {
            const cur = this._slashSamples[i];
            const prev = this._slashSamples[Math.max(0, i - 1)];
            const next = this._slashSamples[Math.min(this._slashSamples.length - 1, i + 1)];
            let dx = next.x - prev.x;
            let dy = next.y - prev.y;
            const len = Math.hypot(dx, dy) || 1;
            dx /= len;
            dy /= len;

            const lifeRatio = 1 - cur.age / 0.22;
            const halfW = 16 * lifeRatio;
            this._leftPts.push({ x: cur.x - dy * halfW, y: cur.y + dx * halfW });
            this._rightPts.push({ x: cur.x + dy * halfW, y: cur.y - dx * halfW });
        }

        g.fillColor = new Color(80, 235, 255, 165);
        g.moveTo(this._leftPts[0].x, this._leftPts[0].y);
        for (let i = 1; i < this._leftPts.length; i++) g.lineTo(this._leftPts[i].x, this._leftPts[i].y);
        for (let i = this._rightPts.length - 1; i >= 0; i--) g.lineTo(this._rightPts[i].x, this._rightPts[i].y);
        g.close();
        g.fill();
    }

    private updateAndDrawShockwaves(dt: number) {
        const g = this._shockwaveGfx;
        g.clear();
        for (let i = this._shockwaves.length - 1; i >= 0; i--) {
            const s = this._shockwaves[i];
            s.life += dt;
            if (s.life >= s.maxLife) {
                this._shockwaves.splice(i, 1);
                continue;
            }
            const t = s.life / s.maxLife;
            const eased = 1 - (1 - t) * (1 - t);
            const r = math.lerp(s.radius, s.maxRadius, eased);
            const alpha = Math.round(230 * (1 - t));
            g.strokeColor = new Color(s.color.r, s.color.g, s.color.b, alpha);
            g.lineWidth = Math.max(1.5, 6 * (1 - t));
            g.circle(s.x, s.y, r);
            g.stroke();
        }
    }

    private updateSparks(dt: number) {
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
            s.vy -= 720 * dt;
            const pos = s.node.position;
            this._tmpVec3.set(pos.x + s.vx * dt, pos.y + s.vy * dt, pos.z);
            s.node.setPosition(this._tmpVec3);
            s.node.angle += s.rotSpeed * dt;
            const t = s.life / s.maxLife;
            s.opacity.opacity = Math.round(255 * (1 - t * t));
        }
    }

    private updateCameraJuice(dt: number) {
        if (!this._cameraNode || !this._cameraNode.isValid) return;

        let offsetX = 0;
        let offsetY = 0;
        let angle = 0;
        if (this._trauma > 0) {
            this._shakeTime += dt * 45;
            const shake = this._trauma * this._trauma;
            offsetX = (Math.sin(this._shakeTime * 1.13) * 0.7 + Math.sin(this._shakeTime * 2.41) * 0.3) * 16 * shake;
            offsetY = (Math.cos(this._shakeTime * 1.37) * 0.7 + Math.cos(this._shakeTime * 2.79) * 0.3) * 16 * shake;
            angle = Math.sin(this._shakeTime * 0.89) * 1.8 * shake;
            this._trauma = Math.max(0, this._trauma - 2.3 * dt);
        }

        this._tmpVec3.set(this._cameraBasePos.x + offsetX, this._cameraBasePos.y + offsetY, this._cameraBasePos.z);
        this._cameraNode.setPosition(this._tmpVec3);
        this._cameraNode.angle = angle;

        if (this._camera) {
            this._orthoOffset = damp(this._orthoOffset, 0, 12, dt);
            const delta = this._orthoOffset - this._prevOrthoOffset;
            if (Math.abs(delta) > 1e-4) {
                this._camera.orthoHeight += delta;
                this._prevOrthoOffset = this._orthoOffset;
            }
        }
    }

    onDestroy() {
        cancelHitStop();
        this.unscheduleAllCallbacks();
        this.node.off(Node.EventType.TOUCH_END, this.onArenaTouch, this);

        stopTrackedProxyTween(this._heroRoot);
        stopTrackedProxyTween(this._heroVisual);
        stopTrackedProxyTween(this._comboLabel);
        Tween.stopAllByTarget(this._heroRoot);
        Tween.stopAllByTarget(this._heroVisual);
        Tween.stopAllByTarget(this._headerNode);

        this._activeGhosts.forEach((n) => {
            if (n.isValid) {
                const op = n.getComponent(UIOpacity);
                if (op) Tween.stopAllByTarget(op);
                n.destroy();
            }
        });
        this._activeGhosts.clear();

        this._activeFloatTexts.forEach((n) => {
            if (n.isValid) {
                Tween.stopAllByTarget(n);
                const op = n.getComponent(UIOpacity);
                if (op) Tween.stopAllByTarget(op);
                n.destroy();
            }
        });
        this._activeFloatTexts.clear();

        for (const s of this._sparks) {
            if (s.node.isValid) s.node.destroy();
        }
        this._sparks.length = 0;

        this._ghostPool.clear();
        this._sparkPool.clear();
        this._floatTextPool.clear();
    }
}

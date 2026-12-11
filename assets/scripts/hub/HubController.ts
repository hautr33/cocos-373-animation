import {
    _decorator,
    Camera,
    Color,
    Component,
    director,
    EventMouse,
    EventTouch,
    Graphics,
    Node,
    ResolutionPolicy,
    UITransform,
    Vec3,
    view,
} from 'cc';
import { cancelHitStop } from '../core/AnimationUtils';
import { getGlobalTimeScale, installGlobalTimeScale, setGlobalTimeScale, uninstallGlobalTimeScale } from '../core/TimeScale';
import { BaseAnimationDemo } from './BaseAnimationDemo';
import { DEMO_REGISTRY } from './DemoRegistry';
import { DemoContext, DemoMeta, DemoParamValue, DemoParamValues } from './DemoTypes';
import { StageFx } from './StageFx';
import { makeNode } from './StageKit';

const { ccclass, property } = _decorator;

export const STAGE_WIDTH = 960;
export const STAGE_HEIGHT = 640;

/** Bridge 2 chiều Cocos ⇄ HTML Gallery Shell. */
export interface AnimHubBridge {
    version: string;
    getDemos(): DemoMeta[];
    getCurrentDemoId(): string;
    selectDemo(id: string): void;
    setParam(key: string, value: any): void;
    getParamValues(): DemoParamValues;
    triggerAction(actionId: string): void;
    replay(): void;
    setTimeScale(scale: number): void;
    getTimeScale(): number;
    getStats(): { fps: number; drawCalls: number };
}

/**
 * Interactive Animation Hub — gắn lên Canvas của `animation.scene`.
 * - Quản lý duy nhất một StageRoot; mỗi demo có root riêng, bị hủy sạch khi chuyển demo.
 * - Điều khiển Slow-Mo toàn cục (0.2x / 0.5x / 1x) qua Global Time Scale.
 * - Đo FPS thực tế + `director.root.device.numDrawCalls`.
 * - Expose `window.__ANIM_HUB__` và phát `anim-hub-ready`, `anim-hub-demo-changed`, `anim-hub-param-changed`.
 */
@ccclass('HubController')
export class HubController extends Component {
    @property({ tooltip: 'Demo mở mặc định khi không có ?demo=<id>' })
    defaultDemoId = 'cyber-dash-juice';

    private _stageRoot!: Node;
    private _stageTrans!: UITransform;
    private _demoHost!: Node;
    private _fx!: StageFx;
    private _current: BaseAnimationDemo | null = null;
    private _currentId = '';
    private _pointerDown = false;
    private _tmpVec = new Vec3();
    private _tmpOut = new Vec3();

    // Stats (đo theo thời gian thực, không bị Slow-Mo ảnh hưởng)
    private _fps = 60;
    private _frameCount = 0;
    private _fpsWindowStart = 0;

    onLoad() {
        installGlobalTimeScale();
        view.setDesignResolutionSize(STAGE_WIDTH, STAGE_HEIGHT, ResolutionPolicy.SHOW_ALL);

        const camNode = this.node.getChildByName('Camera');
        const cam = camNode ? camNode.getComponent(Camera) : null;
        if (cam) cam.clearColor = new Color(9, 13, 26, 255);

        // Node "Sprite" mặc định của scene cũ không còn dùng.
        const legacySprite = this.node.getChildByName('Sprite');
        if (legacySprite) legacySprite.active = false;

        this._fx = new StageFx(camNode);
        this.buildStage();
        this.exposeBridge();
    }

    start() {
        this._fpsWindowStart = now();
        const deepLink = readDemoFromUrl();
        const initial = DEMO_REGISTRY.some((d) => d.meta.id === deepLink) ? deepLink! : this.defaultDemoId;
        this.selectDemo(initial);
        emit('anim-hub-ready', {
            demos: this.getDemos(),
            currentDemoId: this._currentId,
            params: this.getParamValues(),
            timeScale: getGlobalTimeScale(),
        });
    }

    // ------------------------------------------------------------------ Stage

    private buildStage() {
        this._stageRoot = makeNode('StageRoot', this.node);
        this._stageTrans = this._stageRoot.addComponent(UITransform);
        this._stageTrans.setContentSize(STAGE_WIDTH, STAGE_HEIGHT);

        // Nền chung: grid tối giản (vẽ 1 lần).
        const bg = makeNode('StageBG', this._stageRoot).addComponent(Graphics);
        bg.fillColor = new Color(9, 13, 26, 255);
        bg.rect(-STAGE_WIDTH / 2, -STAGE_HEIGHT / 2, STAGE_WIDTH, STAGE_HEIGHT);
        bg.fill();
        bg.strokeColor = new Color(31, 42, 72, 90);
        bg.lineWidth = 1;
        for (let x = -STAGE_WIDTH / 2; x <= STAGE_WIDTH / 2; x += 40) {
            bg.moveTo(x, -STAGE_HEIGHT / 2);
            bg.lineTo(x, STAGE_HEIGHT / 2);
        }
        for (let y = -STAGE_HEIGHT / 2; y <= STAGE_HEIGHT / 2; y += 40) {
            bg.moveTo(-STAGE_WIDTH / 2, y);
            bg.lineTo(STAGE_WIDTH / 2, y);
        }
        bg.stroke();

        // TouchCatcher phủ toàn Stage: nút/thẻ của demo nằm phía trên sẽ chặn touch trước.
        const catcher = makeNode('TouchCatcher', this._stageRoot);
        catcher.addComponent(UITransform).setContentSize(STAGE_WIDTH, STAGE_HEIGHT);
        catcher.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
        catcher.on(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        catcher.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        catcher.on(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
        catcher.on(Node.EventType.MOUSE_MOVE, this.onMouseMove, this);

        this._demoHost = makeNode('DemoHost', this._stageRoot);
    }

    private toStage(ev: EventTouch | EventMouse): Vec3 {
        const loc = ev.getUILocation();
        this._tmpVec.set(loc.x, loc.y, 0);
        return this._stageTrans.convertToNodeSpaceAR(this._tmpVec, this._tmpOut);
    }

    private onTouchStart(ev: EventTouch) {
        this._pointerDown = true;
        const p = this.toStage(ev);
        this._current?.onPointerDown(p.x, p.y);
    }

    private onTouchMove(ev: EventTouch) {
        const p = this.toStage(ev);
        this._current?.onPointerMove(p.x, p.y, true);
    }

    private onTouchEnd(ev: EventTouch) {
        this._pointerDown = false;
        const p = this.toStage(ev);
        this._current?.onPointerUp(p.x, p.y);
    }

    private onMouseMove(ev: EventMouse) {
        if (this._pointerDown) return; // TOUCH_MOVE đã xử lý khi đang nhấn
        const p = this.toStage(ev);
        this._current?.onPointerMove(p.x, p.y, false);
    }

    // ------------------------------------------------------------------ Demo switching

    public getDemos(): DemoMeta[] {
        return DEMO_REGISTRY.map((d) => JSON.parse(JSON.stringify(d.meta)) as DemoMeta);
    }

    public selectDemo(id: string): void {
        const entry = DEMO_REGISTRY.find((d) => d.meta.id === id);
        if (!entry) {
            console.warn(`[AnimHub] Unknown demo id: ${id}`);
            return;
        }
        if (this._currentId === id && this._current) return;

        this.exitCurrent();

        const demoRoot = makeNode('Demo_' + id, this._demoHost);
        const demo = entry.create();
        const ctx: DemoContext = {
            root: demoRoot,
            width: STAGE_WIDTH,
            height: STAGE_HEIGHT,
            fx: this._fx,
            notifyParam: (key: string, value: DemoParamValue) => {
                if (this._current === demo) emit('anim-hub-param-changed', { demoId: id, key, value });
            },
            uiToStage: (x: number, y: number, out: Vec3) => {
                this._tmpVec.set(x, y, 0);
                return this._stageTrans.convertToNodeSpaceAR(this._tmpVec, out);
            },
        };
        this._current = demo;
        this._currentId = id;
        demo.enter(ctx);

        emit('anim-hub-demo-changed', { id, meta: this.getDemos().find((m) => m.id === id), params: demo.getParamValues() });
    }

    private exitCurrent() {
        const demo = this._current;
        this._current = null;
        this._currentId = '';
        if (demo) {
            demo.exit();
        }
        // Hủy toàn bộ node của demo cũ (pool đã được clear trong exit()).
        const children = this._demoHost.children.slice();
        for (const c of children) c.destroy();
        cancelHitStop();
        this._fx.reset();
    }

    public getParamValues(): DemoParamValues {
        return this._current ? this._current.getParamValues() : {};
    }

    // ------------------------------------------------------------------ Frame loop

    update(dt: number) {
        // dt đã được Global Time Scale nhân Slow-Mo/Hit-Stop; clamp chống nổ tích phân.
        const clampedDt = Math.min(dt, 0.05);
        this._fx.update(clampedDt);
        if (this._current) this._current.tick(clampedDt);

        this._frameCount++;
        const t = now();
        const elapsed = t - this._fpsWindowStart;
        if (elapsed >= 500) {
            this._fps = (this._frameCount * 1000) / elapsed;
            this._frameCount = 0;
            this._fpsWindowStart = t;
        }
    }

    public getStats(): { fps: number; drawCalls: number } {
        const device = director.root?.device;
        return {
            fps: Math.round(this._fps),
            drawCalls: device ? device.numDrawCalls : 0,
        };
    }

    // ------------------------------------------------------------------ Bridge

    private exposeBridge() {
        if (typeof window === 'undefined') return;
        const bridge: AnimHubBridge = {
            version: '1.0.0',
            getDemos: () => this.getDemos(),
            getCurrentDemoId: () => this._currentId,
            selectDemo: (id: string) => this.selectDemo(String(id)),
            setParam: (key: string, value: any) => this._current?.setParam(String(key), value),
            getParamValues: () => this.getParamValues(),
            triggerAction: (actionId: string) => this._current?.triggerAction(String(actionId)),
            replay: () => this._current?.replay(),
            setTimeScale: (scale: number) => {
                const s = Number(scale);
                if (isFinite(s) && s > 0) setGlobalTimeScale(s);
            },
            getTimeScale: () => getGlobalTimeScale(),
            getStats: () => this.getStats(),
        };
        (window as any).__ANIM_HUB__ = bridge;
    }

    onDestroy() {
        this.exitCurrent();
        const catcher = this._stageRoot?.isValid ? this._stageRoot.getChildByName('TouchCatcher') : null;
        if (catcher) {
            catcher.off(Node.EventType.TOUCH_START, this.onTouchStart, this);
            catcher.off(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
            catcher.off(Node.EventType.TOUCH_END, this.onTouchEnd, this);
            catcher.off(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
            catcher.off(Node.EventType.MOUSE_MOVE, this.onMouseMove, this);
        }
        if (typeof window !== 'undefined' && (window as any).__ANIM_HUB__) {
            delete (window as any).__ANIM_HUB__;
        }
        uninstallGlobalTimeScale();
    }
}

function now(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function readDemoFromUrl(): string | null {
    if (typeof window === 'undefined' || !window.location) return null;
    try {
        return new URLSearchParams(window.location.search).get('demo');
    } catch (e) {
        return null;
    }
}

function emit(name: string, detail: unknown): void {
    if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
    window.dispatchEvent(new CustomEvent(name, { detail }));
}

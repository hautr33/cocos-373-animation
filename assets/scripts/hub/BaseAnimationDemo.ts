import { EventTouch, Node, NodePool, Tween, UIOpacity } from 'cc';
import { cancelHitStop, startTrackedProxyTween, stopTrackedProxyTween } from '../core/AnimationUtils';
import { stopMaterialTween } from '../core/ShaderUtils';
import { DemoContext, DemoMeta, DemoParamDef, DemoParamValue, DemoParamValues } from './DemoTypes';

interface TrackedListener {
    node: Node;
    type: string;
    cb: (ev: EventTouch) => void;
}

interface DelayedCall {
    remain: number;
    fn: () => void;
}

/**
 * Base class cho mọi demo của Interactive Animation Hub.
 *
 * Vòng đời (Hub điều khiển):
 *   enter(ctx) → onEnter(ctx)
 *   tick(dt)   → delayed calls → onUpdate(dt)   (dt đã scale theo Slow-Mo/Hit-Stop & clamp ≤ 0.05)
 *   setParam   → onParamChanged(key, value)
 *   action     → onAction(actionId)
 *   replay     → onReplay()
 *   exit()     → onExit() → cleanup() bắt buộc: dừng tween (node + proxy + material),
 *                NodePool.clear(), gỡ listener, hủy delayed call, cancelHitStop(), reset camera shake/zoom.
 */
export abstract class BaseAnimationDemo {
    public abstract readonly meta: DemoMeta;

    protected ctx!: DemoContext;
    protected root!: Node;
    protected params: DemoParamValues = {};

    private _alive = false;
    private _pools: NodePool[] = [];
    private _proxyOwners = new Set<object>();
    private _materialOwners = new Set<object>();
    private _tweenTargets = new Set<object>();
    private _listeners: TrackedListener[] = [];
    private _delayed: DelayedCall[] = [];
    private _resetting = false;

    /** true trong lúc resetParams() đang áp lại mặc định → demo bỏ qua phản ứng phụ (preset→custom, tắt auto...). */
    protected get isResettingParams(): boolean {
        return this._resetting;
    }

    public get alive(): boolean {
        return this._alive && !!this.root && this.root.isValid;
    }

    // ------------------------------------------------------------------ Hub API

    public enter(ctx: DemoContext): void {
        this.ctx = ctx;
        this.root = ctx.root;
        this.params = {};
        for (const p of this.meta.params) {
            if (p.type !== 'action') this.params[p.key] = p.value;
        }
        this._alive = true;
        this.onEnter(ctx);
    }

    public exit(): void {
        if (!this._alive) return;
        this._alive = false;
        try {
            this.onExit();
        } finally {
            this.cleanup();
        }
    }

    public tick(dt: number): void {
        if (!this.alive) return;
        // Delayed calls chạy theo dt đã scale → Slow-Mo áp dụng cả cho lịch hẹn.
        for (let i = this._delayed.length - 1; i >= 0; i--) {
            const d = this._delayed[i];
            d.remain -= dt;
            if (d.remain <= 0) {
                this._delayed.splice(i, 1);
                d.fn();
                if (!this.alive) return;
            }
        }
        this.onUpdate(dt);
    }

    public getParamValues(): DemoParamValues {
        return { ...this.params };
    }

    public setParam(key: string, raw: unknown): void {
        const def = this.findParam(key);
        if (!def || def.type === 'action') return;
        const value = coerceParam(def, raw);
        if (value === undefined) return;
        const changed = this.params[key] !== value;
        this.params[key] = value;
        // Đồng bộ Inspector cả khi gọi programmatic (window.__ANIM_HUB__.setParam)
        if (changed && this.ctx) this.ctx.notifyParam(key, value);
        if (this.alive) this.onParamChanged(key, value);
    }

    public triggerAction(actionId: string): void {
        if (this.alive) this.onAction(actionId);
    }

    public replay(): void {
        if (this.alive) this.onReplay();
    }

    /** Đưa mọi param về mặc định trong `meta.params`, đồng bộ Inspector rồi replay. */
    public resetParams(): void {
        if (!this.alive) return;
        const changed: string[] = [];
        for (const p of this.meta.params) {
            if (p.type === 'action') continue;
            if (this.params[p.key] !== p.value) changed.push(p.key);
            this.params[p.key] = p.value;
            this.ctx.notifyParam(p.key, p.value);
        }
        this._resetting = true;
        try {
            for (const key of changed) {
                if (!this.alive) return;
                this.onParamChanged(key, this.params[key]);
            }
        } finally {
            this._resetting = false;
        }
        if (this.alive) this.onReplay();
    }

    /**
     * Snippet TypeScript/GLSL chuẩn 3.7.3 đã điền giá trị param hiện tại (nút "Copy Snippet").
     * Demo override để xuất đúng API của kỹ thuật; mặc định xuất bảng param.
     */
    public getCodeSnippet(): string {
        const lines = [`// ${this.meta.title} — ${this.meta.sourcePath}`, 'const params = {'];
        for (const p of this.meta.params) {
            if (p.type === 'action') continue;
            lines.push(`    ${p.key}: ${fmtValue(this.params[p.key])},`);
        }
        lines.push('};');
        return lines.join('\n');
    }

    // ------------------------------------------------------------- Lifecycle hooks

    protected abstract onEnter(ctx: DemoContext): void;
    protected onExit(): void {}
    protected onParamChanged(_key: string, _value: DemoParamValue): void {}
    protected onAction(_actionId: string): void {}
    protected onReplay(): void {}
    protected onUpdate(_dt: number): void {}

    /** Con trỏ trên Stage (đã đổi sang tọa độ cục bộ Stage, gốc ở tâm). */
    public onPointerDown(_x: number, _y: number): void {}
    public onPointerMove(_x: number, _y: number, _isDown: boolean): void {}
    public onPointerUp(_x: number, _y: number): void {}

    // ------------------------------------------------------------------ Helpers

    protected num(key: string): number {
        return this.params[key] as number;
    }

    protected bool(key: string): boolean {
        return !!this.params[key];
    }

    protected str(key: string): string {
        return String(this.params[key]);
    }

    /** Demo tự đổi param (preset...) → cập nhật nội bộ + đồng bộ Inspector. */
    protected setParamFromDemo(key: string, value: DemoParamValue): void {
        const def = this.findParam(key);
        if (!def || def.type === 'action') return;
        const v = coerceParam(def, value);
        if (v === undefined) return;
        this.params[key] = v;
        this.ctx.notifyParam(key, v);
        if (this.alive) this.onParamChanged(key, v);
    }

    protected createPool(): NodePool {
        const pool = new NodePool();
        this._pools.push(pool);
        return pool;
    }

    /** Listener được gỡ tự động trong cleanup(). */
    protected listen = (node: Node, type: string, cb: (ev: EventTouch) => void): void => {
        node.on(type, cb, this);
        this._listeners.push({ node, type, cb });
    };

    /** Proxy tween hủy qua WeakMap (AnimationUtils) + tự dừng khi exit. */
    protected proxyTween<T extends object>(owner: object, proxy: T, build: (tw: Tween<T>) => Tween<T>): Promise<void> {
        this._proxyOwners.add(owner);
        return startTrackedProxyTween(owner, proxy, build);
    }

    /** Đánh dấu owner của proxy tween tạo bởi helper AnimationUtils (Bezier, tweenNumber...). */
    protected trackProxyOwner(owner: object): void {
        this._proxyOwners.add(owner);
    }

    /** Đánh dấu owner của tween uniform (ShaderUtils) để dừng khi exit. */
    protected trackMaterialOwner(owner: object): void {
        this._materialOwners.add(owner);
    }

    /** Target tween không phải Node/UIOpacity trong cây root (VD: object tùy biến). */
    protected trackTweenTarget(target: object): void {
        this._tweenTargets.add(target);
    }

    /** Hẹn giờ theo dt đã scale (tôn trọng Slow-Mo), tự hủy khi exit. */
    protected delay(seconds: number, fn: () => void): void {
        this._delayed.push({ remain: seconds, fn });
    }

    protected clearDelays(): void {
        this._delayed.length = 0;
    }

    private findParam(key: string): DemoParamDef | undefined {
        for (const p of this.meta.params) if (p.key === key) return p;
        return undefined;
    }

    private cleanup(): void {
        this._delayed.length = 0;

        this._proxyOwners.forEach((o) => stopTrackedProxyTween(o));
        this._proxyOwners.clear();
        this._materialOwners.forEach((o) => stopMaterialTween(o));
        this._materialOwners.clear();
        this._tweenTargets.forEach((t) => Tween.stopAllByTarget(t));
        this._tweenTargets.clear();

        for (const l of this._listeners) {
            if (l.node.isValid) l.node.off(l.type, l.cb, this);
        }
        this._listeners.length = 0;

        if (this.root && this.root.isValid) stopTweensRecursive(this.root);

        for (const pool of this._pools) {
            // Node trong pool đã tách khỏi cây → stop tween còn sót rồi destroy qua clear().
            const size = pool.size();
            for (let i = 0; i < size; i++) {
                const n = pool.get();
                if (n && n.isValid) {
                    stopTweensRecursive(n);
                    n.destroy();
                }
            }
            pool.clear();
        }
        this._pools.length = 0;

        cancelHitStop();
        this.ctx?.fx.reset();
    }
}

function stopTweensRecursive(node: Node): void {
    Tween.stopAllByTarget(node);
    const op = node.getComponent(UIOpacity);
    if (op) Tween.stopAllByTarget(op);
    const children = node.children;
    for (let i = 0; i < children.length; i++) stopTweensRecursive(children[i]);
}

function coerceParam(def: DemoParamDef, raw: unknown): DemoParamValue | undefined {
    switch (def.type) {
        case 'slider': {
            const n = typeof raw === 'number' ? raw : parseFloat(String(raw));
            if (!isFinite(n)) return undefined;
            return Math.min(def.max, Math.max(def.min, n));
        }
        case 'toggle':
            return raw === true || raw === 'true' || raw === 1 || raw === '1';
        case 'select': {
            const s = String(raw);
            return def.options.some((o) => o.value === s) ? s : undefined;
        }
        default:
            return undefined;
    }
}

/** Format giá trị param cho snippet: số gọn 2–3 chữ số, chuỗi có nháy. */
export function fmtValue(v: DemoParamValue): string {
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(3)));
    if (typeof v === 'string') return `'${v}'`;
    return String(v);
}

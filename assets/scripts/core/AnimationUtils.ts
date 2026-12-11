import { Label, math, Node, Tween, tween, UIOpacity, Vec3 } from 'cc';
import { setHitStopScale } from './TimeScale';

const _activeProxyTweens = new WeakMap<object, Tween<any>>();
const _tmpVec3 = new Vec3();
const _prevVec3 = new Vec3();
const RAD_TO_DEG = 180 / Math.PI;

let _hitStopTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Bọc proxy tween gắn với một owner (Node/Label) và tự động hủy tween cũ nếu trùng.
 * Dùng cho các tween qua biến trung gian (Bezier, nhảy số, punch).
 */
export function startTrackedProxyTween<T extends object>(
    owner: object,
    proxy: T,
    build: (tw: Tween<T>) => Tween<T>
): Promise<void> {
    stopTrackedProxyTween(owner);
    return new Promise((resolve) => {
        const tw = build(tween(proxy)).call(() => {
            if (_activeProxyTweens.get(owner) === tw) {
                _activeProxyTweens.delete(owner);
            }
            resolve();
        });
        _activeProxyTweens.set(owner, tw);
        tw.start();
    });
}

export function stopTrackedProxyTween(owner: object): void {
    const prev = _activeProxyTweens.get(owner);
    if (prev) {
        prev.stop();
        _activeProxyTweens.delete(owner);
    }
}

export function playTweenAsync<T extends object>(tw: Tween<T>): Promise<void> {
    return new Promise((resolve) => {
        tw.call(() => resolve()).start();
    });
}

/**
 * Di chuyển theo đường cong Quadratic Bezier (thay thế bezierTo đã bỏ từ 3.x).
 * Zero-GC trong onUpdate, an toàn với node.isValid và WeakMap.
 */
export function tweenQuadraticBezier(
    node: Node,
    duration: number,
    p0: Vec3,
    p1: Vec3,
    p2: Vec3,
    easing: any = 'quadOut',
    orientToPath = false
): Promise<void> {
    if (!node || !node.isValid) return Promise.resolve();
    Tween.stopAllByTarget(node);
    const proxy = { t: 0 };

    return startTrackedProxyTween(node, proxy, (tw) =>
        tw.to(duration, { t: 1 }, {
            easing,
            onUpdate: () => {
                if (!node.isValid) return;
                const t = proxy.t;
                const inv = 1 - t;
                _prevVec3.set(node.position);

                _tmpVec3.x = inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x;
                _tmpVec3.y = inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y;
                _tmpVec3.z = inv * inv * p0.z + 2 * inv * t * p1.z + t * t * p2.z;
                node.setPosition(_tmpVec3);

                if (orientToPath) {
                    const dx = _tmpVec3.x - _prevVec3.x;
                    const dy = _tmpVec3.y - _prevVec3.y;
                    if (dx * dx + dy * dy > 1e-4) {
                        node.angle = Math.atan2(dy, dx) * RAD_TO_DEG;
                    }
                }
            },
        })
    );
}

/**
 * Đàn hồi tỷ lệ kiểu DOTween DOPunchScale (an toàn xung đột qua WeakMap).
 */
export function tweenPunchScale(
    node: Node,
    punch: Vec3,
    duration = 0.28,
    vibrato = 6
): Promise<void> {
    if (!node || !node.isValid) return Promise.resolve();
    const origin = node.scale.clone();
    const proxy = { t: 0 };

    return startTrackedProxyTween(node, proxy, (tw) =>
        tw.to(duration, { t: 1 }, {
            onUpdate: () => {
                if (!node.isValid) return;
                const t = proxy.t;
                const wave = Math.sin(t * vibrato * Math.PI) * (1 - t);
                _tmpVec3.set(
                    origin.x + punch.x * wave,
                    origin.y + punch.y * wave,
                    origin.z + punch.z * wave
                );
                node.setScale(_tmpVec3);
            },
        }).call(() => {
            if (node.isValid) node.setScale(origin);
        })
    );
}

/** Popup bật ra có độ nảy BackOut */
export function uiPopIn(node: Node, duration = 0.34): Promise<void> {
    if (!node || !node.isValid) return Promise.resolve();
    const opacity = node.getComponent(UIOpacity) || node.addComponent(UIOpacity);
    Tween.stopAllByTarget(node);
    Tween.stopAllByTarget(opacity);

    node.active = true;
    node.setScale(0.2, 0.2, 1);
    opacity.opacity = 0;

    tween(opacity).to(duration * 0.55, { opacity: 255 }).start();
    return new Promise((resolve) => {
        tween(node)
            .to(duration, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .call(() => resolve())
            .start();
    });
}

/** Nảy Squash & Stretch chuẩn UI */
export function uiSquashStretch(node: Node, squashX = 1.2, squashY = 0.8, duration = 0.24): void {
    if (!node || !node.isValid) return;
    Tween.stopAllByTarget(node);
    tween(node)
        .to(duration * 0.3, { scale: new Vec3(squashX, squashY, 1) }, { easing: 'quadOut' })
        .to(duration * 0.35, { scale: new Vec3(0.94, 1.06, 1) }, { easing: 'quadInOut' })
        .to(duration * 0.35, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
        .start();
}

/** Nhảy số mượt mà không tạo rác proxy tween */
export function tweenNumber(
    label: Label,
    from: number,
    to: number,
    duration = 0.45,
    formatFn?: (v: number) => string
): Promise<void> {
    if (!label || !label.isValid) return Promise.resolve();
    const proxy = { val: from };
    return startTrackedProxyTween(label, proxy, (tw) =>
        tw.to(duration, { val: to }, {
            easing: 'cubicOut',
            onUpdate: () => {
                if (!label.isValid) return;
                const v = Math.round(proxy.val);
                label.string = formatFn ? formatFn(v) : v.toLocaleString();
            },
        })
    );
}

/**
 * Hit-Stop (đóng băng thời gian thực vài chục ms khi va chạm).
 * Dùng Global Time Scale (bọc `director.tick`) vì `scheduler.setTimeScale()` ở 3.7.3
 * không làm chậm Tween / Component.update. Hẹn giờ bằng `setTimeout` (thời gian thực)
 * để không bị chính time scale kéo dài.
 */
export function triggerHitStop(durationMs = 50, timeScale = 0.04): void {
    if (_hitStopTimer !== null) {
        clearTimeout(_hitStopTimer);
    }
    setHitStopScale(timeScale);
    _hitStopTimer = setTimeout(() => {
        setHitStopScale(1.0);
        _hitStopTimer = null;
    }, durationMs);
}

export function cancelHitStop(): void {
    if (_hitStopTimer !== null) {
        clearTimeout(_hitStopTimer);
        _hitStopTimer = null;
    }
    setHitStopScale(1.0);
}

/** Exponential Damping độc lập FPS */
export function damp(current: number, target: number, lambda: number, dt: number): number {
    return math.lerp(current, target, 1 - Math.exp(-lambda * Math.min(dt, 0.05)));
}

/** Hệ động lực học bậc 2 (t3ssel8r f, z, r) ổn định hóa bước thời gian */
export class SecondOrderDynamics1D {
    private _xp = 0;
    private _y = 0;
    private _yd = 0;
    private _k1 = 0;
    private _k2 = 0;
    private _k3 = 0;

    constructor(f: number, z: number, r: number, x0 = 0) {
        this.setParams(f, z, r);
        this.reset(x0);
    }

    public setParams(f: number, z: number, r: number): void {
        const piF = Math.PI * Math.max(0.01, f);
        this._k1 = z / piF;
        this._k2 = 1 / (4 * piF * piF);
        this._k3 = (r * z) / (2 * piF);
    }

    public reset(x0: number): void {
        this._xp = x0;
        this._y = x0;
        this._yd = 0;
    }

    public update(dt: number, x: number): number {
        const T = Math.min(dt, 0.05);
        if (T <= 1e-6) return this._y;
        const velX = (x - this._xp) / T;
        this._xp = x;

        const k2Stable = Math.max(this._k2, Math.max((T * T) / 2 + (T * this._k1) / 2, T * this._k1));
        this._y += T * this._yd;
        this._yd += (T * (x + this._k3 * velX - this._y - this._k1 * this._yd)) / k2Stable;
        return this._y;
    }
}

export class SecondOrderDynamicsVec3 {
    private _sx: SecondOrderDynamics1D;
    private _sy: SecondOrderDynamics1D;
    private _sz: SecondOrderDynamics1D;
    private _out = new Vec3();

    constructor(f: number, z: number, r: number, x0: Vec3 = Vec3.ZERO) {
        this._sx = new SecondOrderDynamics1D(f, z, r, x0.x);
        this._sy = new SecondOrderDynamics1D(f, z, r, x0.y);
        this._sz = new SecondOrderDynamics1D(f, z, r, x0.z);
    }

    public update(dt: number, target: Vec3): Vec3 {
        this._out.set(
            this._sx.update(dt, target.x),
            this._sy.update(dt, target.y),
            this._sz.update(dt, target.z)
        );
        return this._out;
    }
}

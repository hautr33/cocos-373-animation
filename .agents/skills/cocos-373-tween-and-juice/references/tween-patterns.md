# Tween Patterns, Easing & Đường Cong Bezier (Cocos Creator 3.7.3)

Tài liệu chứa các hàm tiện ích cốt lõi cho `Tween` trên Cocos Creator 3.7.3: quản lý proxy tween không rò rỉ bộ nhớ, pause/resume chuẩn `ActionManager`, bộ easing đầy đủ, hiệu ứng Punch/Shake kiểu DOTween và Bezier bậc 2/3.

---

## 1. Async Wrapper, `WeakMap` Proxy Cancel & Pause/Resume Chuẩn 3.7.3

```ts
import { Node, Tween, tween, TweenSystem } from 'cc';

const _activeProxyTweens = new WeakMap<object, Tween<any>>();

/**
 * Bọc Tween thành Promise an toàn.
 * Nếu gắn với owner (Node/Component), sẽ tự hủy tween proxy trước đó của owner.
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

/** Pause / Resume toàn bộ tween đang chạy trên target (chuẩn Cocos 3.7.3) */
export function pauseTargetTweens(target: object): void {
    TweenSystem.instance.ActionManager.pauseTarget(target);
}

export function resumeTargetTweens(target: object): void {
    TweenSystem.instance.ActionManager.resumeTarget(target);
}
```

> [!IMPORTANT]
> Ở Cocos Creator 3.7.3, tuyệt đối **không** dùng `tw.pause()` / `tw.resume()` (API này thuộc bản 3.8+). Nếu cần pause một tween proxy riêng lẻ, hãy truyền `proxy` vào `pauseTargetTweens(proxy)` / `resumeTargetTweens(proxy)`.

---

## 2. Danh Sách Easing Chuẩn 3.7.3 & Custom Easing Functions

### 2.1. Toàn bộ chuỗi easing tích hợp trong Cocos 3.7.3
- **Cơ bản**: `'linear'`, `'smooth'`, `'fade'`, `'constant'`
- **Quad / Cubic / Quart / Quint**: `In`, `Out`, `InOut`, `OutIn` (VD: `'quadOut'`, `'cubicInOut'`, `'quartOut'`, `'quintIn'`)
- **Sine / Expo / Circ**: `In`, `Out`, `InOut`, `OutIn` (VD: `'sineInOut'`, `'expoOut'`, `'circOut'`)
- **Elastic / Back / Bounce**: `In`, `Out`, `InOut`, `OutIn` (VD: `'backOut'`, `'elasticOut'`, `'bounceOut'`)

### 2.2. Custom Easing Functions (Truyền hàm `(k: number) => number` vào `{ easing }`)

```ts
/** Easing bậc thang (Stepped / Stop-motion feel cho UI hoặc nhân vật 12fps) */
export function createSteppedEasing(steps: number): (k: number) => number {
    const count = Math.max(1, steps);
    return (k: number) => Math.floor(k * count) / count;
}

/** Custom BackOut tùy biến độ vọt (overshoot = 1.70158 là chuẩn mặc định) */
export function createBackOutEasing(overshoot = 2.4): (k: number) => number {
    return (k: number) => {
        const t = k - 1;
        return t * t * ((overshoot + 1) * t + overshoot) + 1;
    };
}

/** Chớp xung rồi tắt dần về 0 (Dùng cho Hit Flash hoặc Bump một nhịp) */
export function bellPulseEasing(k: number): number {
    return Math.sin(k * Math.PI);
}
```

---

## 3. DOTween-Inspired Helpers (`Punch` & `Shake`)

Các hiệu ứng giật đàn hồi quanh giá trị gốc (kết thúc luôn trả về đúng vị trí/tỉ lệ/góc ban đầu), có hủy xung đột qua `WeakMap`.

```ts
import { Node, Vec3 } from 'cc';

const _tmpVec3 = new Vec3();

/** Đấm lệch vị trí rồi đàn hồi tắt dần (giống DOPunchPosition) */
export function tweenPunchPosition(
    node: Node,
    punch: Vec3,
    duration = 0.28,
    vibrato = 8,
    elasticity = 0.6
): Promise<void> {
    if (!node || !node.isValid) return Promise.resolve();
    const origin = node.position.clone();
    const proxy = { t: 0 };

    return startTrackedProxyTween(node, proxy, (tw) =>
        tw.to(duration, { t: 1 }, {
            onUpdate: () => {
                if (!node.isValid) return;
                const t = proxy.t;
                const decay = Math.pow(1 - t, 1.5 + (1 - elasticity));
                const wave = Math.sin(t * vibrato * Math.PI) * decay;
                _tmpVec3.set(
                    origin.x + punch.x * wave,
                    origin.y + punch.y * wave,
                    origin.z + punch.z * wave
                );
                node.setPosition(_tmpVec3);
            },
        }).call(() => {
            if (node.isValid) node.setPosition(origin);
        })
    );
}

/** Nảy tỉ lệ quanh gốc (giống DOPunchScale) */
export function tweenPunchScale(
    node: Node,
    punch: Vec3,
    duration = 0.25,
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

/** Rung node ngẫu nhiên biên độ giảm dần (giống DOShakePosition) */
export function tweenShakePosition(
    node: Node,
    strength = 12,
    duration = 0.35
): Promise<void> {
    if (!node || !node.isValid) return Promise.resolve();
    const origin = node.position.clone();
    const proxy = { t: 0 };

    return startTrackedProxyTween(node, proxy, (tw) =>
        tw.to(duration, { t: 1 }, {
            onUpdate: () => {
                if (!node.isValid) return;
                const amp = strength * (1 - proxy.t);
                _tmpVec3.set(
                    origin.x + (Math.random() * 2 - 1) * amp,
                    origin.y + (Math.random() * 2 - 1) * amp,
                    origin.z
                );
                node.setPosition(_tmpVec3);
            },
        }).call(() => {
            if (node.isValid) node.setPosition(origin);
        })
    );
}
```

---

## 4. Đường Cong Bezier Bậc 2 & Bậc 3 (Thay thế `bezierTo`)

Hỗ trợ tùy chọn `orientToPath` để xoay đầu mũi tên / tên lửa theo tiếp tuyến đường cong, Zero-GC và an toàn khi hủy giữa chừng.

```ts
import { Node, Vec3 } from 'cc';

const _bezierOut = new Vec3();
const _bezierPrev = new Vec3();
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Quadratic Bezier: P0 (start) -> P1 (control) -> P2 (end)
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
                _bezierPrev.set(node.position);

                _bezierOut.x = inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x;
                _bezierOut.y = inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y;
                _bezierOut.z = inv * inv * p0.z + 2 * inv * t * p1.z + t * t * p2.z;
                node.setPosition(_bezierOut);

                if (orientToPath) {
                    const dx = _bezierOut.x - _bezierPrev.x;
                    const dy = _bezierOut.y - _bezierPrev.y;
                    if (dx * dx + dy * dy > 1e-5) {
                        node.angle = Math.atan2(dy, dx) * RAD_TO_DEG;
                    }
                }
            },
        })
    );
}

/**
 * Cubic Bezier: P0 -> P1 -> P2 -> P3 (tạo quỹ đạo chữ S hoặc vòng cung phức tạp)
 */
export function tweenCubicBezier(
    node: Node,
    duration: number,
    p0: Vec3,
    p1: Vec3,
    p2: Vec3,
    p3: Vec3,
    easing: any = 'cubicInOut',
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
                const inv2 = inv * inv;
                const t2 = t * t;
                _bezierPrev.set(node.position);

                _bezierOut.x = inv2 * inv * p0.x + 3 * inv2 * t * p1.x + 3 * inv * t2 * p2.x + t2 * t * p3.x;
                _bezierOut.y = inv2 * inv * p0.y + 3 * inv2 * t * p1.y + 3 * inv * t2 * p2.y + t2 * t * p3.y;
                _bezierOut.z = inv2 * inv * p0.z + 3 * inv2 * t * p1.z + 3 * inv * t2 * p2.z + t2 * t * p3.z;
                node.setPosition(_bezierOut);

                if (orientToPath) {
                    const dx = _bezierOut.x - _bezierPrev.x;
                    const dy = _bezierOut.y - _bezierPrev.y;
                    if (dx * dx + dy * dy > 1e-5) {
                        node.angle = Math.atan2(dy, dx) * RAD_TO_DEG;
                    }
                }
            },
        })
    );
}
```

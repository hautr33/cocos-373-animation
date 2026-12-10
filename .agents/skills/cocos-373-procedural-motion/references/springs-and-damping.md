# Spring Dynamics, Exponential Damping & Velocity Deformation (Cocos Creator 3.7.3)

---

## 1. Exponential Damping Độc Lập Tần Số Quét (60Hz / 120Hz / 144Hz Như Nhau)

Dựa trên chứng minh *"Lerp Smoothing is Broken"* của Freya Holmér: `1 - Math.exp(-lambda * dt)` cho kết quả giống hệt nhau bất kể FPS cao hay thấp.

```ts
import { math, Vec3 } from 'cc';

export function damp(current: number, target: number, lambda: number, dt: number): number {
    return math.lerp(current, target, 1 - Math.exp(-lambda * Math.min(dt, 0.05)));
}

export function dampVec3(out: Vec3, current: Vec3, target: Vec3, lambda: number, dt: number): Vec3 {
    const t = 1 - Math.exp(-lambda * Math.min(dt, 0.05));
    out.set(
        current.x + (target.x - current.x) * t,
        current.y + (target.y - current.y) * t,
        current.z + (target.z - current.z) * t
    );
    return out;
}

/** Nội suy góc ngắn nhất (Shortest Arc) tính bằng độ [-180, 180] */
export function dampAngle(currentDeg: number, targetDeg: number, lambda: number, dt: number): number {
    let delta = ((targetDeg - currentDeg + 180) % 360 + 360) % 360 - 180;
    const t = 1 - Math.exp(-lambda * Math.min(dt, 0.05));
    return currentDeg + delta * t;
}
```

---

## 2. Second-Order Spring Dynamics (Hệ Lò Xo Bậc 2 Chuẩn t3ssel8r)

Mô phỏng khối lượng — lò xo — giảm chấn với 3 tham số trực quan:
- **`f` (Frequency, Hz)**: Tốc độ phản hồi (cao = bật nhanh, thấp = nặng/lờ đờ).
- **`z` (Damping $\zeta$)**: Độ tắt dao động (`0` = nảy mãi; `0.3–0.6` = nảy vui nhộn; `1.0` = tới đích nhanh nhất không vọt lố; `> 1` = trượt nặng).
- **`r` (Response)**: Phản ứng tức thời với vận tốc mục tiêu (`0` = lò xo chuẩn; `1` = theo sát ngay lập tức; `> 1` = dự đoán vọt trước; `< 0` = rướn lấy đà ngược lại kiểu Anticipation!).

### Bảng Preset Tham Số Thực Chiến

| Mục đích | `f` | `z` | `r` | Cảm giác chuyển động |
| :--- | :-: | :-: | :-: | :--- |
| **UI Popup / Nút Bấm Nảy** | `4.5` | `0.45` | `0.5` | Bật nhanh, nảy giòn 2 nhịp rồi đứng yên |
| **Vũ Khí / Đuôi Theo Sau** | `2.8` | `0.5` | `0.0` | Có quán tính trễ rõ rệt khi đổi hướng |
| **Camera Follow Êm Ái** | `2.2` | `1.0` | `0.2` | Không rung lắc, bám mượt tự nhiên |
| **Đòn Đánh Lấy Đà (Anticipation)** | `3.5` | `0.6` | `-1.5` | Hơi giật ngược nhẹ trước khi lao tới |

```ts
import { Vec3 } from 'cc';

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

    public setParams(f: number, z: number, r: number) {
        const piF = Math.PI * Math.max(0.01, f);
        this._k1 = z / piF;
        this._k2 = 1 / (4 * piF * piF);
        this._k3 = (r * z) / (2 * piF);
    }

    public reset(x0: number) {
        this._xp = x0;
        this._y = x0;
        this._yd = 0;
    }

    public update(dt: number, x: number, xd?: number): number {
        const T = Math.min(dt, 0.05);
        if (T <= 1e-6) return this._y;

        const velX = xd !== undefined ? xd : (x - this._xp) / T;
        this._xp = x;

        const k2Stable = Math.max(this._k2, Math.max((T * T) / 2 + (T * this._k1) / 2, T * this._k1));
        this._y += T * this._yd;
        this._yd += (T * (x + this._k3 * velX - this._y - this._k1 * this._yd)) / k2Stable;
        return this._y;
    }

    public get value(): number {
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

    public setParams(f: number, z: number, r: number) {
        this._sx.setParams(f, z, r);
        this._sy.setParams(f, z, r);
        this._sz.setParams(f, z, r);
    }

    public reset(x0: Vec3) {
        this._sx.reset(x0.x);
        this._sy.reset(x0.y);
        this._sz.reset(x0.z);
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
```

### Component Mẫu: `SpringFollowerNode`

```ts
import { _decorator, Component, Node } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('SpringFollowerNode')
export class SpringFollowerNode extends Component {
    @property(Node) target: Node | null = null;
    @property frequency = 3.2;
    @property damping = 0.5;
    @property response = 0.2;

    private _spring: SecondOrderDynamicsVec3 | null = null;

    start() {
        const initPos = this.target ? this.target.worldPosition : this.node.worldPosition;
        this._spring = new SecondOrderDynamicsVec3(this.frequency, this.damping, this.response, initPos);
    }

    lateUpdate(dt: number) {
        if (!this.target || !this.target.isValid || !this._spring) return;
        const pos = this._spring.update(dt, this.target.worldPosition);
        this.node.setWorldPosition(pos);
    }
}
```

---

## 3. `smoothDamp` (Chuyển Thể Chuẩn Từ Unity `Mathf.SmoothDamp`)

Giúp di chuyển đến mục tiêu với giới hạn vận tốc tối đa `maxSpeed` và giữ liên tục vận tốc qua state `{ velocity }`.

```ts
export function smoothDamp(
    current: number,
    target: number,
    state: { velocity: number },
    smoothTime: number,
    dt: number,
    maxSpeed = Infinity
): number {
    const clampedDt = Math.min(dt, 0.05);
    const st = Math.max(0.0001, smoothTime);
    const omega = 2 / st;
    const x = omega * clampedDt;
    const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);

    let change = current - target;
    const originalTarget = target;
    const maxChange = maxSpeed * st;
    change = Math.max(-maxChange, Math.min(maxChange, change));
    target = current - change;

    const temp = (state.velocity + omega * change) * clampedDt;
    state.velocity = (state.velocity - omega * temp) * exp;
    let output = target + (change + temp) * exp;

    if ((originalTarget - current > 0) === (output > originalTarget)) {
        output = originalTarget;
        state.velocity = clampedDt > 0 ? (output - originalTarget) / clampedDt : 0;
    }
    return output;
}
```

---

## 4. `VelocitySquashLean2D` (Co Giãn Bảo Toàn Thể Tích & Nghiêng Theo Vận Tốc)

Gắn lên Node hiển thị (Visual Child) của nhân vật. Nhân vật chạy nhanh sẽ hơi nghiêng về phía trước và kéo giãn nhẹ theo phương dọc/ngang mà vẫn giữ diện tích cân đối (`scaleX * scaleY ≈ 1`).

```ts
import { _decorator, Component, math, Node, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('VelocitySquashLean2D')
export class VelocitySquashLean2D extends Component {
    @property(Node) bodyRoot: Node | null = null; // Node cha di chuyển (nếu null dùng parent)
    @property referenceSpeed = 600;
    @property maxStretch = 0.18;
    @property maxLeanAngle = 14;
    @property recoverSpeed = 14;

    private _lastPos = new Vec3();
    private _curScale = new Vec3(1, 1, 1);
    private _curAngle = 0;
    private _initialized = false;

    lateUpdate(dt: number) {
        const mover = this.bodyRoot || this.node.parent;
        if (!mover || !mover.isValid) return;

        const clampedDt = Math.min(dt, 0.05);
        if (clampedDt <= 1e-6) return;

        const worldPos = mover.worldPosition;
        if (!this._initialized) {
            this._lastPos.set(worldPos);
            this._initialized = true;
            return;
        }

        const vx = (worldPos.x - this._lastPos.x) / clampedDt;
        const vy = (worldPos.y - this._lastPos.y) / clampedDt;
        this._lastPos.set(worldPos);

        const speed = Math.hypot(vx, vy);
        const speedRatio = math.clamp01(speed / Math.max(1, this.referenceSpeed));
        const stretch = speedRatio * this.maxStretch;

        // Kéo giãn theo hướng trội (nhảy dọc -> cao ốm; chạy ngang -> dài dẹt)
        const absVx = Math.abs(vx);
        const absVy = Math.abs(vy);
        let targetScaleX = 1;
        let targetScaleY = 1;
        if (absVy >= absVx) {
            targetScaleY = 1 + stretch;
            targetScaleX = 1 / targetScaleY;
        } else {
            targetScaleX = 1 + stretch;
            targetScaleY = 1 / targetScaleX;
        }

        const targetAngle = math.clamp((-vx / Math.max(1, this.referenceSpeed)) * this.maxLeanAngle, -this.maxLeanAngle, this.maxLeanAngle);
        const alpha = 1 - Math.exp(-this.recoverSpeed * clampedDt);

        this._curScale.x = math.lerp(this._curScale.x, targetScaleX, alpha);
        this._curScale.y = math.lerp(this._curScale.y, targetScaleY, alpha);
        this._curAngle = math.lerp(this._curAngle, targetAngle, alpha);

        this.node.setScale(this._curScale);
        this.node.angle = this._curAngle;
    }
}
```
